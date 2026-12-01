import * as WellKnown from "./wellknown.mjs";
import { ID } from '../../schema/src/integration.mjs';
import { isDeepStrictEqual } from 'node:util';
import { makeGlobalNode } from '../../util/src/effect/app-node.mjs';
import { httpClient } from '../../util/src/effect/app-node-platform.mjs';
import { node as node$2, Service as Service$2, ephemeral } from './bus.mjs';
import { node as node$1, Service as Service$1 } from './kv.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fn, provideService, tap, catch as catch_, flatMap, logWarning, as, fail, map, forEach, succeed, timeout, mapError, fnUntraced } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { HttpClient, filterStatusOk } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClient.mjs';
import { make, get, set, getUnsafe, update } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Ref.mjs';
import { is, Struct, optional, NullOr, Array as ArraySchema, String, Record, Json } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { makeUnsafe } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Semaphore.mjs';
import { Service as Service$3 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { get as get$1, acceptJson, setHeaders } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientRequest.mjs';
import { schemaBodyJson } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpIncomingMessage.mjs';

const Auth = Struct({
  command: ArraySchema(String),
  env: String
}).annotate({ identifier: "WellKnown.Auth" });
const RemoteConfig = Struct({
  url: String,
  headers: optional(Record(String, String))
}).annotate({ identifier: "WellKnown.RemoteConfig" });
const Config = Record(String, Json).annotate({ identifier: "WellKnown.Config" });
const Manifest = Struct({
  auth: optional(Auth),
  config: optional(NullOr(Config)),
  remote_config: optional(RemoteConfig)
}).annotate({ identifier: "WellKnown.Manifest" });
class Service extends Service$3()("@opencode/WellKnown") {
}
const Event = {
  Updated: ephemeral({ type: "wellknown.updated", schema: {} })
};
const requestTimeout = "15 seconds";
const inspect = fn("WellKnown.inspect")(function* (origin) {
  const url = `${origin.replace(/\/+$/, "")}/.well-known/opencode`;
  const http = filterStatusOk(yield* HttpClient);
  return yield* http.execute(get$1(url).pipe(acceptJson)).pipe(
    flatMap(schemaBodyJson(Manifest)),
    timeout(requestTimeout),
    mapError((cause) => new Error(`Failed to load wellknown manifest from ${url}`, { cause }))
  );
});
fn("WellKnown.resolve")(function* (input) {
  const manifest = yield* inspect(input.origin);
  return yield* resolveEntry(
    { origin: input.origin, integrationID: ID.make(input.origin.replace(/\/+$/, "")), manifest },
    input.variables ?? {}
  );
});
const resolveEntry = fnUntraced(function* (entry, variables) {
  const configs = entry.manifest.config ? [entry.manifest.config] : [];
  if (!entry.manifest.remote_config) return configs;
  const substitute = (value) => value.replace(/\{env:([^}]+)\}/g, (_, name) => variables[name] ?? process.env[name] ?? "");
  const url = substitute(entry.manifest.remote_config.url);
  const headers = Object.fromEntries(
    Object.entries(entry.manifest.remote_config.headers ?? {}).map(([key, value]) => [key, substitute(value)])
  );
  const http = filterStatusOk(yield* HttpClient);
  const remote = yield* http.execute(get$1(url).pipe(acceptJson, setHeaders(headers))).pipe(
    flatMap(schemaBodyJson(Config)),
    timeout(requestTimeout),
    mapError((cause) => new Error(`Failed to load wellknown remote config from ${url}`, { cause }))
  );
  if (is(Config)(remote.config)) return [...configs, remote.config];
  return [...configs, remote];
});
const sourcesKey = "wellknown:sources";
const Sources = ArraySchema(String);
const manifestKey = (origin) => `wellknown:manifest:${origin}`;
const configKey = (origin) => `wellknown:config:${origin}`;
const Configs = ArraySchema(Config);
const layer = effect(
  Service,
  gen(function* () {
    const http = yield* HttpClient;
    const kv = yield* Service$1;
    const bus = yield* Service$2;
    const cache = yield* make(/* @__PURE__ */ new Map());
    const lock = makeUnsafe(1);
    const loadEntry = fn("WellKnown.loadEntry")(function* (origin) {
      const manifest = yield* inspect(origin).pipe(
        provideService(HttpClient, http),
        tap((manifest2) => kv.set(manifestKey(origin), manifest2)),
        // An unreachable source keeps its last manifest so its remote config still loads after a restart.
        catch_(
          (error) => kv.get(manifestKey(origin)).pipe(
            flatMap(
              (cached) => is(Manifest)(cached) ? logWarning("failed to load wellknown manifest", { origin, error }).pipe(as(cached)) : fail(error)
            )
          )
        )
      );
      return { origin, integrationID: ID.make(origin), manifest };
    });
    const loadSource = (origin) => loadEntry(origin).pipe(
      catch_(
        (error) => logWarning("skipping wellknown source", { origin, error }).pipe(as(void 0))
      )
    );
    const readOrigins = kv.get(sourcesKey).pipe(map((value) => is(Sources)(value) ? value : []));
    const load = fn("WellKnown.load")(function* () {
      const origins = yield* readOrigins;
      const current = yield* get(cache);
      const loaded = yield* forEach(origins, (origin) => {
        const cached = current.get(origin);
        if (cached) return succeed(cached);
        return loadSource(origin);
      });
      const entries = loaded.filter((entry) => entry !== void 0);
      yield* set(cache, new Map(entries.map((entry) => [entry.origin, entry])));
      return entries;
    });
    const refresh = fn("WellKnown.refresh")(
      function* () {
        const origins = yield* readOrigins;
        if (!origins.length) return false;
        const entries = yield* forEach(origins, loadSource);
        const next = new Map(entries.filter((entry) => entry !== void 0).map((entry) => [entry.origin, entry]));
        const changed = !isDeepStrictEqual(getUnsafe(cache), next);
        if (!changed) return false;
        yield* set(cache, next);
        yield* bus.publish(Event.Updated, {}, { global: true });
        return true;
      },
      (effect) => lock.withPermit(effect)
    );
    return Service.of({
      entries: load,
      snapshot: () => Array.from(getUnsafe(cache).values()),
      refresh,
      add: fn("WellKnown.add")(
        function* (value) {
          const origin = value.replace(/\/+$/, "");
          const entry = yield* loadEntry(origin);
          if (!entry.manifest.auth) return yield* fail(new Error(`No authentication method found at ${origin}`));
          const origins = yield* readOrigins;
          yield* kv.set(sourcesKey, Array.from(/* @__PURE__ */ new Set([...origins, origin])));
          yield* update(cache, (current) => new Map(current).set(origin, entry));
          yield* bus.publish(Event.Updated, {}, { global: true });
          return entry;
        },
        (effect, _value) => lock.withPermit(effect)
      ),
      remove: fn("WellKnown.remove")(
        function* (value) {
          const origin = value.replace(/\/+$/, "");
          const origins = yield* readOrigins;
          yield* kv.set(
            sourcesKey,
            origins.filter((item) => item !== origin)
          );
          yield* kv.remove(manifestKey(origin));
          yield* kv.remove(configKey(origin));
          yield* update(cache, (current) => {
            const next = new Map(current);
            next.delete(origin);
            return next;
          });
          yield* bus.publish(Event.Updated, {}, { global: true });
        },
        (effect, _value) => lock.withPermit(effect)
      ),
      resolve: fn("WellKnown.resolveEntry")(function* (entry, variables) {
        const configs = yield* resolveEntry(entry, variables).pipe(provideService(HttpClient, http));
        yield* kv.set(configKey(entry.origin), configs);
        return configs;
      }),
      cached: fn("WellKnown.cached")(function* (origin) {
        const value = yield* kv.get(configKey(origin));
        return is(Configs)(value) ? [...value] : [];
      }),
      clearCached: fn("WellKnown.clearCached")(function* (origin) {
        yield* kv.remove(configKey(origin));
      })
    });
  })
);
const node = makeGlobalNode({ service: Service, layer, deps: [httpClient, node$1, node$2] });

export { Auth, Config, Event, Manifest, RemoteConfig, Service, inspect, node };
