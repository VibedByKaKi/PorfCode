import * as ACPSessions from "./sessions.mjs";
import { isDeepStrictEqual } from 'node:util';
import { RemoteConfig, LocalConfig } from '../../../schema/src/mcp.mjs';
import { FSUtil } from '../../../util/src/fs-util.mjs';
import { classify } from './client.mjs';
import { configOptions, availableCommands } from './config-option.mjs';
import { Responded } from './connection.mjs';
import { SessionNotFoundError } from './error.mjs';
import { fnUntraced, scope, void as void_, sync, ignore, catchCause, logWarning, ensuring, forkScoped, suspend, catch as catch_, onError, fn, forkIn, gen, as, forEach, uninterruptible } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { make as make$1, succeed, await as _await } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Deferred.mjs';
import { tap, filter, runForEach, merge, map, fromQueue, runFoldEffect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { hasInterruptsOnly } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';
import { offer, unbounded } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Queue.mjs';
import { getAndUpdate, update, make as make$2, get } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Ref.mjs';
import { forkUnsafe, close } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Scope.mjs';
import { void as void_$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Exit.mjs';

const make = fnUntraced(function* (input) {
  const scope$1 = yield* scope;
  const sessions = /* @__PURE__ */ new Map();
  const mcpBySession = /* @__PURE__ */ new Map();
  const connected = yield* make$1();
  yield* input.client.event.subscribe().pipe(
    tap((event) => event.type === "server.connected" ? succeed(connected, void 0) : void_),
    filter(
      (event) => event.type === "session.model.selected" || event.type === "session.agent.selected" || event.type === "session.renamed" || event.type === "location.shutdown"
    ),
    runForEach((event) => {
      if (event.type === "location.shutdown") return sync(() => shutdown(event.location?.directory));
      const entry = sessions.get(event.data.sessionID);
      if (!entry) return void_;
      if (event.type === "session.renamed")
        return input.connection.sessionUpdate({
          sessionId: entry.attached.id,
          update: { sessionUpdate: "session_info_update", title: event.data.title }
        }).pipe(ignore);
      return echoed(
        entry,
        event.type === "session.model.selected" ? { model: event.data.model } : { modeID: event.data.agent }
      );
    }),
    catchCause(
      (cause) => hasInterruptsOnly(cause) ? void_ : logWarning("ACP selection event stream failed", cause)
    ),
    ensuring(succeed(connected, void 0)),
    forkScoped
  );
  const shutdown = (directory) => {
    const target = directory === void 0 ? void 0 : FSUtil.resolve(directory);
    sessions.forEach((entry, sessionID) => {
      if (target === void 0 || FSUtil.resolve(entry.attached.cwd) === target)
        mcpBySession.get(sessionID)?.registered.clear();
    });
  };
  const echoed = (entry, change) => suspend(() => {
    entry.confirmed = { ...entry.confirmed, ...change };
    const index = entry.pending.findIndex((item) => sameChange(item, change));
    const settled = entry.pending.filter((item, position) => position <= index && sameKind(item, change));
    settled.forEach((item) => entry.pending.splice(entry.pending.indexOf(item), 1));
    if (index !== -1 || entry.pending.some((item) => sameKind(item, change))) return void_;
    return offer(entry.selected, change);
  });
  const sendCommands = (sessionID, catalog) => input.connection.sessionUpdate({
    sessionId: sessionID,
    update: { sessionUpdate: "available_commands_update", availableCommands: availableCommands(catalog) }
  });
  const changed = fnUntraced(function* (attached, previous, next, patch) {
    const selection = yield* getAndUpdate(attached.selection, (current) => ({ ...current, ...patch }));
    const options = configOptions(next, { ...selection, ...patch });
    if (!isDeepStrictEqual(options, configOptions(previous, selection))) {
      yield* input.connection.sessionUpdate({
        sessionId: attached.id,
        update: { sessionUpdate: "config_option_update", configOptions: options }
      });
    }
    if (!isDeepStrictEqual(next.commands, previous.commands)) yield* sendCommands(attached.id, next);
  });
  const registerMcp = (attached, servers) => suspend(() => {
    const mcp = mcpBySession.get(attached.id) ?? { servers: /* @__PURE__ */ new Map(), registered: /* @__PURE__ */ new Map() };
    mcpBySession.set(attached.id, mcp);
    servers.forEach((server) => mcp.servers.set(server.name, mcpConfig(server)));
    return forEach(
      [...mcp.servers],
      ([name, config]) => suspend(() => {
        if (isDeepStrictEqual(mcp.registered.get(name), config)) return void_;
        mcp.registered.set(name, config);
        return input.client.experimental.mcp.add({ server: name, location: { directory: attached.cwd }, config }).pipe(
          catch_(classify),
          onError(() => sync(() => mcp.registered.delete(name))),
          uninterruptible
        );
      }),
      { concurrency: "unbounded", discard: true }
    );
  });
  const remove = (sessionID, entry) => suspend(() => {
    if (sessions.get(sessionID) === entry) {
      sessions.delete(sessionID);
      mcpBySession.delete(sessionID);
    }
    return close(entry.scope, void_$1);
  });
  return {
    attach: fn("cli.acp.sessions.attach")(function* (session, cwd, mcpServers) {
      yield* _await(connected);
      const current = yield* input.catalog.get(cwd);
      const entry = {
        attached: {
          id: session.id,
          cwd,
          selection: yield* make$2({ model: session.model, modeID: session.agent })
        },
        scope: forkUnsafe(scope$1),
        selected: yield* unbounded(),
        confirmed: { model: session.model, modeID: session.agent },
        pending: []
      };
      const replaced = sessions.get(session.id);
      sessions.set(session.id, entry);
      if (replaced) yield* close(replaced.scope, void_$1);
      yield* registerMcp(entry.attached, mcpServers).pipe(onError(() => remove(session.id, entry)));
      const responded = yield* Responded;
      yield* gen(function* () {
        yield* responded;
        yield* sendCommands(session.id, current);
        yield* merge(
          input.catalog.changes(cwd).pipe(map((catalog) => ({ catalog, patch: {} }))),
          fromQueue(entry.selected).pipe(map((patch) => ({ catalog: void 0, patch })))
        ).pipe(
          runFoldEffect(
            () => current,
            (previous, step) => {
              const next = step.catalog ?? previous;
              return changed(entry.attached, previous, next, step.patch).pipe(ignore, as(next));
            }
          )
        );
      }).pipe(ignore, forkIn(entry.scope));
      return {
        attached: entry.attached,
        configOptions: configOptions(current, yield* get(entry.attached.selection))
      };
    }),
    detach: fn("cli.acp.sessions.detach")(function* (sessionID) {
      const entry = sessions.get(sessionID);
      if (entry) yield* remove(sessionID, entry);
    }),
    release: fn("cli.acp.sessions.release")(function* (attached) {
      const entry = sessions.get(attached.id);
      if (entry?.attached === attached) yield* remove(attached.id, entry);
    }),
    require: fnUntraced(function* (sessionID) {
      const entry = sessions.get(sessionID);
      if (!entry) return yield* new SessionNotFoundError({ sessionId: sessionID });
      return entry.attached;
    }),
    fork: fn("cli.acp.sessions.fork")(function* (attached, effect) {
      const entry = sessions.get(attached.id);
      if (entry?.attached !== attached) return yield* new SessionNotFoundError({ sessionId: attached.id });
      yield* forkIn(effect, entry.scope, { startImmediately: true });
    }),
    // Update selection before switching so the echoed event is a no-op, and restore it if the switch fails.
    select: fnUntraced(function* (attached, change) {
      const current = sessions.get(attached.id);
      const entry = current?.attached === attached ? current : void 0;
      const tracked = entry && !holds(entry.confirmed, change) ? { ...change } : void 0;
      if (entry && tracked) entry.pending.push(tracked);
      const previous = yield* getAndUpdate(attached.selection, (selection) => ({ ...selection, ...change }));
      yield* ("model" in change ? input.client.session.switchModel({ sessionID: attached.id, model: change.model }) : input.client.session.switchAgent({ sessionID: attached.id, agent: change.modeID })).pipe(
        catch_(classify),
        onError(
          () => suspend(() => {
            if (entry && tracked && entry.pending.includes(tracked))
              entry.pending.splice(entry.pending.indexOf(tracked), 1);
            const latest = entry?.pending.findLast((item) => sameKind(item, change)) ?? field(entry?.confirmed ?? previous, change);
            return update(attached.selection, (selection) => ({ ...selection, ...latest }));
          })
        )
      );
    }),
    restoreMcp: fnUntraced(function* (attached) {
      if (mcpBySession.has(attached.id)) yield* registerMcp(attached, []);
    })
  };
});
function sameKind(a, b) {
  return "model" in a === "model" in b;
}
function sameChange(a, b) {
  return sameKind(a, b) && holds(a, b);
}
function sameModel(a, b) {
  return a?.providerID === b?.providerID && a?.id === b?.id && (a?.variant ?? "default") === (b?.variant ?? "default");
}
function holds(selection, change) {
  return "model" in change ? sameModel(selection.model, change.model) : selection.modeID === change.modeID;
}
function field(selection, change) {
  return "model" in change ? { model: selection.model } : { modeID: selection.modeID };
}
function mcpConfig(server) {
  if ("type" in server) {
    return new RemoteConfig({
      type: "remote",
      url: server.url,
      headers: Object.fromEntries(server.headers.map((header) => [header.name, header.value])),
      oauth: false
    });
  }
  return new LocalConfig({
    type: "local",
    command: [server.command, ...server.args],
    environment: Object.fromEntries(server.env.map((entry) => [entry.name, entry.value]))
  });
}

export { make };
