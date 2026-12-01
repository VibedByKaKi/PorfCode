import { define } from '../../../../plugin/src/effect/plugin.mjs';
import photonWasm from '../../image/photon-wasm.node.mjs';
import { Service } from '../../config.mjs';
import '../../../../util/src/process.mjs';
import '../../environment/files.mjs';
import { Service as Service$1 } from '../../environment/environment.mjs';
import { ID, Family } from '../../model.mjs';
import { foldSettings } from './configured.mjs';
import { activeCredential } from './credential-settings.mjs';
import { onSwitch } from './refresh.mjs';
import { fn, serviceOption, gen, forkScoped, suspend, catch as catch_, void as void_, logWarning, repeat, sleep, andThen, forever, flatMap, timeout } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { filterStatusOk, HttpClient } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClient.mjs';
import { isSome } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { makeUnsafe } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Semaphore.mjs';
import { toMillis } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';
import { make, run as run$1, clear } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/FiberHandle.mjs';
import { make as make$1, run } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/FiberSet.mjs';
import { runForEach } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { spaced } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schedule.mjs';
import { post, schemaBodyJson, get, acceptJson, bearerToken } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientRequest.mjs';
import { schemaBodyJson as schemaBodyJson$1 } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpIncomingMessage.mjs';

