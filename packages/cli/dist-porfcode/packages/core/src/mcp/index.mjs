import * as Mcp from "./index.mjs";
import { ResourceContent as ResourceContent$1, ResourceCatalog as ResourceCatalog$1, ResourceTemplate as ResourceTemplate$1, Resource as Resource$1 } from '../../../schema/src/mcp.mjs';
import { ToolsChanged, StatusChanged, ExperimentalSubscriptionChanged, ExperimentalEvent, ResourcesChanged } from '../../../schema/src/mcp-event.mjs';
import { ephemeral } from '../../../schema/src/event.mjs';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { makeLocationNode } from '../../../util/src/effect/app-node.mjs';
import { httpFetch } from '../../../util/src/effect/app-node-platform.mjs';
import { node as node$6, Service as Service$7, Event } from '../credential.mjs';
import { node as node$3, Service as Service$4 } from '../bus.mjs';
import { waitForAbort } from '../../../util/src/process.mjs';
import '../environment/files.mjs';
import { node as node$2, Service as Service$3 } from '../environment/environment.mjs';
import { node as node$7, enabled } from '../flag.mjs';
import { node as node$4, Service as Service$5, ID as ID$1 } from '../form.mjs';
import { node as node$5, Service as Service$6, ID, MethodID } from '../integration.mjs';
import { node as node$8, Service as Service$9 } from '../kv.mjs';
import { makeUnsafe } from '../effect/keyed-mutex.mjs';
import { node as node$1, Service as Service$2 } from '../location.mjs';
import { Hash } from '../../../util/src/hash.mjs';
import { create, reconcile } from '../state.mjs';
import { EventStreamRejectedError, EventStreamTerminatedError, reopen } from './event-stream.mjs';
import { canonicalJson } from '../util/canonical-json.mjs';
import { KINDS, invalid, make as make$1 } from './connection.mjs';
import { node as node$9, Service as Service$8, catalogKey, key } from './pool.mjs';
import { SAVED_PREFIX, decodeSaved, encodeSaved, nextRetry } from './resilience.mjs';
import { parse } from './target.mjs';
import { absurd } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Function.mjs';
import { Service as Service$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, scope, fnUntraced, promise, provideService, forEach, logWarning, ensuring, suspend, timeout, map, ignore, acquireRelease, tap, sync, flatMap, onError, mapError, andThen, logInfo, void as void_$1, fn, fail, orElseSucceed, succeed, all, raceFirst, sleep, forkIn, as, catch as catch_ } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Fetch } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/FetchHttpClient.mjs';
import { makeRuntime } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/FiberSet.mjs';
import { fork, close, provide, addFinalizer } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Scope.mjs';
import { make, runtime, remove } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/FiberMap.mjs';
import { void as void_ } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Exit.mjs';
import { currentTimeMillis } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';
import { getOrUndefined } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { runForEach, unwrap, callback, tap as tap$1, filter, concat, fail as fail$1, tapError, retry, runDrain } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { join } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Fiber.mjs';
import { isFailure, isSuccess } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Result.mjs';
import { makeUnsafe as makeUnsafe$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Latch.mjs';
import { TaggedError, String, brand, Struct, optional } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { makeUnsafe as makeUnsafe$2 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Semaphore.mjs';
import { offer } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Queue.mjs';
import { setInputType, while as while_ } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schedule.mjs';

const ServerName = String.pipe(brand("MCP.ServerName"));
const PromptsChanged = ephemeral({ type: "mcp.prompts.changed", schema: { server: String } });
const SkillsChanged = ephemeral({ type: "mcp.skills.changed", schema: { server: String } });
const Resource = Resource$1;
const ResourceTemplate = ResourceTemplate$1;
const ResourceCatalog = ResourceCatalog$1;
const ResourceContent = ResourceContent$1;
class NotFoundError extends TaggedError()("MCP.NotFoundError", {
  server: ServerName
}) {
  get message() {
    return `MCP server not found: ${this.server}`;
  }
}
class ToolCallError extends TaggedError()("MCP.ToolCallError", {
  server: ServerName,
  tool: String,
  message: String
}) {
}
const unavailable = (server, entry) => {
  const status2 = offline(entry.phase);
  if (entry.retry && status2.status === "failed")
    return `MCP server "${server}" lost its connection: ${status2.error}. It reconnects on the next call; try again shortly.`;
  switch (status2.status) {
    case "failed":
      return `MCP server "${server}" is not connected: ${status2.error}. Reconnect it from /mcps.`;
    case "needs_auth":
      return `MCP server "${server}" needs authentication: ${status2.error}. Sign in from /mcps.`;
    case "disabled":
      return `MCP server "${server}" is disabled.`;
    case "pending":
      return `MCP server "${server}" is not connected.`;
    default:
      return absurd();
  }
};
const remoteTarget = (entry) => isSuccess(entry.target) && entry.target.success.type === "remote" ? entry.target.success : void 0;
const next = (phase, transition) => {
  switch (transition._tag) {
    case "Connecting":
      return starting(phase) ?? transition.attempt;
    case "Settled":
      return starting(phase) ? { _tag: "Idle" } : phase;
    case "Disabled":
      return { _tag: "Disabled" };
    case "Failed":
      return { _tag: "Failed", failure: transition.failure };
    default:
      return absurd();
  }
};
const advance = (entry, transition) => {
  const previous = entry.phase;
  entry.phase = next(previous, transition);
  if (entry.phase !== previous) settle(previous);
};
const settle = (phase) => {
  switch (phase._tag) {
    case "Starting":
      phase.settled.openUnsafe();
      return;
    case "Idle":
    case "Disabled":
    case "Failed":
      return;
    default:
      return absurd();
  }
};
const starting = (phase) => {
  switch (phase._tag) {
    case "Starting":
      return phase;
    case "Idle":
    case "Disabled":
    case "Failed":
      return void 0;
    default:
      return absurd();
  }
};
const disabled = (phase) => {
  switch (phase._tag) {
    case "Disabled":
      return true;
    case "Starting":
    case "Idle":
    case "Failed":
      return false;
    default:
      return absurd();
  }
};
const status = (entry) => {
  const phase = entry.phase;
  switch (phase._tag) {
    case "Idle":
      return entry.connection.client ? { status: "connected" } : offline(phase);
    case "Starting":
    case "Disabled":
    case "Failed":
      return offline(phase);
    default:
      return absurd();
  }
};
const offline = (phase) => {
  switch (phase._tag) {
    case "Starting":
    case "Idle":
      return { status: "pending" };
    case "Disabled":
      return { status: "disabled" };
    case "Failed":
      return phase.failure;
    default:
      return absurd();
  }
};
const STARTUP_GRACE_MS = 2e3;
const FALLBACK_LIST_TIMEOUT = "5 seconds";
const GLOBAL_ELICITATION_SESSION_ID = "global";
const URL_ELICITATION_FIELD_KEY = "elicitation";
const changes = {
  tools: ToolsChanged,
  resources: ResourcesChanged,
  prompts: PromptsChanged,
  skills: SkillsChanged
};
const MAX_CURSOR = 4096;
const isEnded = (error) => error instanceof EventStreamRejectedError || error instanceof EventStreamTerminatedError || error instanceof EventsUnavailableError;
const cloneConfig = (config) => structuredClone(config);
class Service extends Service$1()("@opencode/MCP") {
}
class EventsUnavailableError extends TaggedError()("MCP.EventsUnavailableError", {
  server: ServerName,
  message: String
}) {
}
Struct({
  clientInfo: optional(
    Struct({
      name: String,
      version: String
    })
  )
});
const followEvents = (server, input, open) => callback(
  (queue) => gen(function* () {
    let position = input.position ?? { cursor: null, seen: [] };
    let gap = false;
    const move = (next2) => {
      const moved = next2.cursor !== position.cursor;
      position = next2;
      return moved ? offer(queue, { type: "position", position }) : void_$1;
    };
    yield* unwrap(
      open.pipe(
        map(
          (events) => events.stream({ name: input.name, arguments: input.arguments, cursor: position.cursor })
        )
      )
    ).pipe(
      tap$1((message) => {
        if (message.type === "error")
          return logWarning("mcp event stream error", { server, name: input.name, code: message.error.code });
        if ((message.cursor?.length ?? 0) > MAX_CURSOR)
          return fail(
            new EventsUnavailableError({ server, message: "The MCP server sent an oversized event cursor." })
          );
        if (message.type === "heartbeat") return move({ ...position, cursor: message.cursor });
        if (message.type === "active") {
          gap ||= message.cursor !== null && message.truncated;
          position = { ...position, cursor: message.cursor };
          return offer(queue, { type: "position", position });
        }
        if (position.seen.includes(message.eventId)) return move({ ...position, cursor: message.cursor });
        position = { cursor: message.cursor, seen: [...position.seen, message.eventId].slice(-100) };
        const update = {
          type: "event",
          event: message,
          position,
          ...gap ? { truncated: true } : {}
        };
        gap = false;
        return offer(queue, update);
      }),
      // Stream.retry resets on output. Only a confirmed open resets the delay, not a failed attempt.
      filter((message) => message.type === "active"),
      concat(fail$1(new Error(`MCP server ${server} closed the event stream`))),
      tapError((error) => isEnded(error) ? void_$1 : offer(queue, { type: "pending" })),
      retry(
        reopen.pipe(
          setInputType(),
          while_(({ input: input2 }) => !isEnded(input2))
        )
      ),
      runDrain
    );
  })
);
const layer = (options) => effect(
  Service,
  gen(function* () {
    const location$1 = yield* Service$2;
    const environment = yield* Service$3;
    const skills = yield* enabled("mcp_skills");
    const bus = yield* Service$4;
    const forms = yield* Service$5;
    const integration = yield* Service$6;
    const credentials = yield* Service$7;
    const fetch = yield* Fetch;
    const pool = yield* Service$8;
    const kv = yield* Service$9;
    const resilient = yield* enabled("mcp_resilience");
    const root = yield* scope;
    const fork$1 = yield* makeRuntime();
    const servers = yield* fork(root, "parallel");
    const callbacks = yield* makeRuntime();
    if (resilient) fork$1(pool.maintenance);
    const entries = /* @__PURE__ */ new Map();
    const attached = /* @__PURE__ */ new Map();
    const locks = makeUnsafe();
    const transition = (effect) => forkIn(effect, root, { startImmediately: true }).pipe(flatMap(join));
    const attachedLocks = makeUnsafe();
    const urlElicitations = /* @__PURE__ */ new Map();
    const follow = (server, input) => {
      const name = ServerName.make(server);
      return unwrap(
        requireServer(name).pipe(
          as(
            followEvents(
              name,
              input,
              suspend(() => {
                const entry = entries.get(name);
                if (!entry || disabled(entry.phase))
                  return fail(
                    new EventsUnavailableError({ server: name, message: "The MCP server was removed or disabled." })
                  );
                const client = entry.connection.client;
                if (!client) return fail(new Error(`MCP server ${name} is not connected`));
                const events = client.events;
                if (!events)
                  return fail(
                    new EventsUnavailableError({ server: name, message: "The MCP server offers no events." })
                  );
                return succeed(events);
              })
            )
          )
        )
      );
    };
    const followed = /* @__PURE__ */ new Map();
    const streams = yield* make();
    const runStream = yield* runtime(streams)();
    const view = (sub) => ({
      id: sub.id,
      server: sub.server,
      name: sub.name,
      arguments: sub.arguments,
      status: sub.status,
      cursor: sub.position.cursor
    });
    const setStatus = (sub, status2) => suspend(() => {
      if (sub.status.status === status2.status) return void_$1;
      sub.status = status2;
      return bus.publish(ExperimentalSubscriptionChanged, { id: sub.id });
    });
    const publish = (sub) => follow(sub.server, { name: sub.name, arguments: sub.arguments, position: sub.position }).pipe(
      runForEach((update) => {
        if (update.type === "pending") return setStatus(sub, { status: "pending" });
        const publish2 = update.type === "event" ? bus.publish(ExperimentalEvent, {
          id: sub.id,
          server: sub.server,
          name: sub.name,
          eventId: update.event.eventId,
          timestamp: update.event.timestamp,
          data: update.event.data,
          cursor: update.event.cursor,
          ...update.truncated ? { truncated: true } : {}
        }) : void_$1;
        return publish2.pipe(
          andThen(
            sync(() => {
              sub.position = update.position;
            })
          ),
          andThen(setStatus(sub, { status: "active" }))
        );
      }),
      catch_(
        (error) => setStatus(
          sub,
          error instanceof EventStreamRejectedError || error instanceof EventStreamTerminatedError ? {
            status: "ended",
            reason: error instanceof EventStreamRejectedError ? "rejected" : "terminated",
            error: { code: error.code, message: error.message }
          } : { status: "ended", reason: "unavailable" }
        )
      )
    );
    const register = fnUntraced(function* (name, entry) {
      const target = remoteTarget(entry);
      if (!target || target.config.oauth === false) return;
      const suffix = "mcp_" + createHash("sha1").update(name + "\0" + target.config.url).digest("hex").slice(0, 16);
      const integrationID = ID.make(suffix);
      entry.integrationID = integrationID;
      const methodID = MethodID.make(suffix);
      const scope = yield* fork(root);
      entry.registration = { dispose: close(scope, void_) };
      yield* integration.transform((editor) => {
        editor.update(integrationID, (ref) => {
          ref.name = name;
          ref.metadata = { source: "mcp" };
        });
        editor.method.update({
          integrationID,
          method: { id: methodID, type: "oauth", label: name },
          authorize: () => gen(function* () {
            const { McpOAuth } = yield* promise(() => import('./oauth.mjs'));
            return yield* McpOAuth.authorize({ name, target, integrationID, methodID }).pipe(
              provideService(Service$7, credentials),
              provideService(Fetch, fetch)
            );
          })
        });
      }).pipe(provide(scope));
    });
    const requireServer = fnUntraced(function* (name) {
      const entry = entries.get(name);
      if (!entry) return yield* new NotFoundError({ server: name });
      return entry;
    });
    const connected = fnUntraced(function* (name) {
      const entry = yield* requireServer(name);
      yield* entry.startup.await;
      if (entry.retry) yield* transition(revive(entry).pipe(locks.withLock(name)));
      return { entry, client: entry.connection.client };
    });
    const selectCredential = (entry) => entry.config.type === "remote" && entry.integrationID ? credentials.list(entry.integrationID).pipe(
      map((rows) => {
        const credential = rows.at(-1);
        entry.credentialID = credential?.id;
        return credential;
      })
    ) : succeed(void 0);
    const connectProvider = fnUntraced(function* (name, entry, credential) {
      const target = remoteTarget(entry);
      if (!target || !entry.integrationID) return void 0;
      const { McpOAuth } = yield* promise(() => import('./oauth.mjs'));
      return yield* McpOAuth.connectProvider({ server: name, target, credential }).pipe(
        provideService(Service$7, credentials),
        provideService(Fetch, fetch)
      );
    });
    const revive = fnUntraced(function* (entry) {
      if (!entry.retry || entry.connection.client) return;
      if ((yield* currentTimeMillis) < entry.retry.retryAt) return;
      yield* entry.connection.start;
    });
    const savedKeys = fnUntraced(function* (entry, credentialID) {
      const cwd = yield* promise(async () => {
        if (entry.config.type !== "local") return void 0;
        const { McpStdio } = await import('./stdio.mjs');
        return McpStdio.resolveCwd(location$1.directory, entry.config.cwd);
      });
      const key = (cwd2) => SAVED_PREFIX + Hash.sha256(
        JSON.stringify([
          location$1.workspaceID,
          entry.config.type === "remote" ? catalogKey({
            config: entry.config,
            credential: credentialID,
            clientInfo: options?.clientInfo,
            skills
          }) : catalogKey({
            config: entry.config,
            cwd: cwd2,
            clientInfo: options?.clientInfo,
            skills
          })
        ])
      );
      return entry.config.type === "local" ? [key(cwd), key()] : [key()];
    });
    const load = fnUntraced(function* (name, entry) {
      if (entry.config.disabled || !resilient) return;
      const credential = yield* selectCredential(entry);
      for (const key of yield* savedKeys(entry, credential?.id)) {
        const saved = getOrUndefined(decodeSaved(yield* kv.get(key)));
        if (!saved) continue;
        entry.retained = { tools: saved.tools, instructions: saved.instructions };
        return yield* bus.publish(ToolsChanged, { server: name });
      }
    });
    const save = fnUntraced(function* (entry) {
      const tools = entry.connection.tools;
      if (!tools || !resilient) return;
      const value = encodeSaved({
        updated: yield* currentTimeMillis,
        tools,
        instructions: entry.connection.skills?.some((skill) => skill.resources !== "dynamic") ? void 0 : entry.connection.client?.instructions
      });
      const keys = yield* savedKeys(entry, entry.credentialID);
      yield* forEach(keys, (key) => kv.set(key, value), { discard: true });
    });
    const dropRetained = fnUntraced(function* (name, entry) {
      entry.retry = void 0;
      entry.tagged = void 0;
      if (!entry.retained) return;
      entry.retained = void 0;
      yield* bus.publish(ToolsChanged, { server: name });
    });
    const retain = fnUntraced(function* (entry, snapshot) {
      if (!resilient) return;
      const tools = snapshot ? snapshot.tools : entry.connection.tools ?? entry.retained?.tools ?? entry.tagged?.source;
      const instructions = snapshot ? snapshot.instructions : entry.connection.client?.instructions ?? entry.retained?.instructions;
      const skills2 = snapshot ? snapshot.skills : entry.connection.skills;
      entry.retained = tools ? { tools, instructions: skills2?.some((skill) => skill.resources !== "dynamic") ? void 0 : instructions } : void 0;
    });
    const restart = fnUntraced(function* (entry) {
      yield* retain(entry);
      entry.retry = void 0;
      yield* entry.connection.stop;
      yield* entry.connection.start;
    });
    const drop = fnUntraced(function* (name, entry, failure, snapshot) {
      yield* retain(entry, snapshot);
      entry.retry = failure.status === "failed" ? { failures: 0, retryAt: 0 } : void 0;
      advance(entry, { _tag: "Failed", failure });
      yield* entry.connection.stop;
      yield* logWarning("mcp connection dropped", { server: name, error: failure.error });
      yield* bus.publish(StatusChanged, { server: name });
    });
    const elicitation = {
      create: (input) => gen(function* () {
        if (input.params.mode === "url") {
          const formID = ID$1.create();
          const elicitationID = input.params.elicitationId;
          const key = elicitationID === void 0 ? void 0 : input.server + "\0" + elicitationID;
          if (key) urlElicitations.set(key, formID);
          return yield* forms.ask({
            id: formID,
            sessionID: GLOBAL_ELICITATION_SESSION_ID,
            title: `${input.server} is requesting input`,
            metadata: {
              kind: "mcp-elicitation",
              server: input.server,
              ...elicitationID === void 0 ? {} : { elicitationID },
              message: input.params.message
            },
            fields: [{ key: URL_ELICITATION_FIELD_KEY, type: "external", url: input.params.url }]
          }).pipe(
            raceFirst(waitForAbort(input.signal)),
            ensuring(sync(() => key && urlElicitations.delete(key))),
            map(
              (state2) => ({
                action: state2.status === "answered" ? "accept" : "cancel"
              })
            )
          );
        }
        const params = input.params;
        const [field, ...fields] = Object.entries(params.requestedSchema.properties).map(
          ([key, property]) => toElicitationField(key, property, params.requestedSchema.required?.includes(key) === true)
        );
        if (!field) return { action: "accept", content: {} };
        return yield* forms.ask({
          sessionID: GLOBAL_ELICITATION_SESSION_ID,
          title: `${input.server} is requesting input`,
          metadata: { kind: "mcp-elicitation", server: input.server, message: params.message },
          fields: [field, ...fields]
        }).pipe(
          raceFirst(waitForAbort(input.signal)),
          map((state2) => {
            if (state2.status !== "answered") return { action: "cancel" };
            return {
              action: "accept",
              content: Object.fromEntries(
                Object.entries(state2.answer).map(
                  ([key, value]) => typeof value === "object" ? [key, Array.from(value)] : [key, value]
                )
              )
            };
          })
        );
      }).pipe(
        // A shared connection runs its handlers outside this Location; forms must still belong to it.
        provideService(Service$2, location$1)
      ),
      complete: (input) => gen(function* () {
        const formID = urlElicitations.get(input.server + "\0" + input.elicitationID);
        if (!formID) return;
        yield* forms.reply({ id: formID, answer: { [URL_ELICITATION_FIELD_KEY]: true } }).pipe(ignore);
      })
    };
    const makeEntry = (name, config, started) => {
      const pooled = config.pool === true && config.protocol !== "legacy" && (config.type === "remote" || environment.local === true);
      const base = {
        authProvider: suspend(
          () => selectCredential(entry).pipe(flatMap((credential) => connectProvider(name, entry, credential)))
        ),
        elicitation,
        environment,
        fetch,
        scope: servers,
        lock: locks.withLock(name),
        callbacks,
        fork: fork$1,
        events: {
          connecting: gen(function* () {
            advance(entry, {
              _tag: "Connecting",
              attempt: { _tag: "Starting", started: yield* currentTimeMillis, settled: makeUnsafe$1() }
            });
            yield* bus.publish(StatusChanged, { server: name });
          }),
          connected: gen(function* () {
            advance(entry, { _tag: "Settled" });
            entry.retained = void 0;
            entry.retry = void 0;
            yield* save(entry);
            yield* logInfo("mcp connected", { server: name, tools: entry.connection.tools?.length });
            for (const kind of KINDS) yield* bus.publish(changes[kind], { server: name });
            yield* bus.publish(StatusChanged, { server: name });
          }),
          failed: (failure) => gen(function* () {
            if (entry.retained) {
              entry.retry = failure.status === "failed" ? nextRetry(entry.retry, yield* currentTimeMillis) : void 0;
              advance(entry, { _tag: "Failed", failure });
              yield* logWarning("mcp reconnect failed", { server: name, error: failure.error });
              return yield* bus.publish(StatusChanged, { server: name });
            }
            entry.retry = void 0;
            advance(entry, { _tag: "Failed", failure });
            yield* logWarning("mcp connect failed", { server: name, status: failure });
            yield* bus.publish(StatusChanged, { server: name });
          }),
          // An attempt interrupted before it reported an outcome stays pending, but no longer holds anyone up.
          settled: suspend(() => {
            advance(entry, { _tag: "Settled" });
            return entry.startup.open;
          }),
          closed: (failure, snapshot) => gen(function* () {
            if (resilient) return yield* drop(name, entry, failure, snapshot);
            entry.retry = void 0;
            advance(entry, { _tag: "Failed", failure });
            yield* entry.connection.stop;
            yield* bus.publish(StatusChanged, { server: name });
          }),
          // The connection performs the recovery itself, which is important when a pool owns that connection.
          expired: gen(function* () {
            if (!resilient) return;
            yield* retain(entry);
            entry.retry = { failures: 0, retryAt: 0 };
            advance(entry, { _tag: "Failed", failure: { status: "failed", error: "MCP session expired" } });
            yield* bus.publish(StatusChanged, { server: name });
          }),
          changed: (kind) => gen(function* () {
            if (kind === "tools" || kind === "skills") yield* save(entry);
            yield* bus.publish(changes[kind], { server: name });
          })
        }
      };
      const connection = (spec) => pooled ? pool.connection({
        ...base,
        spec,
        select: gen(function* () {
          if (spec.target.type === "remote") {
            const credential = yield* selectCredential(entry);
            return {
              key: key({ ...spec, config: spec.target.config, credential: credential?.id }),
              authProvider: connectProvider(name, entry, credential)
            };
          }
          const { McpStdio } = yield* promise(() => import('./stdio.mjs'));
          return {
            key: key({
              ...spec,
              config: spec.target.config,
              cwd: McpStdio.resolveCwd(spec.directory, spec.target.config.cwd)
            }),
            authProvider: base.authProvider
          };
        })
      }) : make$1({ ...base, spec, endpointLoads: pool.endpointLoads });
      const target = parse(name, config);
      const entry = {
        config,
        target,
        phase: { _tag: "Starting", started, settled: makeUnsafe$1() },
        startup: makeUnsafe$1(),
        connection: isFailure(target) ? invalid(base.events, target.failure) : connection({
          name,
          target: target.success,
          directory: location$1.directory,
          clientInfo: options?.clientInfo,
          skills
        })
      };
      return entry;
    };
    const serverTools = (name, entry) => {
      const source = entry.connection.tools ?? entry.retained?.tools;
      if (!source) return [];
      if (entry.tagged?.source !== source)
        entry.tagged = {
          source,
          tools: source.map(
            (tool) => ({
              ...tool,
              server: name,
              codemode: entry.config.codemode
            })
          )
        };
      return entry.tagged.tools;
    };
    const toCatalog = (name, catalog) => ResourceCatalog.make({
      resources: catalog.resources.map(
        (resource) => Resource.make({
          server: name,
          name: resource.name,
          uri: resource.uri,
          description: resource.description,
          mimeType: resource.mimeType
        })
      ),
      templates: catalog.templates.map(
        (template) => ResourceTemplate.make({
          server: name,
          name: template.name,
          uriTemplate: template.uriTemplate,
          description: template.description,
          mimeType: template.mimeType
        })
      )
    });
    const disposeServer = fnUntraced(function* (name, entry) {
      advance(entry, { _tag: "Settled" });
      yield* entry.connection.stop;
      yield* dropRetained(name, entry);
      if (entry.registration) yield* entry.registration.dispose;
    });
    const replaceServer = fnUntraced(function* (name, serverConfig) {
      const previous = entries.get(name);
      if (previous) yield* disposeServer(name, previous);
      const entry = makeEntry(name, serverConfig, yield* currentTimeMillis);
      entries.set(name, entry);
      yield* gen(function* () {
        yield* register(name, entry);
        yield* load(name, entry);
        if (serverConfig.disabled) {
          advance(entry, { _tag: "Disabled" });
          yield* bus.publish(StatusChanged, { server: name });
          return;
        }
        yield* entry.connection.start;
      }).pipe(
        // Settle startup even when registration fails or replacement is interrupted, so readers cannot hang.
        ensuring(
          suspend(() => {
            advance(entry, { _tag: "Settled" });
            return entry.startup.open;
          })
        )
      );
    });
    const removeServer = fnUntraced(function* (name, entry) {
      yield* disposeServer(name, entry);
      entries.delete(name);
      yield* bus.publish(StatusChanged, { server: name });
    });
    const toAttachedTools = (server, tools) => tools.map((tool) => ({ ...tool, server }));
    const detach = fnUntraced(function* (name, entry) {
      const stack = attached.get(name) ?? [];
      if (!stack.includes(entry)) return;
      const remaining = stack.filter((item) => item !== entry);
      const next2 = remaining.at(-1);
      if (!next2) {
        attached.delete(name);
        yield* close(entry.scope, void_);
        return yield* bus.publish(ToolsChanged, { server: name });
      }
      attached.set(name, remaining);
      yield* close(entry.scope, void_);
      if (stack.at(-1) !== entry) return;
      const previous = next2.tools;
      yield* next2.client.tools().pipe(
        timeout(FALLBACK_LIST_TIMEOUT),
        map((tools) => {
          next2.tools = toAttachedTools(name, tools);
        }),
        ignore
      );
      if (!isDeepStrictEqual(entry.tools, next2.tools) || !isDeepStrictEqual(previous, next2.tools))
        yield* bus.publish(ToolsChanged, { server: name });
    });
    const attach = fnUntraced(function* (name, transport) {
      const { McpClient } = yield* promise(() => import('./client.mjs'));
      const scope = yield* acquireRelease(fork(root), (scope2) => close(scope2, void_));
      yield* addFinalizer(scope, promise(() => transport.close()).pipe(ignore));
      let closed = false;
      const result = yield* McpClient.connect({
        server: name,
        target: { type: "attached", transport },
        directory: location$1.directory,
        elicitation,
        clientInfo: options?.clientInfo
      }).pipe(
        tap(
          (connection) => sync(
            () => connection.onClose(() => {
              closed = true;
            })
          )
        ),
        flatMap((connection) => connection.tools().pipe(map((tools) => ({ connection, tools })))),
        provideService(Service$3, environment),
        provide(scope),
        onError(() => close(scope, void_)),
        mapError(
          (error) => error instanceof McpClient.ConnectError ? error : new McpClient.ConnectError({ server: name, message: error.message })
        )
      );
      const register2 = gen(function* () {
        if (closed) {
          yield* close(scope, void_);
          return yield* new McpClient.ConnectError({ server: name, message: "Connection closed" });
        }
        const entry = { scope, client: result.connection, tools: toAttachedTools(name, result.tools) };
        attached.set(name, [...attached.get(name) ?? [], entry]);
        const locked = (effect) => fork$1(effect.pipe(attachedLocks.withLock(name), ignore));
        result.connection.onClose(() => locked(detach(name, entry)));
        const refresh = result.connection.tools().pipe(
          timeout(FALLBACK_LIST_TIMEOUT),
          map((tools) => {
            entry.tools = toAttachedTools(name, tools);
          }),
          andThen(bus.publish(ToolsChanged, { server: name }))
        );
        result.connection.onToolsChanged(
          () => locked(suspend(() => attached.get(name)?.at(-1) === entry ? refresh : void_$1))
        );
        yield* logInfo("mcp client attached", { server: name, tools: entry.tools.length });
        yield* bus.publish(ToolsChanged, { server: name });
        return entry;
      });
      yield* acquireRelease(
        register2.pipe(attachedLocks.withLock(name)),
        (entry) => detach(name, entry).pipe(attachedLocks.withLock(name))
      );
    });
    let booted = false;
    const overrides = /* @__PURE__ */ new Map();
    const reconcileLock = makeUnsafe$2(1);
    const reconcile$1 = fnUntraced(function* () {
      const servers2 = state.get();
      if (!booted) {
        booted = true;
        const started = yield* currentTimeMillis;
        for (const [name, server] of servers2) {
          entries.set(name, makeEntry(name, server, started));
        }
        yield* forEach(entries, ([name, entry]) => register(name, entry), { discard: true });
        yield* forEach(entries, ([name, entry]) => load(name, entry), {
          concurrency: "unbounded",
          discard: true
        });
        for (const [name, entry] of entries) {
          if (entry.config.disabled) {
            advance(entry, { _tag: "Disabled" });
            entry.startup.openUnsafe();
            yield* bus.publish(StatusChanged, { server: name });
            continue;
          }
          fork$1(
            gen(function* () {
              if (!starting(entry.phase)) return yield* entry.startup.open;
              yield* entry.connection.start;
            }).pipe(locks.withLock(name))
          );
        }
        return;
      }
      for (const [name, entry] of entries) {
        const updated = servers2.get(name);
        if (isDeepStrictEqual(entry.config, updated)) continue;
        yield* (updated ? replaceServer(name, updated) : removeServer(name, entry)).pipe(locks.withLock(name));
      }
      for (const [name, updated] of servers2) {
        if (!entries.has(name)) yield* replaceServer(name, updated).pipe(locks.withLock(name));
      }
    });
    const reconnect = (integrationID) => gen(function* () {
      const match = Array.from(entries).find(([, entry]) => entry.integrationID === integrationID);
      if (!match) return;
      const name = match[0];
      yield* gen(function* () {
        const entry = entries.get(name);
        if (!entry || entry.integrationID !== integrationID) return;
        if (disabled(entry.phase)) return;
        yield* restart(entry);
      }).pipe(locks.withLock(name));
    });
    fork$1(
      bus.subscribe(Event.Switched).pipe(runForEach((event) => sync(() => fork$1(reconnect(event.data.integrationID)))))
    );
    const state = create({
      name: "mcp",
      initial: () => new Map(
        Array.from(overrides).flatMap(
          ([name, config]) => config === false ? [] : [[name, cloneConfig(config)]]
        )
      ),
      editor: (servers2) => ({
        list: () => Array.from(servers2),
        get: (server) => servers2.get(ServerName.make(server)),
        set: (server, serverConfig) => {
          const name = ServerName.make(server);
          if (overrides.get(name) === false) return;
          servers2.set(name, cloneConfig(serverConfig));
        },
        update: (server, update) => {
          const current = servers2.get(ServerName.make(server));
          if (!current) return;
          update(current);
        },
        remove: (server) => servers2.delete(ServerName.make(server))
      }),
      notify: () => reconcile(root, fork$1, () => reconcileLock.withPermit(reconcile$1()))
    });
    return Service.of({
      transform: state.transform,
      reload: state.reload,
      servers: fn("MCP.servers")(function* () {
        return Array.from(entries).toSorted(([a], [b]) => a.localeCompare(b)).map(
          ([name, entry]) => ({
            name,
            status: status(entry),
            title: entry.connection.client?.title,
            integrationID: entry.integrationID
          })
        );
      }),
      add: fn("MCP.add")(function* (server, config) {
        const name = ServerName.make(server);
        overrides.set(name, config);
        yield* state.reload();
      }),
      connect: fn("MCP.connect")(function* (server) {
        const name = ServerName.make(server);
        yield* transition(
          gen(function* () {
            const entry = yield* requireServer(name);
            yield* restart(entry);
          }).pipe(locks.withLock(name))
        );
      }),
      disconnect: fn("MCP.disconnect")(function* (server) {
        const name = ServerName.make(server);
        yield* transition(
          gen(function* () {
            const entry = yield* requireServer(name);
            yield* entry.connection.stop;
            advance(entry, { _tag: "Disabled" });
            yield* bus.publish(StatusChanged, { server: name });
            yield* dropRetained(name, entry);
          }).pipe(locks.withLock(name))
        );
      }),
      remove: fn("MCP.remove")(function* (server) {
        const name = ServerName.make(server);
        yield* requireServer(name);
        overrides.set(name, false);
        yield* state.reload();
      }),
      attach: fn("MCP.attach")(function* (client, transport) {
        yield* attach(ServerName.make(client), transport);
      }),
      // Reads report what is connected now; servers still starting contribute once they publish a change.
      tools: fn("MCP.tools")(function* () {
        const clients = Array.from(attached.values()).flatMap((stack) => stack.at(-1)?.tools ?? []);
        const shadowed = new Set(clients.map((tool) => `${tool.server}\0${tool.name}`));
        return [
          ...Array.from(entries).flatMap(([name, entry]) => serverTools(name, entry)).filter((tool) => !shadowed.has(`${tool.server}\0${tool.name}`)),
          ...clients
        ].toSorted((a, b) => a.server.localeCompare(b.server) || a.name.localeCompare(b.name));
      }),
      awaitStartup: fn("MCP.awaitStartup")(function* () {
        const now = yield* currentTimeMillis;
        yield* all(
          Array.from(entries.values()).flatMap((entry) => {
            const attempt = starting(entry.phase);
            if (!attempt || entry.retained) return [];
            const remaining = attempt.started + STARTUP_GRACE_MS - now;
            return remaining > 0 ? [attempt.settled.await.pipe(raceFirst(sleep(remaining)))] : [];
          }),
          { concurrency: "unbounded", discard: true }
        );
      }),
      callTool: fn("MCP.callTool")(function* (input) {
        const server = ServerName.make(input.server);
        const call = (connection) => connection.callTool({ name: input.name, args: input.args, sessionID: input.sessionID });
        const failed = (owner) => mapError(
          (error) => new ToolCallError({
            server,
            tool: input.name,
            message: `MCP tool "${input.name}" on ${owner} "${server}" failed: ${error.message}`
          })
        );
        const client = attached.get(server)?.at(-1);
        if (client && (client.tools.some((tool) => tool.name === input.name) || !entries.has(server)))
          return yield* call(client.client).pipe(failed("client"));
        const target = yield* connected(server);
        if (!target.client)
          return yield* new ToolCallError({
            server,
            tool: input.name,
            message: unavailable(server, target.entry)
          });
        return yield* target.entry.connection.recovering(target.client, call).pipe(failed("server"));
      }),
      instructions: fn("MCP.instructions")(function* () {
        const clients = Array.from(attached).flatMap(([server, stack]) => {
          const instructions = stack.at(-1)?.client.instructions;
          return instructions ? [{ server, instructions }] : [];
        });
        const replaced = new Set(clients.map((client) => client.server));
        return Array.from(entries).flatMap(([server, entry]) => {
          const instructions = entry.connection.client?.instructions ?? entry.retained?.instructions;
          if (!instructions || entry.connection.skills?.some((skill) => skill.resources !== "dynamic")) return [];
          return replaced.has(server) ? [] : [{ server, instructions }];
        }).concat(clients).toSorted((a, b) => a.server.localeCompare(b.server));
      }),
      prompts: fn("MCP.prompts")(function* () {
        return Array.from(entries).flatMap(
          ([server, entry]) => (entry.connection.prompts ?? []).map((prompt) => ({ ...prompt, server }))
        ).toSorted((a, b) => a.server.localeCompare(b.server) || a.name.localeCompare(b.name));
      }),
      prompt: fn("MCP.prompt")(function* (input) {
        const target = yield* connected(ServerName.make(input.server));
        if (!target.client) return void 0;
        return yield* target.entry.connection.recovering(
          target.client,
          (connection) => connection.prompt({ name: input.name, args: input.args })
        );
      }),
      resourceCatalog: fn("MCP.resourceCatalog")(function* () {
        const empty = ResourceCatalog.make({ resources: [], templates: [] });
        const catalogs = yield* forEach(
          Array.from(entries),
          ([name, entry]) => entry.connection.client ? entry.connection.catalog(entry.connection.client).pipe(
            map((catalog) => toCatalog(name, catalog)),
            orElseSucceed(() => empty)
          ) : succeed(empty),
          { concurrency: "unbounded" }
        );
        return mergeCatalogs(catalogs);
      }),
      resources: fn("MCP.resources")(function* (input) {
        const name = ServerName.make(input.server);
        const target = yield* connected(name);
        if (!target.client) return ResourceCatalog.make({ resources: [], templates: [] });
        return mergeCatalogs([toCatalog(name, yield* target.entry.connection.catalog(target.client))]);
      }),
      readResource: fn("MCP.readResource")(function* (input) {
        const name = ServerName.make(input.server);
        const target = yield* connected(name);
        if (!target.client) return void 0;
        const result = yield* target.entry.connection.recovering(
          target.client,
          (connection) => connection.readResource({ uri: input.uri })
        );
        if (!result) return void 0;
        return ResourceContent.make({
          server: name,
          uri: input.uri,
          contents: result.contents.map(
            (part) => "text" in part ? { type: "text", uri: part.uri, text: part.text, mimeType: part.mimeType } : { type: "blob", uri: part.uri, blob: part.blob, mimeType: part.mimeType }
          )
        });
      }),
      skills: fn("MCP.skills")(function* () {
        return Array.from(entries).flatMap(
          ([server, entry]) => (entry.connection.skills ?? []).map((skill) => ({ server, entry: skill }))
        );
      }),
      getSkill: fn("MCP.getSkill")(function* (input) {
        const name = ServerName.make(input.server);
        const target = yield* connected(name);
        if (!target.client) return yield* fail(new Error(unavailable(name, target.entry)));
        return yield* target.entry.connection.recovering(
          target.client,
          (connection) => connection.skills ? connection.skills.get(input.uri) : fail(new Error(`MCP server "${name}" does not offer skills`))
        );
      }),
      readSkill: fn("MCP.readSkill")(function* (input) {
        const name = ServerName.make(input.server);
        const target = yield* connected(name);
        if (!target.client) return yield* fail(new Error(unavailable(name, target.entry)));
        return yield* target.entry.connection.recovering(
          target.client,
          (connection) => connection.skills ? connection.skills.read(input.entry, input.ref) : fail(new Error(`MCP server "${name}" does not offer skills`))
        );
      }),
      events: fn("MCP.events")(function* (server) {
        return (yield* connected(ServerName.make(server))).client?.events;
      }),
      follow,
      subscribe: fn("MCP.subscribe")(function* (server, input) {
        const name = ServerName.make(server);
        yield* requireServer(name);
        const id = "mcpsub_" + Hash.sha256(canonicalJson([name, input.name, input.arguments ?? {}])).slice(0, 24);
        const existing = followed.get(id);
        if (existing && existing.status.status !== "ended") return view(existing);
        const sub = {
          id,
          server: name,
          name: input.name,
          arguments: input.arguments,
          status: { status: "pending" },
          // Only a resumed subscription keeps the event IDs it delivered; one given a cursor starts over from it.
          position: input.cursor === void 0 ? existing?.position ?? { cursor: null, seen: [] } : { cursor: input.cursor, seen: [] }
        };
        followed.set(id, sub);
        yield* bus.publish(ExperimentalSubscriptionChanged, { id });
        runStream(id, publish(sub));
        return view(sub);
      }),
      unsubscribe: fn("MCP.unsubscribe")(function* (id) {
        if (!followed.delete(id)) return;
        yield* remove(streams, id);
        yield* bus.publish(ExperimentalSubscriptionChanged, { id });
      }),
      subscriptions: fn("MCP.subscriptions")(function* () {
        return Array.from(followed.values(), view);
      })
    });
  })
);
function mergeCatalogs(catalogs) {
  return ResourceCatalog.make({
    resources: catalogs.flatMap((catalog) => catalog.resources).toSorted(
      (a, b) => a.server.localeCompare(b.server) || a.name.localeCompare(b.name) || a.uri.localeCompare(b.uri)
    ),
    templates: catalogs.flatMap((catalog) => catalog.templates).toSorted(
      (a, b) => a.server.localeCompare(b.server) || a.name.localeCompare(b.name) || a.uriTemplate.localeCompare(b.uriTemplate)
    )
  });
}
function configured(options) {
  return makeLocationNode({
    service: Service,
    layer: layer(options),
    deps: [
      node$1,
      node$2,
      node$3,
      node$4,
      node$5,
      node$6,
      node$7,
      node$8,
      httpFetch,
      node$9
    ]
  });
}
const node = configured();
function toElicitationField(key, property, required) {
  const machineTitle = /^(boolean|string|number|integer|array|object)(\s+with\b.*|\s+in\b.*)?$/i;
  const title = property.title && !machineTitle.test(property.title.trim()) ? property.title : property.description ?? key;
  const base = {
    key,
    title,
    description: property.description === title ? void 0 : property.description,
    required: required || void 0
  };
  switch (property.type) {
    case "boolean":
      return { ...base, type: "boolean", default: property.default };
    case "number":
    case "integer":
      return {
        ...base,
        type: property.type,
        minimum: property.minimum,
        maximum: property.maximum,
        default: property.default
      };
    case "array":
      return {
        ...base,
        type: "multiselect",
        options: "anyOf" in property.items ? property.items.anyOf.map((option) => ({ value: option.const, label: option.title })) : property.items.enum.map((value) => ({ value, label: value })),
        custom: false,
        minItems: property.minItems,
        maxItems: property.maxItems,
        default: property.default
      };
    case "string": {
      const options = "oneOf" in property ? property.oneOf.map((option) => ({ value: option.const, label: option.title })) : "enum" in property ? property.enum.map((value, index) => ({
        value,
        label: ("enumNames" in property ? property.enumNames?.[index] : void 0) ?? value
      })) : void 0;
      return {
        ...base,
        type: "string",
        format: "format" in property ? property.format : void 0,
        minLength: "minLength" in property ? property.minLength : void 0,
        maxLength: "maxLength" in property ? property.maxLength : void 0,
        default: property.default,
        options,
        custom: options ? false : void 0
      };
    }
  }
}

export { EventsUnavailableError, NotFoundError, PromptsChanged, Resource, ResourceCatalog, ResourceContent, ResourceTemplate, ServerName, Service, SkillsChanged, ToolCallError, configured, followEvents, layer, node };
