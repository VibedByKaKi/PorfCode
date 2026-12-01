import * as BrowserConnection from "./connection.mjs";
import { hostname } from 'node:os';
import { rm } from 'node:fs/promises';
import { exportRoot } from './files.mjs';
import { Ref } from '../../schema/src/location.mjs';
import { ID } from '../../schema/src/session.mjs';
import { Error as Error$1 } from '../../schema/src/tool.mjs';
import { makePolicy } from './egress-policy.mjs';
import { ACCESS, isAttachedConnection, selectPendingCommand, selectNextAttempt, isGrant, hasSession, REQUEST_TIMEOUT_MS, selectTarget, selectConnection, selectBrowserRule, selectAttachment, createConnectionState, transitionConnection, reconcileBrowserPermissions, PERMISSION_SYNC_TIMEOUT_MS, isConnectionDisposed } from './machine.mjs';
import { Definition, Target } from './rpc.mjs';
import { createServerMux } from './stream-mux.mjs';
import { make as make$2 } from './tunnel.mjs';
import { Reference, CLOSE_ATTACHMENT_CLOSED, BROWSER_TUNNEL_PATH, CLOSE_ATTACHMENT_REPLACED, STREAM_CAPABILITY } from './tunnel-host.mjs';
import { fn, void as void_, map, catchCause, logWarning, andThen, sync, addFinalizer, flatMap, mapError, fail, try as try_, gen, promise, ensuring, suspend, succeed, orElseSucceed, acquireUseRelease, as, orDie, all, tryPromise, tapError, ignore, forkScoped, uninterruptibleMask, timeoutOrElse, onInterrupt, forEach, asVoid, forkIn, catch as catch_, timeoutOption, matchCauseEffect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { make as make$1, close } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Scope.mjs';
import { await as _await, makeUnsafe, make as make$3, done } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Deferred.mjs';
import { runForEach } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { millis } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';
import { decodeUnknownEffect, decodeUnknownOption, Struct, Number, String as String$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { makeUnsafe as makeUnsafe$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Semaphore.mjs';
import { fail as fail$1, succeed as succeed$1, void as void_$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Exit.mjs';
import { isNone, isSome } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { squash } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';

const GrantOwner = Struct({ host: String$1, pid: Number, location: Ref });
const GRANT_PREFIX = "grant:";
const reconcileStaleGrants = fn("BrowserConnection.reconcileStaleGrants")(function* (ctx) {
  const revoke = (entry) => {
    const owner = decodeUnknownOption(GrantOwner)(entry.value);
    if (isNone(owner) || owner.value.location.directory !== ctx.location.directory || owner.value.location.workspaceID !== ctx.location.workspaceID || running(owner.value))
      return void_;
    return writePermissions(ctx, ID.make(entry.key.slice(GRANT_PREFIX.length)), false).pipe(
      ignore,
      andThen(ctx.storage.remove(entry.key))
    );
  };
  const page = (after) => ctx.storage.scan({ prefix: GRANT_PREFIX, after }).pipe(
    flatMap(
      (result) => forEach(result.entries, revoke, { discard: true }).pipe(
        andThen(result.next === void 0 ? void_ : page(result.next))
      )
    )
  );
  yield* page();
});
const make = fn("BrowserConnection.make")(function* (ctx) {
  const tunnelHost = yield* Reference;
  const locationRef = Ref.make({
    directory: ctx.location.directory,
    ...ctx.location.workspaceID === void 0 ? {} : { workspaceID: ctx.location.workspaceID }
  });
  const configured = /* @__PURE__ */ new Map();
  yield* ctx.agent.transform((editor) => {
    configured.clear();
    editor.list().forEach((agent) => {
      configured.set(agent.id, [...agent.permissions]);
      agent.permissions.push(...ACCESS.map((rule) => ({ ...rule, effect: "deny" })));
    });
  });
  const rulesFor = (session, agent) => [
    // Core denies everything to an agent it cannot resolve, such as a disabled or removed one; so does this.
    ...configured.get(agent ?? session.agent ?? "") ?? [{ action: "*", resource: "*", effect: "deny" }],
    ...(session.permissions ?? []).filter((rule) => !isGrant(rule))
  ];
  yield* ctx.permission.hook("evaluate", (event) => {
    if (event.action !== "browser" || event.effect === "deny") return void_;
    return ctx.session.get({ sessionID: event.sessionID }).pipe(
      map((session) => {
        const denied = denial(rulesFor(session, event.agent), event.resources);
        if (denied) {
          event.effect = "deny";
          event.message = denied;
        }
      }),
      // Without the rules, the grant must not decide alone.
      catchCause(
        (cause) => logWarning("Browser permission evaluation failed", cause).pipe(
          andThen(
            sync(() => {
              event.effect = "deny";
              event.message = "Browser permissions could not be read; no action ran.";
            })
          )
        )
      )
    );
  });
  const work = yield* make$1();
  yield* addFinalizer((exit) => close(work, exit));
  const machine = { state: createConnectionState() };
  const attachments = /* @__PURE__ */ new Map();
  const requests = /* @__PURE__ */ new Map();
  const drained = makeUnsafe();
  const lock = makeUnsafe$1(1);
  const step = (event) => suspend(() => {
    const next = transitionConnection(machine.state, event);
    machine.state = next.state;
    return forEach(
      next.effects,
      (effect) => perform(effect).pipe(catchCause((cause) => logWarning("Browser effect failed", cause))),
      { discard: true }
    );
  });
  const dispatch = (event) => lock.withPermit(step(event));
  const perform = (effect) => {
    if (effect.type === "sync-permissions") return asVoid(forkIn(syncPermissions(effect), work));
    if (effect.type === "close-attachment")
      return gen(function* () {
        const attachment = attachments.get(effect.attempt);
        if (!attachment) return;
        attachment.disposed = true;
        attachments.delete(effect.attempt);
        if (tunnelHost && attachment.streamEnabled) {
          yield* tunnelHost.revokeAttachment(attachment.sessionID, attachment.connectionID, attachment.attempt).pipe(ignore);
        }
        const closeCode = effect.outcome === "replaced" ? CLOSE_ATTACHMENT_REPLACED : CLOSE_ATTACHMENT_CLOSED;
        const closeReason = effect.outcome === "replaced" ? "replaced" : "closed";
        attachment.stream?.close(closeCode, closeReason);
        attachment.stream = void 0;
        attachment.tunnels.dispose();
        yield* done(
          attachment.closed,
          effect.outcome === "unavailable" ? fail$1(effect.outcome) : succeed$1(effect.outcome)
        ).pipe(asVoid);
      });
    if (effect.type === "emit-control") {
      const control = effect.control;
      if (control.type === "attached") {
        const live = Array.from(attachments.values()).find(
          (candidate) => !candidate.disposed && candidate.connectionID === control.connectionID
        );
        return rpc.events.emit(
          "control",
          live?.streamEnabled ? { ...control, capabilities: [STREAM_CAPABILITY] } : control
        );
      }
      return rpc.events.emit("control", control);
    }
    if (effect.type === "dispatch-command")
      return rpc.events.emit("control", { type: "command", connectionID: effect.connectionID, requestID: effect.requestID }).pipe(catch_((error) => step({ ...effect, type: "request.dispatch-failed", error })));
    if (effect.type === "settle-request")
      return suspend(() => {
        const result = requests.get(effect.requestID);
        if (!result) return void_;
        requests.delete(effect.requestID);
        return done(
          result,
          effect.settlement.ok ? succeed$1(effect.settlement.result) : fail$1(effect.settlement.error)
        ).pipe(asVoid);
      });
    if (effect.type === "warn") return logWarning(effect.message, effect.error);
    return done(drained, void_$1).pipe(asVoid);
  };
  const owner = {
    host: hostname(),
    pid: process.pid,
    location: {
      directory: ctx.location.directory,
      ...ctx.location.workspaceID === void 0 ? {} : { workspaceID: ctx.location.workspaceID }
    }
  };
  const syncPermissions = (effect) => (
    // The owner is recorded before the grant and forgotten after the revoke, so a stored grant always has one.
    (effect.allow ? ctx.storage.set(GRANT_PREFIX + effect.sessionID, owner).pipe(andThen(writePermissions(ctx, effect.sessionID, true))) : writePermissions(ctx, effect.sessionID, false).pipe(
      andThen(ctx.storage.remove(GRANT_PREFIX + effect.sessionID))
    )).pipe(
      timeoutOption(millis(PERMISSION_SYNC_TIMEOUT_MS)),
      matchCauseEffect({
        onSuccess: (done) => dispatch({
          type: isSome(done) ? "permissions.synced" : "permissions.timed-out",
          sessionID: effect.sessionID,
          attempt: effect.attempt
        }),
        onFailure: (cause) => dispatch({
          type: "permissions.failed",
          sessionID: effect.sessionID,
          attempt: effect.attempt,
          error: squash(cause)
        })
      })
    )
  );
  const liveAttachment = (input) => {
    const attempt = selectAttachment(machine.state, input.sessionID, input.connectionID);
    const attachment = attempt === void 0 ? void 0 : attachments.get(attempt);
    return attachment && !attachment.disposed ? succeed(attachment) : fail(new Error("Browser attachment is unavailable; its network connections were closed."));
  };
  const tunnels = (input) => liveAttachment(input).pipe(map((attachment) => attachment.tunnels));
  yield* reconcileStaleGrants(ctx);
  const rpc = yield* ctx.rpc.register(Definition, {
    attach: (input, call) => gen(function* () {
      const session = yield* ctx.session.get({ sessionID: input.sessionID }).pipe(mapError(() => call.error("unavailable", "Session not found.", {})));
      if (session.location.directory !== ctx.location.directory)
        return yield* fail(call.error("unavailable", "Session belongs to another location.", {}));
      const streamEnabled = tunnelHost ? yield* tunnelHost.enabled.pipe(orElseSucceed(() => false)) : false;
      return yield* acquireUseRelease(
        lock.withPermit(
          suspend(() => {
            if (isConnectionDisposed(machine.state))
              return fail(call.error("unavailable", "Browser is unavailable.", {}));
            const attempt = selectNextAttempt(machine.state);
            const policy = streamEnabled && tunnelHost ? makePolicy({ reservedLocalPorts: tunnelHost.reservedLocalPorts }) : void 0;
            const attachment = {
              sessionID: input.sessionID,
              connectionID: input.connectionID,
              attempt,
              closed: makeUnsafe(),
              streamEnabled,
              policy,
              tunnels: make$2(policy),
              streamAttached: false,
              disposed: false
            };
            attachments.set(attempt, attachment);
            return step({
              type: "attach.started",
              sessionID: input.sessionID,
              attempt,
              connectionID: input.connectionID
            }).pipe(as({ attempt, attachment }));
          })
        ),
        (attached) => _await(attached.attachment.closed).pipe(
          mapError(() => call.error("unavailable", "Browser permissions could not be granted.", {}))
        ),
        (attached) => suspend(() => {
          if (attached.attachment.streamAttached && !attached.attachment.disposed && attached.attachment.stream) {
            return void_;
          }
          return dispatch({ type: "attach.closed", sessionID: input.sessionID, attempt: attached.attempt });
        })
      );
    }),
    state: (input, call) => suspend(
      () => isAttachedConnection(machine.state, input.sessionID, input.connectionID) ? dispatch({
        type: "state.updated",
        sessionID: input.sessionID,
        connectionID: input.connectionID,
        browserState: input.state
      }) : fail(call.error("unavailable", "Browser is unavailable.", {}))
    ),
    command: (input, call) => suspend(() => {
      const command = selectPendingCommand(
        machine.state,
        input.sessionID,
        input.connectionID,
        input.requestID
      );
      return command ? succeed(command) : fail(call.error("unavailable", "Browser request is no longer available.", {}));
    }),
    result: (input, call) => suspend(
      () => isAttachedConnection(machine.state, input.sessionID, input.connectionID) ? dispatch({ type: "request.settled", ...input }) : fail(call.error("unavailable", "Browser is unavailable.", {}))
    ),
    "tunnel.ticket": (input, call) => gen(function* () {
      const attachment = yield* liveAttachment(input).pipe(
        mapError((error) => call.error("unavailable", error.message, {}))
      );
      const policy = attachment.policy;
      if (!tunnelHost || !attachment.streamEnabled || !policy) {
        return yield* fail(call.error("unavailable", "Browser stream tunnel is disabled.", {}));
      }
      const issued = yield* tunnelHost.issueTicket({
        location: locationRef,
        sessionID: input.sessionID,
        connectionID: input.connectionID,
        generation: attachment.attempt,
        protocol: input.protocol,
        onUpgrade: (socket) => gen(function* () {
          if (attachment.disposed || attachments.get(attachment.attempt) !== attachment) {
            socket.close(CLOSE_ATTACHMENT_CLOSED, "attachment closed");
            return;
          }
          const previous = attachment.stream;
          const mux = createServerMux(socket, { policy });
          attachment.stream = mux;
          attachment.streamAttached = true;
          if (previous) previous.close(CLOSE_ATTACHMENT_CLOSED, "superseded");
          yield* promise(() => mux.closed).pipe(
            ensuring(
              suspend(() => {
                if (attachment.stream === mux) attachment.stream = void 0;
                if (!attachment.disposed && attachment.stream === void 0) {
                  return dispatch({
                    type: "attach.closed",
                    sessionID: attachment.sessionID,
                    attempt: attachment.attempt
                  });
                }
                return void_;
              })
            )
          );
        })
      }).pipe(mapError((error) => call.error("unavailable", String(error), {})));
      return {
        ticket: issued.ticket,
        expiresIn: issued.expiresIn,
        protocol: 1,
        path: BROWSER_TUNNEL_PATH
      };
    }),
    "tunnel.grant": (input, call) => liveAttachment(input).pipe(
      flatMap((attachment) => {
        const policy = attachment.policy;
        if (!attachment.streamEnabled || !policy) {
          return fail(new Error("Browser stream tunnel is disabled."));
        }
        return try_({
          try: () => policy.grant(input.target.host, input.target.port, input.ports ?? []),
          catch: (error) => error instanceof Error ? error : new Error(String(error))
        });
      }),
      mapError((error) => call.error("unavailable", error.message, {}))
    ),
    "tunnel.open": (input, call) => tunnels(input).pipe(
      flatMap((network) => network.open(input.target)),
      mapError((error) => call.error("unavailable", error.message, {}))
    ),
    "tunnel.read": (input, call) => tunnels(input).pipe(
      flatMap((network) => network.read(input.tunnelID)),
      mapError((error) => call.error("unavailable", error.message, {}))
    ),
    "tunnel.write": (input, call) => tunnels(input).pipe(
      flatMap((network) => network.write(input.tunnelID, input.data, input.end)),
      mapError((error) => call.error("unavailable", error.message, {}))
    ),
    "tunnel.close": (input, call) => tunnels(input).pipe(
      flatMap((network) => network.close(input.tunnelID)),
      mapError((error) => call.error("unavailable", error.message, {}))
    )
  }).pipe(orDie);
  yield* ctx.event.subscribe({ types: ["session.deleted", "session.moved"] }).pipe(
    runForEach(
      (event) => dispatch({
        type: event.type === "session.deleted" ? "session.deleted" : "session.moved",
        sessionID: event.data.sessionID
      }).pipe(
        // A deleted session's grant went with it, and no revoke will forget its owner record.
        andThen(
          event.type === "session.deleted" ? all([
            ctx.storage.remove(GRANT_PREFIX + event.data.sessionID),
            tryPromise(
              () => rm(exportRoot(event.data.sessionID), { recursive: true, force: true })
            ).pipe(
              tapError(
                (error) => logWarning("Could not remove deleted session's browser exports", error)
              )
            )
          ]).pipe(ignore) : void_
        )
      )
    ),
    forkScoped({ startImmediately: true })
  );
  yield* ctx.session.hook(
    "prompt",
    (event) => ctx.session.get({ sessionID: event.sessionID }).pipe(
      flatMap(
        (session) => session.parentID === void 0 || !session.permissions?.some(isGrant) ? void_ : lock.withPermit(
          suspend(
            () => hasSession(machine.state, session.id) ? void_ : writePermissions(ctx, session.id, false)
          )
        )
      ),
      catchCause((cause) => logWarning("Browser permission revoke failed", cause))
    )
  );
  yield* addFinalizer(() => dispatch({ type: "disposed" }).pipe(andThen(_await(drained))));
  const request = fn("BrowserConnection.request")(function* (sessionID, connectionID, action, tab, files, inspection) {
    const requestID = crypto.randomUUID();
    const target = { sessionID, connectionID, requestID };
    const result = yield* make$3();
    const command = {
      action: (action.type === "files.upload" || action.type === "files.drop") && !inspection.inspect ? { ...action, paths: files.map((file) => file.name) } : action,
      ...tab ? { generation: tab.generation } : {},
      files,
      ...inspection
    };
    return yield* uninterruptibleMask(
      (restore) => sync(() => requests.set(requestID, result)).pipe(
        andThen(dispatch({ type: "request.started", ...target, command })),
        andThen(
          restore(
            _await(result).pipe(
              timeoutOrElse({
                duration: millis(REQUEST_TIMEOUT_MS),
                orElse: () => dispatch({ type: "request.timed-out", ...target }).pipe(andThen(_await(result)))
              })
            )
          )
        ),
        onInterrupt(() => dispatch({ type: "request.cancelled", ...target })),
        ensuring(sync(() => requests.delete(requestID)))
      )
    );
  });
  return {
    /**
     * Refuses a call that config, the agent's definition or the session's own rules deny. It reads rules only and never
     * prompts, so it runs before the tool reads a file, looks up a tab or says whether a desktop is attached: a denied
     * call reveals nothing but the denial. Without a desktop the session has no grant, and core would deny the call
     * with its own message before any hook ran.
     */
    refuse: fn("BrowserConnection.refuse")(function* (tool, operations) {
      const session = yield* ctx.session.get({ sessionID: tool.sessionID }).pipe(mapError((error) => new Error$1({ message: `Session not found: ${tool.sessionID}`, error })));
      const denied = denial(rulesFor(session, tool.agent), operations);
      if (denied) return yield* new Error$1({ message: denied });
    }),
    /**
     * The permission check for one call, with the operation as its resource. Its `permission.evaluate` hooks decide it:
     * this plugin's (configured denies win over the grant) and others such as `tool.use` policies.
     */
    authorize: fn("BrowserConnection.authorize")(function* (tool, action, operations) {
      const connection = selectConnection(machine.state, tool.sessionID);
      if (!connection.ok) return { connected: false, message: connection.error.message };
      yield* ctx.permission.assert({
        sessionID: tool.sessionID,
        agent: tool.agent,
        action: "browser",
        // Keep exact operation resources for existing permission rules and tool.use policies. A call that stands for
        // more than one operation names each, and a deny of any of them refuses it.
        resources: operations ?? [action.type],
        source: { type: "tool", messageID: tool.messageID, id: tool.id }
      });
      return { connected: true };
    }),
    target: fn("BrowserConnection.target")(function* (sessionID, action) {
      const selected = selectTarget(machine.state, sessionID, action);
      if (!selected.ok) return yield* selected.error;
      return {
        tab: selected.tab,
        inspect: () => request(sessionID, selected.connectionID, action, selected.tab, [], { inspect: true }).pipe(
          flatMap((result) => decodeUnknownEffect(Target)(result.value)),
          mapError(
            (error) => new Error$1({
              message: error instanceof Error$1 ? error.message : "Browser returned invalid target metadata. Check desktop/plugin versions; no action was authorized.",
              error
            })
          )
        ),
        request: (files, target) => request(sessionID, selected.connectionID, action, selected.tab, files, { target })
      };
    })
  };
});
function denial(rules, operations) {
  const denied = operations.map((operation) => ({ operation, rule: selectBrowserRule(rules, operation) })).find((item) => item.rule?.effect === "deny");
  if (!denied) return void 0;
  return denied.rule?.resource === "*" ? "[browser.denied] Browser tools are denied for this agent by configuration; no action ran. Do not retry browser tools." : denied.operation === "preview" ? (
    // No tool has this name any more: it is the permission that covers showing a workspace file.
    "[browser.denied] Showing a workspace file in the browser (permission browser.preview) is denied for this agent by configuration; no action ran. Do not retry it."
  ) : `[browser.denied] browser.${denied.operation} is denied for this agent by configuration; no action ran. Do not retry it.`;
}
function writePermissions(ctx, sessionID, allow) {
  return ctx.session.get({ sessionID }).pipe(
    flatMap((session) => {
      const permissions = reconcileBrowserPermissions(session.permissions, allow);
      return permissions ? ctx.session.update({ sessionID, permissions }) : void_;
    })
  );
}
function running(owner) {
  if (owner.host !== hostname()) return true;
  try {
    process.kill(owner.pid, 0);
    return true;
  } catch (error) {
    return error instanceof Error && "code" in error && error.code === "EPERM";
  }
}

export { make, reconcileStaleGrants };