const requestTimeout = "15 seconds";
function createLocalProviderPlugin(input) {
  const discovery = /* @__PURE__ */ new Map();
  const discoveryLocks = /* @__PURE__ */ new Map();
  const suffix = input.stripPathSuffix ?? /\/v1$/;
  return function make$2(origin, interval = "30 seconds") {
    return define({
      id: input.id,
      effect: fn(function* (ctx) {
        const http = filterStatusOk(yield* HttpClient);
        const config = yield* Service;
        const environment = yield* serviceOption(Service$1);
        const remote = isSome(environment) && !environment.value.local;
        const defaultOrigin = origin ?? (photonWasm === "" || remote ? void 0 : input.origin);
        const source = { current: configured(yield* config.entries(), input.providerID, defaultOrigin, suffix) };
        const loaded = { models: [], connected: false, hash: "[]", failing: false };
        yield* ctx.integration.transform((integrations) => {
          if (loaded.models.length === 0 || loaded.connected) return;
          integrations.remove(input.providerID);
        });
        yield* ctx.provider.transform((providers) => {
          if (loaded.models.length === 0) return;
          for (const model of providers.get(input.providerID)?.models.values() ?? []) {
            providers.models.remove(input.providerID, model.id);
          }
          providers.update(input.providerID, (provider) => {
            provider.name = input.name;
            provider.activation = "enabled";
            provider.package = "@opencode/ai/providers/openai-compatible";
            provider.settings = {
              baseURL: source.current.baseURL,
              provider: input.providerID,
              apiKey: source.current.apiKey ?? ""
            };
            if (!loaded.connected) provider.integrationID = void 0;
          });
          for (const item of loaded.models) {
            const spec = input.model(item);
            providers.models.update(input.providerID, spec.id, (model) => {
              model.modelID = ID.make(spec.id);
              model.name = spec.name || spec.id;
              model.family = spec.family ? Family.make(spec.family) : void 0;
              model.capabilities = {
                tools: spec.tools ?? false,
                input: ["text", ...spec.vision ? ["image"] : []],
                output: ["text"]
              };
              if (typeof spec.context === "number" && spec.context > 0) model.limit.context = spec.context;
              if (spec.type !== "decision") return;
              model.type = "decision";
              model.package = "@opencode/ai/providers/openai-compatible/decisions";
              model.capabilities.output = ["decision"];
            });
          }
        });
        const discover = fn("LocalProviderPlugin.discover")(function* () {
          const current = source.current;
          if (!current.endpoint) return void 0;
          const lock = discoveryLocks.get(current.root) ?? makeUnsafe(1);
          discoveryLocks.set(current.root, lock);
          return yield* lock.withPermit(
            gen(function* () {
              const active = yield* activeCredential(ctx, input.providerID);
              const connected = active.connection !== void 0;
              const apiKey = active.credential?.type === "key" ? active.credential.key : current.apiKey;
              const cached = discovery.get(current.root);
              if (cached && cached.apiKey === apiKey && Date.now() - cached.checked < toMillis(interval))
                return { source: current, connected, models: cached.models };
              discovery.set(current.root, {
                checked: Date.now(),
                apiKey,
                models: cached && cached.apiKey === apiKey ? cached.models : void 0
              });
              const models = yield* input.discover(createClient(http, current.root, apiKey, current.endpoint));
              discovery.set(current.root, { checked: Date.now(), apiKey, models });
              return { source: current, connected, models };
            })
          );
        });
        const refresh = fn("LocalProviderPlugin.refresh")(function* () {
          const result = yield* discover();
          loaded.failing = false;
          if (!result?.models || result.source !== source.current) return;
          const hash = JSON.stringify([result.connected, result.models]);
          if (hash === loaded.hash) return;
          loaded.models = result.models;
          loaded.connected = result.connected;
          loaded.hash = hash;
          yield* ctx.integration.reload();
          yield* ctx.provider.reload();
        });
        const attempt = suspend(() => {
          const current = source.current;
          return refresh().pipe(
            catch_((cause) => {
              if (current !== source.current || !current.explicit || loaded.failing) return void_;
              loaded.failing = true;
              return logWarning(`failed to discover ${input.name} models`, {
                baseURL: current.baseURL,
                cause
              });
            })
          );
        });
        const polling = yield* make();
        const syncPolling = (immediate) => suspend(
          () => source.current.endpoint ? run$1(
            polling,
            immediate ? attempt.pipe(repeat(spaced(interval))) : sleep(interval).pipe(andThen(attempt), forever),
            { onlyIfMissing: true }
          ) : clear(polling)
        );
        yield* syncPolling(true);
        const background = yield* make$1();
        yield* onSwitch(input.providerID, run(background, attempt));
        const reload = fn("LocalProviderPlugin.reload")(function* () {
          const next = configured(yield* config.entries(), input.providerID, defaultOrigin, suffix);
          if (next.baseURL === source.current.baseURL && next.apiKey === source.current.apiKey && next.root === source.current.root)
            return;
          source.current = next;
          loaded.models = [];
          loaded.connected = false;
          loaded.hash = "[]";
          loaded.failing = false;
          yield* ctx.integration.reload();
          yield* ctx.provider.reload();
          if (source.current.endpoint) yield* run(background, attempt);
          yield* syncPolling(false);
        });
        yield* ctx.event.subscribe({ types: ["config.updated"] }).pipe(runForEach(reload), forkScoped({ startImmediately: true }));
      })
    });
  };
}
function createClient(http, root, apiKey, endpoint) {
  const auth = (request) => apiKey ? request.pipe(acceptJson, bearerToken(apiKey)) : request.pipe(acceptJson);
  return {
    root,
    apiKey,
    get: (path) => http.execute(auth(get(endpoint(path)))).pipe(timeout(requestTimeout)),
    getJson: (path, schema) => http.execute(auth(get(endpoint(path)))).pipe(flatMap(schemaBodyJson$1(schema)), timeout(requestTimeout)),
    postJson: (path, bodySchema, body, responseSchema) => auth(post(endpoint(path))).pipe(
      schemaBodyJson(bodySchema)(body),
      flatMap(http.execute),
      flatMap(schemaBodyJson$1(responseSchema)),
      timeout(requestTimeout)
    )
  };
}
function configured(entries, providerID, origin, suffix) {
  const settings = foldSettings(entries, providerID, void 0);
  const baseURL = (typeof settings?.baseURL === "string" ? settings.baseURL : origin !== void 0 ? `${origin.replace(/\/+$/, "")}/v1` : "").replace(/\/+$/, "");
  const apiKey = typeof settings?.apiKey === "string" ? settings.apiKey : void 0;
  const explicit = typeof settings?.baseURL === "string";
  if (!URL.canParse(baseURL)) return { baseURL, apiKey, explicit };
  const url = new URL(baseURL);
  if (url.protocol !== "http:" && url.protocol !== "https:") return { baseURL, apiKey, explicit };
  const prefix = url.pathname.replace(/\/+$/, "").replace(suffix, "");
  const endpoint = (path) => {
    const next = new URL(url);
    next.pathname = `${prefix}${path}`;
    next.search = "";
    next.hash = "";
    return next.toString();
  };
  return { baseURL, apiKey, explicit, root: endpoint(""), endpoint };
}

export { createLocalProviderPlugin };
