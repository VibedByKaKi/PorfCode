import * as McpPool from "./pool.mjs";
import { node as node$2 } from '../../../util/src/cross-spawn-spawner.mjs';
import { makeGlobalNode } from '../../../util/src/effect/app-node.mjs';
import { httpFetch } from '../../../util/src/effect/app-node-platform.mjs';
import { ChildProcessSpawner } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/process/ChildProcessSpawner.mjs';
import { makeUnsafe } from '../effect/keyed-mutex.mjs';
import { node as node$3, Service as Service$2 } from '../database/database.mjs';
import { node as node$1, Service as Service$1 } from '../environment/host.mjs';
import '../../../util/src/process.mjs';
import '../environment/files.mjs';
import { local, bare } from '../environment/environment.mjs';
import { fingerprint as fingerprint$1 } from '../shared-cache.mjs';
import { canonicalJson } from '../util/canonical-json.mjs';
import { make, readCatalog, KINDS } from './connection.mjs';
import { prune } from './resilience.mjs';
import { withProtocol } from './target.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, scope, cached, fnUntraced, acquireRelease, sync, onError, suspend, void as void_, logWarning, onInterrupt, onExit, ignore, succeed as succeed$1, raceAll, undefined as undefined_ } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { makeRuntime } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/FiberSet.mjs';
import { Fetch } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/FetchHttpClient.mjs';
import { await as _await, succeed, makeUnsafe as makeUnsafe$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Deferred.mjs';
import { squash } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';
import { interrupt } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Fiber.mjs';
import { makeUnsafe as makeUnsafe$2 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Semaphore.mjs';
import { fork, addFinalizer, provide, close } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Scope.mjs';
import { isSuccess, void as void_$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Exit.mjs';
import { interruptWhen } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { makeUnsafe as makeUnsafe$3 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Latch.mjs';
import { Service as Service$3 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';

class Service extends Service$3()("@opencode/McpPool") {
}
const key = (input) => catalogKey(input);
const catalogKey = (input) => {
  const spec = {
    clientInfo: input.clientInfo ?? null,
    skills: input.skills ?? false
  };
  const timeout = {
    startup: input.config.timeout?.startup ?? null,
    catalog: input.config.timeout?.catalog ?? null,
    execution: input.config.timeout?.execution ?? null
  };
  const common = {
    type: input.config.type,
    timeout,
    protocol: input.config.protocol ?? "auto",
    disabled: null,
    pool: null
  };
  if ("credential" in input) {
    const oauth = input.config.oauth;
    return canonicalJson({
      ...spec,
      ...common,
      credential: input.credential ?? null,
      url: input.config.url,
      headers: fingerprint(input.config.headers),
      oauth: oauth === false ? false : {
        client_id: oauth?.client_id ?? null,
        client_secret: fingerprint(oauth?.client_secret),
        scope: oauth?.scope ?? null,
        callback_port: oauth?.callback_port ?? null,
        redirect_uri: oauth?.redirect_uri ?? null,
        auth_server_metadata_url: oauth?.auth_server_metadata_url ?? null
      },
      // A remote server's URL gains ?codemode=false unless Code Mode is off.
      codemode: input.config.codemode !== false
    });
  }
  return canonicalJson({
    ...spec,
    ...common,
    plane: "host",
    command: input.config.command,
    // Where the configured `cwd` resolves to, so equal paths written differently still match.
    cwd: input.cwd ?? null,
    environment: fingerprint(input.config.environment),
    // Decides how this Location exposes the tools, not how the connection behaves.
    codemode: null
  });
};
function fingerprint(secret) {
  if (secret === void 0 || typeof secret === "object" && Object.keys(secret).length === 0) return null;
  return fingerprint$1(typeof secret === "string" ? secret : canonicalJson(secret));
}
const layer = effect(
  Service,
  gen(function* () {
    const scope$1 = yield* scope;
    const run = yield* makeRuntime();
    const hostCapability = yield* Service$1;
    const spawner = yield* ChildProcessSpawner;
    const host = hostCapability.available ? local(spawner) : bare(spawner);
    const fetch = yield* Fetch;
    const database = yield* Service$2;
    const maintenance = yield* cached(prune(database));
    const slots = /* @__PURE__ */ new Map();
    const endpointLoads = makeUnsafe();
    const unpoolable = /* @__PURE__ */ new Map();
    const unfixed = /* @__PURE__ */ new Set();
    const open = (key2, spec) => {
      const slot = {
        holders: /* @__PURE__ */ new Set(),
        lock: makeUnsafe$2(1),
        outcome: makeUnsafe$1(),
        connected: false,
        connection: make({
          spec,
          endpointLoads,
          shared: true,
          // Every holder of a key presents the same credential, so any of them can build the provider.
          authProvider: suspend(() => slot.holders.values().next().value?.authProvider ?? undefined_),
          elicitation: {
            // Elicitations a request carries reach that request's Location. Any other one, which the
            // server could not tie to a request, goes to every holder and the first answer wins; the
            // others are interrupted, which cancels their forms.
            create: (request) => suspend(() => {
              const holders = Array.from(slot.holders);
              if (holders.length === 0) return succeed$1({ action: "cancel" });
              return raceAll(holders.map((holder) => holder.elicitation(request)));
            }),
            complete: () => void_
          },
          environment: host,
          fetch,
          scope: scope$1,
          lock: (effect) => slot.lock.withPermit(effect),
          callbacks: run,
          fork: run,
          events: {
            connecting: void_,
            connected: void_,
            // A server that answered but refused the pooled handshake, such as one that wants roots, may
            // still accept the Location's own connection; anything unreachable would only fail again.
            failed: (failure, answered) => gen(function* () {
              detach(key2, slot);
              if (answered) {
                unpoolable.set(key2, "refused");
                yield* logWarning("mcp pool ignored: server refused the shared connection", {
                  server: spec.name,
                  error: failure.error
                });
              }
              yield* succeed(slot.outcome, answered ? "private" : failure);
            }),
            legacy: (version) => gen(function* () {
              detach(key2, slot);
              unpoolable.set(key2, "legacy");
              yield* logWarning("mcp pool ignored: server speaks an older protocol", {
                server: spec.name,
                version
              });
              yield* succeed(slot.outcome, "private");
            }),
            settled: void_,
            closed: (failure) => gen(function* () {
              detach(key2, slot);
              const holders = Array.from(slot.holders);
              slot.holders.clear();
              const snapshot = {
                tools: slot.connection.tools,
                instructions: slot.connection.client?.instructions,
                skills: slot.connection.skills
              };
              yield* slot.connection.stop;
              for (const holder of holders) holder.closed(failure, snapshot);
            }),
            changed: (kind) => sync(() => {
              if (slot.connected) for (const holder of slot.holders) holder.changed(kind);
            })
          }
        })
      };
      slots.set(key2, slot);
      return slot;
    };
    const connect = (key2, slot) => gen(function* () {
      yield* slot.connection.start;
      if (!slot.connection.client) return;
      slot.connected = true;
      yield* succeed(slot.outcome, "connected");
    }).pipe(
      slot.lock.withPermit,
      // Holders wait on the outcome, so an attempt that dies still settles it.
      onError(
        (cause) => suspend(() => {
          detach(key2, slot);
          return succeed(slot.outcome, { status: "failed", error: String(squash(cause)) });
        })
      )
    );
    const detach = (key2, slot) => {
      if (slots.get(key2) === slot) slots.delete(key2);
    };
    const release = (key2, slot, holder) => suspend(() => {
      slot.holders.delete(holder);
      if (slot.holders.size > 0) return void_;
      detach(key2, slot);
      return gen(function* () {
        if (slot.start) yield* interrupt(slot.start);
        yield* slot.connection.stop.pipe(slot.lock.withPermit);
      });
    });
    const acquire = fnUntraced(function* (key2, spec, holder) {
      if (unpoolable.has(key2)) return "private";
      const slot = yield* acquireRelease(
        sync(() => {
          const slot2 = slots.get(key2) ?? open(key2, spec);
          slot2.holders.add(holder);
          return slot2;
        }),
        (slot2) => release(key2, slot2, holder)
      );
      slot.start ??= run(connect(key2, slot));
      const outcome = yield* _await(slot.outcome);
      return outcome === "connected" ? slot.connection : outcome;
    });
    const connection = (input) => {
      let mode = { _tag: "Idle" };
      const live = () => mode._tag === "Shared" || mode._tag === "Private" ? mode.connection : void 0;
      const elicit = (request) => input.elicitation.create({ ...request, server: input.spec.name });
      const current = (holder, effect) => input.callbacks(
        suspend(
          () => (mode._tag === "Joining" || mode._tag === "Shared") && mode.holder === holder ? effect() : void_
        ).pipe(input.lock, ignore)
      );
      const clear = suspend(() => {
        if (mode._tag !== "Joining" && mode._tag !== "Shared") return void_;
        const claim = mode.claim;
        mode = { _tag: "Idle" };
        return close(claim, void_$1);
      });
      const bind = (client, released) => ({
        ...client,
        callTool: (request) => client.callTool({ elicitation: elicit, ...request }),
        prompt: (request) => client.prompt({ elicitation: elicit, ...request }),
        readResource: (request) => client.readResource({ elicitation: elicit, ...request }),
        events: client.events ? {
          ...client.events,
          stream: (request) => client.events.stream(request).pipe(interruptWhen(released.await))
        } : void 0
      });
      const unwrap = (client) => mode._tag === "Shared" && client === mode.client && mode.raw ? mode.raw : client;
      const join = (selected) => gen(function* () {
        yield* input.events.connecting;
        const claim = yield* fork(input.scope);
        const released = makeUnsafe$3();
        yield* addFinalizer(claim, released.open);
        const holder = {
          authProvider: selected.authProvider,
          elicitation: elicit,
          closed: (failure, snapshot) => current(holder, () => input.events.closed(failure, snapshot)),
          changed: (kind) => current(holder, () => input.events.changed(kind))
        };
        mode = { _tag: "Joining", claim, holder };
        const outcome = yield* acquire(selected.key, input.spec, holder).pipe(
          provide(claim),
          onInterrupt(() => clear)
        );
        if (outcome === "private") {
          yield* clear;
          return false;
        }
        if ("status" in outcome) {
          yield* clear;
          yield* input.events.failed(outcome, false);
          return true;
        }
        const raw = outcome.client;
        mode = {
          _tag: "Shared",
          claim,
          released,
          holder,
          connection: outcome,
          raw,
          client: raw ? bind(raw, released) : void 0
        };
        yield* input.events.connected;
        return true;
      }).pipe(onExit((exit) => isSuccess(exit) && !exit.value ? void_ : input.events.settled));
      return {
        get client() {
          if (mode._tag === "Shared") return mode.connection.client === mode.raw ? mode.client : void 0;
          return live()?.client;
        },
        get tools() {
          return live()?.tools;
        },
        get prompts() {
          return live()?.prompts;
        },
        get skills() {
          return live()?.skills;
        },
        start: gen(function* () {
          if (input.spec.target.type === "local" && input.spec.target.config.cwd === void 0 && !unfixed.has(input.spec.name)) {
            unfixed.add(input.spec.name);
            yield* logWarning(
              "mcp pool ignored: local server has no fixed cwd, so each directory runs its own",
              {
                server: input.spec.name
              }
            );
          }
          const selected = yield* input.select;
          if (!unpoolable.has(selected.key) && (yield* join(selected))) return;
          const target = unpoolable.get(selected.key) === "legacy" ? withProtocol(input.spec.target, "legacy") : input.spec.target;
          const own = make({
            ...input,
            spec: { ...input.spec, target },
            authProvider: selected.authProvider,
            endpointLoads
          });
          mode = { _tag: "Private", connection: own };
          yield* own.start;
        }),
        stop: gen(function* () {
          if (mode._tag === "Idle") return;
          if (mode._tag === "Private") {
            const own = mode.connection;
            mode = { _tag: "Idle" };
            return yield* own.stop;
          }
          yield* clear;
          for (const kind of KINDS) yield* input.events.changed(kind);
        }),
        recovering: (client, request) => {
          if (mode._tag === "Shared") {
            const released = mode.released;
            return mode.connection.recovering(unwrap(client), (client2) => request(bind(client2, released)));
          }
          if (mode._tag === "Private") return mode.connection.recovering(client, request);
          return request(client);
        },
        catalog: (client) => live()?.catalog(unwrap(client)) ?? readCatalog(client)
      };
    };
    return Service.of({ connection, endpointLoads, maintenance });
  })
);
const node = makeGlobalNode({
  service: Service,
  layer,
  deps: [node$1, node$2, httpFetch, node$3]
});

export { Service, catalogKey, key, layer, node };
