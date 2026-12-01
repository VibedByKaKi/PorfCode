import * as BrowserMachine from "./machine.mjs";
import { Error } from '../../schema/src/tool.mjs';
import { id } from './skill.mjs';
import { match } from './wildcard.mjs';

const PERMISSION_SYNC_TIMEOUT_MS = 1e4;
const REQUEST_TIMEOUT_MS = 6e4;
const ACCESS = [
  { action: "browser", resource: "*" },
  { action: "skill", resource: id }
];
function createConnectionState() {
  return { status: "active", nextAttempt: 1, sessions: /* @__PURE__ */ new Map() };
}
function transitionConnection(state, event) {
  if (event.type === "disposed") return dispose(state);
  if (event.type === "request.started" && !isAttachedConnection(state, event.sessionID, event.connectionID))
    return {
      state,
      effects: [
        {
          type: "settle-request",
          requestID: event.requestID,
          settlement: { ok: false, error: disconnectedBeforeDispatch() }
        }
      ]
    };
  const entry = state.sessions.get(event.sessionID);
  if (state.status === "disposed") {
    if (!entry || entry.status !== "revoking") return { state, effects: [] };
    const step2 = transitionRevoking(entry, event, state.nextAttempt);
    if (!step2) return { state, effects: [] };
    const sessions2 = new Map(state.sessions);
    if (step2.entry) sessions2.set(event.sessionID, step2.entry);
    if (!step2.entry) sessions2.delete(event.sessionID);
    return {
      state: { status: "disposed", nextAttempt: step2.nextAttempt, sessions: sessions2 },
      effects: sessions2.size ? step2.effects : [...step2.effects, { type: "notify-drained" }]
    };
  }
  const step = transitionSession(entry, event, state.nextAttempt);
  if (!step) return { state, effects: [] };
  const sessions = new Map(state.sessions);
  if (step.entry) sessions.set(event.sessionID, step.entry);
  if (!step.entry) sessions.delete(event.sessionID);
  return { state: { status: "active", nextAttempt: step.nextAttempt, sessions }, effects: step.effects };
}
function transitionSession(entry, event, nextAttempt) {
  if (event.type === "attach.started") return attach(entry, event, nextAttempt);
  if (!entry) return void 0;
  if (entry.status === "revoking") return transitionRevoking(entry, event, nextAttempt);
  if (entry.status === "attaching") return transitionAttaching(entry, event, nextAttempt);
  return transitionAttached(entry, event, nextAttempt);
}
function attach(entry, event, nextAttempt) {
  if (event.attempt !== nextAttempt) return void 0;
  const attaching = (sync2) => ({
    status: "attaching",
    attempt: event.attempt,
    connectionID: event.connectionID,
    sync: sync2
  });
  if (entry?.status === "attaching")
    return {
      entry: attaching(entry.sync),
      nextAttempt: nextAttempt + 1,
      effects: [{ type: "close-attachment", attempt: entry.attempt, outcome: "replaced" }]
    };
  if (entry?.status === "revoking") return { entry: attaching(entry.sync), nextAttempt: nextAttempt + 1, effects: [] };
  const sync = { attempt: nextAttempt + 1, allow: true };
  const effects = entry?.status === "attached" ? [...failPending(entry), { type: "close-attachment", attempt: entry.attempt, outcome: "replaced" }] : [];
  return {
    entry: attaching(sync),
    nextAttempt: nextAttempt + 2,
    effects: [...effects, { type: "sync-permissions", sessionID: event.sessionID, ...sync }]
  };
}
function transitionAttaching(entry, event, nextAttempt) {
  if (event.type === "permissions.synced" || event.type === "permissions.failed" || event.type === "permissions.timed-out") {
    if (event.attempt !== entry.sync.attempt) return void 0;
    const warning = syncWarning(event, entry.sync);
    if (!entry.sync.allow) {
      const sync2 = { attempt: nextAttempt, allow: true };
      return {
        entry: { ...entry, sync: sync2 },
        nextAttempt: nextAttempt + 1,
        effects: [...warning, { type: "sync-permissions", sessionID: event.sessionID, ...sync2 }]
      };
    }
    if (event.type === "permissions.synced")
      return {
        entry: {
          status: "attached",
          attempt: entry.attempt,
          connectionID: entry.connectionID,
          browserState: { tabs: [], focusedTabID: null },
          pending: /* @__PURE__ */ new Map()
        },
        nextAttempt,
        effects: [
          { type: "emit-control", control: { type: "attached", connectionID: entry.connectionID, version: 4 } }
        ]
      };
    const sync = { attempt: nextAttempt, allow: false };
    return {
      entry: { status: "revoking", sync, deleted: false },
      nextAttempt: nextAttempt + 1,
      effects: [
        ...warning,
        { type: "close-attachment", attempt: entry.attempt, outcome: "unavailable" },
        { type: "sync-permissions", sessionID: event.sessionID, ...sync }
      ]
    };
  }
  if (event.type === "attach.closed" && event.attempt === entry.attempt || event.type === "session.moved" || event.type === "session.deleted")
    return {
      entry: { status: "revoking", sync: entry.sync, deleted: event.type === "session.deleted" },
      nextAttempt,
      effects: [{ type: "close-attachment", attempt: entry.attempt, outcome: "closed" }]
    };
  return void 0;
}
function transitionAttached(entry, event, nextAttempt) {
  if (event.type === "state.updated") return updateBrowserState(entry, event, nextAttempt);
  if (event.type === "request.started") {
    if (entry.pending.has(event.requestID)) return void 0;
    return {
      entry: { ...entry, pending: new Map(entry.pending).set(event.requestID, event.command) },
      nextAttempt,
      effects: [
        {
          type: "dispatch-command",
          sessionID: event.sessionID,
          connectionID: entry.connectionID,
          requestID: event.requestID
        }
      ]
    };
  }
  if (event.type === "request.dispatch-failed" || event.type === "request.settled" || event.type === "request.timed-out" || event.type === "request.cancelled") {
    const command = entry.connectionID === event.connectionID ? entry.pending.get(event.requestID) : void 0;
    if (!command) return void 0;
    const pending = new Map(entry.pending);
    pending.delete(event.requestID);
    return { entry: { ...entry, pending }, nextAttempt, effects: settleRequest(entry, event, command) };
  }
  if (event.type === "session.deleted")
    return {
      entry: void 0,
      nextAttempt,
      effects: [...failPending(entry), { type: "close-attachment", attempt: entry.attempt, outcome: "closed" }]
    };
  if (event.type === "attach.closed" && event.attempt === entry.attempt || event.type === "session.moved")
    return revokeAttached(entry, event.sessionID, nextAttempt);
  return void 0;
}
function transitionRevoking(entry, event, nextAttempt) {
  if (event.type === "session.deleted")
    return entry.deleted ? void 0 : { entry: { ...entry, deleted: true }, nextAttempt, effects: [] };
  if (event.type !== "permissions.synced" && event.type !== "permissions.failed" && event.type !== "permissions.timed-out")
    return void 0;
  if (event.attempt !== entry.sync.attempt) return void 0;
  const warning = syncWarning(event, entry.sync);
  if (entry.sync.allow && !entry.deleted) {
    const sync = { attempt: nextAttempt, allow: false };
    return {
      entry: { status: "revoking", sync, deleted: false },
      nextAttempt: nextAttempt + 1,
      effects: [...warning, { type: "sync-permissions", sessionID: event.sessionID, ...sync }]
    };
  }
  return { entry: void 0, nextAttempt, effects: warning };
}
function dispose(state) {
  if (state.status === "disposed") return { state, effects: [] };
  const effects = [];
  const sessions = /* @__PURE__ */ new Map();
  const nextAttempt = Array.from(state.sessions).reduce((attempt, [sessionID, entry]) => {
    if (entry.status === "revoking") {
      sessions.set(sessionID, entry);
      return attempt;
    }
    if (entry.status === "attaching") {
      sessions.set(sessionID, { status: "revoking", sync: entry.sync, deleted: false });
      effects.push({ type: "close-attachment", attempt: entry.attempt, outcome: "closed" });
      return attempt;
    }
    const step = revokeAttached(entry, sessionID, attempt);
    if (step.entry) sessions.set(sessionID, step.entry);
    effects.push(...step.effects);
    return step.nextAttempt;
  }, state.nextAttempt);
  if (!sessions.size) effects.push({ type: "notify-drained" });
  return { state: { status: "disposed", nextAttempt, sessions }, effects };
}
function revokeAttached(entry, sessionID, nextAttempt) {
  const sync = { attempt: nextAttempt, allow: false };
  return {
    entry: { status: "revoking", sync, deleted: false },
    nextAttempt: nextAttempt + 1,
    effects: [
      ...failPending(entry),
      { type: "close-attachment", attempt: entry.attempt, outcome: "closed" },
      { type: "sync-permissions", sessionID, ...sync }
    ]
  };
}
function updateBrowserState(entry, event, nextAttempt) {
  if (entry.connectionID !== event.connectionID || entry.browserState === event.browserState) return void 0;
  return { entry: { ...entry, browserState: event.browserState }, nextAttempt, effects: [] };
}
function settleRequest(entry, event, command) {
  const cancel = {
    type: "emit-control",
    control: { type: "cancel", connectionID: entry.connectionID, requestID: event.requestID }
  };
  if (event.type === "request.cancelled") return [cancel];
  const settle = (settlement) => ({
    type: "settle-request",
    requestID: event.requestID,
    settlement
  });
  if (event.type === "request.timed-out") return [settle({ ok: false, error: timedOut(command.action.type) }), cancel];
  if (event.type === "request.dispatch-failed")
    return [settle({ ok: false, error: dispatchFailed(command.action.type, event.error) })];
  if (event.outcome.type === "success") return [settle({ ok: true, result: event.outcome.result })];
  return [
    settle({
      ok: false,
      // The code stays readable apart from the message, so the server acts on it without parsing text.
      error: new Error({
        message: `[browser.${event.outcome.code}] ${event.outcome.message}`,
        metadata: { code: event.outcome.code }
      })
    })
  ];
}
function failPending(entry) {
  return Array.from(entry.pending.keys(), (requestID) => ({
    type: "settle-request",
    requestID,
    settlement: { ok: false, error: disconnectedAfterDispatch() }
  }));
}
function syncWarning(event, sync) {
  const action = sync.allow ? "grant" : "revoke";
  if (event.type === "permissions.failed")
    return [{ type: "warn", message: `Browser permission ${action} failed`, error: event.error }];
  if (event.type === "permissions.timed-out")
    return [
      {
        type: "warn",
        message: `Browser permission ${action} timed out after ${PERMISSION_SYNC_TIMEOUT_MS} ms`,
        error: void 0
      }
    ];
  return [];
}
function reconcileBrowserPermissions(current, allow) {
  const rules = current ?? [];
  const kept = rules.filter((rule) => !isGrant(rule));
  const next = allow ? [...kept, ...ACCESS.map((rule) => ({ ...rule, effect: "allow" }))] : kept;
  const unchanged = next.length === rules.length && next.every(
    (rule, index) => rule.action === rules[index]?.action && rule.resource === rules[index]?.resource && rule.effect === rules[index]?.effect
  );
  return unchanged ? void 0 : next;
}
function isGrant(rule) {
  return rule.effect === "allow" && ACCESS.some((access) => access.action === rule.action && access.resource === rule.resource);
}
function selectBrowserRule(rules, operation) {
  const ignoreCase = process.platform === "win32";
  return rules.findLast(
    (rule) => match("browser", rule.action, ignoreCase) && match(operation, rule.resource, ignoreCase)
  );
}
function isConnectionDisposed(state) {
  return state.status === "disposed";
}
function hasSession(state, sessionID) {
  return state.sessions.has(sessionID);
}
function selectNextAttempt(state) {
  return state.nextAttempt;
}
function selectAttachment(state, sessionID, connectionID) {
  if (state.status === "disposed") return void 0;
  const entry = state.sessions.get(sessionID);
  if (entry?.status === "revoking" || entry?.connectionID !== connectionID) return void 0;
  return entry.attempt;
}
function isAttachedConnection(state, sessionID, connectionID) {
  if (state.status === "disposed") return false;
  const entry = state.sessions.get(sessionID);
  return entry?.status === "attached" && entry.connectionID === connectionID;
}
function selectPendingCommand(state, sessionID, connectionID, requestID) {
  if (state.status === "disposed") return void 0;
  const entry = state.sessions.get(sessionID);
  if (entry?.status !== "attached" || entry.connectionID !== connectionID) return void 0;
  return entry.pending.get(requestID);
}
function selectConnection(state, sessionID) {
  const entry = state.status === "active" ? state.sessions.get(sessionID) : void 0;
  if (!entry || entry.status === "revoking")
    return {
      ok: false,
      error: new Error({
        message: "No browser is attached to this session. It attaches when the session is open in the OpenCode desktop app. No action ran. Continue without the browser; retry only after it attaches."
      })
    };
  if (entry.status === "attaching")
    return {
      ok: false,
      error: new Error({
        message: "The desktop browser is still connecting to this session. No action ran. Retry only after it attaches."
      })
    };
  return { ok: true, connectionID: entry.connectionID, tabs: entry.browserState.tabs };
}
function selectTarget(state, sessionID, action) {
  const connection = selectConnection(state, sessionID);
  if (!connection.ok) return connection;
  const tab = "tabID" in action ? connection.tabs.find((tab2) => tab2.id === action.tabID) : void 0;
  if ("tabID" in action && !tab) return { ok: false, error: tabUnavailable(action.tabID, connection.tabs) };
  return { ok: true, connectionID: connection.connectionID, tab };
}
function tabUnavailable(tabID, tabs) {
  const listed = tabs.slice(0, 10).map((tab) => `${tab.id} (${tab.url.length > 100 ? `${tab.url.slice(0, 100)}…` : tab.url})`);
  const more = tabs.length > listed.length ? `, and ${tabs.length - listed.length} more from browser.tabs.list({})` : "";
  return new Error({
    message: `[browser.tab_unavailable] No open tab in this session has the ID ${tabID}; it was closed or came from another session. ${listed.length ? `Open tabs: ${listed.join(", ")}${more}. Use one of these IDs` : "This session has no open tabs. Open one with browser.tabs.open({ url })"}. Never use a request ID, file ID, or element ref as a tabID.`
  });
}
function disconnectedBeforeDispatch() {
  return new Error({
    message: "[browser.disconnected] The desktop app disconnected before this action was sent; no action ran. Call browser.tabs.list({}) to check whether it has reconnected before you try again."
  });
}
function disconnectedAfterDispatch() {
  return new Error({
    message: "[browser.disconnected] The desktop app disconnected while this action ran; the action may already have run. Once browser.tabs.list({}) succeeds again, inspect the tab with browser.snapshot({tabID}) before you repeat a click, submission, upload, or evaluation."
  });
}
function dispatchFailed(action, error) {
  return new Error({
    message: `Could not dispatch browser.${action}. Check the desktop connection and call browser.tabs.list({}) before deciding whether to retry.`,
    error
  });
}
function timedOut(action) {
  return new Error({
    message: `[browser.timeout] browser.${action} did not finish within ${REQUEST_TIMEOUT_MS / 1e3} seconds; its outcome is unknown. Check the desktop connection, call browser.tabs.list({}), and inspect the tab or browser.files.list({tabID}) for completed work. Do not blindly repeat a mutating action or start another recording.`
  });
}

export { ACCESS, PERMISSION_SYNC_TIMEOUT_MS, REQUEST_TIMEOUT_MS, createConnectionState, hasSession, isAttachedConnection, isConnectionDisposed, isGrant, reconcileBrowserPermissions, selectAttachment, selectBrowserRule, selectConnection, selectNextAttempt, selectPendingCommand, selectTarget, transitionConnection };
