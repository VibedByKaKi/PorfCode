import * as Provider from "./provider.mjs";
import { ID as ID$1, Info as Info$2, Event, Tls, Settings as Settings$1, Encoding } from '../../schema/src/provider.mjs';
import { Info as Info$1, Settings } from '../../schema/src/model.mjs';
import { makeLocationNode } from '../../util/src/effect/app-node.mjs';
import '../../ai/src/decision.mjs';
import '../../ai/src/embedding.mjs';
import '../../ai/src/image.mjs';
import '../../ai/src/route/media.mjs';
import '../../ai/src/schema/ids.mjs';
import { HttpTimeout } from '../../ai/src/schema/options.mjs';
import '../../ai/src/schema/messages.mjs';
import '../../ai/src/schema/events.mjs';
import '../../ai/src/schema/errors.mjs';
import '../../ai/src/route/client.mjs';
import '../../ai/src/utils/json.mjs';
import '../../ai/src/protocols/shared.mjs';
import '../../ai/src/speech.mjs';
import '../../ai/src/transcription.mjs';
import '../../ai/src/video.mjs';
import '../../ai/src/ai.mjs';
import '../../ai/src/route/executor.mjs';
import '../../ai/src/media.mjs';
import '../../ai/src/generation.mjs';
import '../../ai/src/provider-error.mjs';
import '../../util/src/npm.mjs';
import { resolveModule, importModule } from '../../util/src/runtime/import.node.mjs';
import { node as node$1, Service as Service$1 } from './bus.mjs';
import { node as node$2, Service as Service$2, ID as ID$2 } from './integration.mjs';
import { create, shutdown } from './state.mjs';
import { key } from './integration/connection.mjs';
import { Event as Event$2 } from '../../schema/src/credential.mjs';
import { node as node$3, Service as Service$3 } from './location.mjs';
import { freeze } from '../../../node_modules/.bun/immer@11.1.4/node_modules/immer/dist/immer.mjs';
import { rewrite, packageName } from './aisdk-native.mjs';
export { AISDK_PREFIX, aisdk, isAISDK, mergeHeaders, mergeOverlay } from './aisdk-native.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, addFinalizer, fn, forkScoped, map, sync, mapError, try as try_, tryPromise } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Event as Event$1 } from '../../schema/src/integration.mjs';
import { runForEach } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { Service as Service$4 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { omit, keys } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Struct.mjs';
import { getOrUndefined } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { decodeUnknownOption, TaggedError, String, Defect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const ID = ID$1;
class LoadError extends TaggedError()("Provider.LoadError", {
  package: String,
  cause: Defect()
}) {
}
const packages = /* @__PURE__ */ new Map();
const builtins = /* @__PURE__ */ new Map([
  ["@opencode/ai/providers/alibaba", () => import('../../ai/src/providers/alibaba.mjs')],
  ["@opencode/ai/providers/alibaba/chat", () => import('../../ai/src/providers/alibaba/chat.mjs')],
  ["@opencode/ai/providers/alibaba/messages", () => import('../../ai/src/providers/alibaba/messages.mjs')],
  ["@opencode/ai/providers/alibaba/responses", () => import('../../ai/src/providers/alibaba/responses.mjs')],
  ["@opencode/ai/providers/alibaba/images", () => import('../../ai/src/providers/alibaba/images.mjs')],
  ["@opencode/ai/providers/alibaba/embeddings", () => import('../../ai/src/providers/alibaba/embeddings.mjs')],
  ["@opencode/ai/providers/amazon-bedrock", () => import('../../ai/src/providers/amazon-bedrock.mjs')],
  ["@opencode/ai/providers/amazon-bedrock/mantle", () => import('../../ai/src/providers/amazon-bedrock/mantle.mjs')],
  [
    "@opencode/ai/providers/amazon-bedrock/mantle/chat",
    () => import('../../ai/src/providers/amazon-bedrock/mantle/chat.mjs')
  ],
  [
    "@opencode/ai/providers/amazon-bedrock/mantle/messages",
    () => import('../../ai/src/providers/amazon-bedrock/mantle/messages.mjs')
  ],
  [
    "@opencode/ai/providers/amazon-bedrock/mantle/responses",
    () => import('../../ai/src/providers/amazon-bedrock/mantle/responses.mjs')
  ],
  ["@opencode/ai/providers/anthropic", () => import('../../ai/src/providers/anthropic.mjs')],
  ["@opencode/ai/providers/anthropic-compatible", () => import('../../ai/src/providers/anthropic-compatible.mjs')],
  ["@opencode/ai/providers/azure", () => import('../../ai/src/providers/azure.mjs')],
  ["@opencode/ai/providers/azure/chat", () => import('../../ai/src/providers/azure/chat.mjs')],
  ["@opencode/ai/providers/azure/responses", () => import('../../ai/src/providers/azure/responses.mjs')],
  ["@opencode/ai/providers/azure/images", () => import('../../ai/src/providers/azure/images.mjs')],
  ["@opencode/ai/providers/azure/embeddings", () => import('../../ai/src/providers/azure/embeddings.mjs')],
  ["@opencode/ai/providers/azure/messages", () => import('../../ai/src/providers/azure/messages.mjs')],
  ["@opencode/ai/providers/baseten", () => import('../../ai/src/providers/baseten.mjs')],
  ["@opencode/ai/providers/baseten/decisions", () => import('../../ai/src/providers/baseten/decisions.mjs')],
  ["@opencode/ai/providers/byteplus/videos", () => import('../../ai/src/providers/byteplus/videos.mjs')],
  ["@opencode/ai/providers/cerebras", () => import('../../ai/src/providers/cerebras.mjs')],
  ["@opencode/ai/providers/cloudflare-ai-gateway", () => import('../../ai/src/providers/cloudflare-ai-gateway.mjs')],
  [
    "@opencode/ai/providers/cloudflare-ai-gateway/decisions",
    () => import('../../ai/src/providers/cloudflare-ai-gateway/decisions.mjs')
  ],
  ["@opencode/ai/providers/cloudflare-workers-ai", () => import('../../ai/src/providers/cloudflare-workers-ai.mjs')],
  [
    "@opencode/ai/providers/cloudflare-workers-ai/decisions",
    () => import('../../ai/src/providers/cloudflare-workers-ai/decisions.mjs')
  ],
  [
    "@opencode/ai/providers/cloudflare-workers-ai/images",
    () => import('../../ai/src/providers/cloudflare-workers-ai/images.mjs')
  ],
  ["@opencode/ai/providers/cohere", () => import('../../ai/src/providers/cohere.mjs')],
  ["@opencode/ai/providers/cohere/chat", () => import('../../ai/src/providers/cohere/chat.mjs')],
  ["@opencode/ai/providers/cohere/embeddings", () => import('../../ai/src/providers/cohere/embeddings.mjs')],
  ["@opencode/ai/providers/deepinfra", () => import('../../ai/src/providers/deepinfra.mjs')],
  ["@opencode/ai/providers/deepinfra/embeddings", () => import('../../ai/src/providers/deepinfra/embeddings.mjs')],
  ["@opencode/ai/providers/deepseek", () => import('../../ai/src/providers/deepseek.mjs')],
  ["@opencode/ai/providers/digitalocean", () => import('../../ai/src/providers/digitalocean.mjs')],
  ["@opencode/ai/providers/digitalocean/decisions", () => import('../../ai/src/providers/digitalocean/decisions.mjs')],
  ["@opencode/ai/providers/digitalocean/embeddings", () => import('../../ai/src/providers/digitalocean/embeddings.mjs')],
  ["@opencode/ai/providers/digitalocean/images", () => import('../../ai/src/providers/digitalocean/images.mjs')],
  ["@opencode/ai/providers/digitalocean/responses", () => import('../../ai/src/providers/digitalocean/responses.mjs')],
  ["@opencode/ai/providers/fireworks", () => import('../../ai/src/providers/fireworks.mjs')],
  ["@opencode/ai/providers/fireworks/embeddings", () => import('../../ai/src/providers/fireworks/embeddings.mjs')],
  ["@opencode/ai/providers/google", () => import('../../ai/src/providers/google.mjs')],
  ["@opencode/ai/providers/google/decisions", () => import('../../ai/src/providers/google/decisions.mjs')],
  ["@opencode/ai/providers/google/interactions", () => import('../../ai/src/providers/google/interactions.mjs')],
  ["@opencode/ai/providers/google/embeddings", () => import('../../ai/src/providers/google/embeddings.mjs')],
  ["@opencode/ai/providers/google/images", () => import('../../ai/src/providers/google/images.mjs')],
  ["@opencode/ai/providers/google/videos", () => import('../../ai/src/providers/google/videos.mjs')],
  ["@opencode/ai/providers/google-vertex", () => import('../../ai/src/providers/google-vertex.mjs')],
  ["@opencode/ai/providers/google-vertex/chat", () => import('../../ai/src/providers/google-vertex/chat.mjs')],
  ["@opencode/ai/providers/google-vertex/gemini", () => import('../../ai/src/providers/google-vertex/gemini.mjs')],
  [
    "@opencode/ai/providers/google-vertex/interactions",
    () => import('../../ai/src/providers/google-vertex/interactions.mjs')
  ],
  ["@opencode/ai/providers/google-vertex/messages", () => import('../../ai/src/providers/google-vertex/messages.mjs')],
  ["@opencode/ai/providers/google-vertex/mistral", () => import('../../ai/src/providers/google-vertex/mistral.mjs')],
  ["@opencode/ai/providers/google-vertex/responses", () => import('../../ai/src/providers/google-vertex/responses.mjs')],
  ["@opencode/ai/providers/google-vertex/embeddings", () => import('../../ai/src/providers/google-vertex/embeddings.mjs')],
  ["@opencode/ai/providers/google-vertex/images", () => import('../../ai/src/providers/google-vertex/images.mjs')],
  ["@opencode/ai/providers/google-vertex-messages", () => import('../../ai/src/providers/google-vertex-messages.mjs')],
  ["@opencode/ai/providers/groq", () => import('../../ai/src/providers/groq.mjs')],
  ["@opencode/ai/providers/meta", () => import('../../ai/src/providers/meta.mjs')],
  ["@opencode/ai/providers/meta/chat", () => import('../../ai/src/providers/meta/chat.mjs')],
  ["@opencode/ai/providers/meta/images", () => import('../../ai/src/providers/meta/images.mjs')],
  ["@opencode/ai/providers/meta/messages", () => import('../../ai/src/providers/meta/messages.mjs')],
  ["@opencode/ai/providers/meta/responses", () => import('../../ai/src/providers/meta/responses.mjs')],
  ["@opencode/ai/providers/minimax", () => import('../../ai/src/providers/minimax.mjs')],
  ["@opencode/ai/providers/minimax/chat", () => import('../../ai/src/providers/minimax/chat.mjs')],
  ["@opencode/ai/providers/minimax/images", () => import('../../ai/src/providers/minimax/images.mjs')],
  ["@opencode/ai/providers/minimax/messages", () => import('../../ai/src/providers/minimax/messages.mjs')],
  ["@opencode/ai/providers/minimax/responses", () => import('../../ai/src/providers/minimax/responses.mjs')],
  ["@opencode/ai/providers/minimax/videos", () => import('../../ai/src/providers/minimax/videos.mjs')],
  ["@opencode/ai/providers/mistral", () => import('../../ai/src/providers/mistral.mjs')],
  ["@opencode/ai/providers/moonshot", () => import('../../ai/src/providers/moonshot.mjs')],
  ["@opencode/ai/providers/moonshot/chat", () => import('../../ai/src/providers/moonshot/chat.mjs')],
  ["@opencode/ai/providers/moonshot/messages", () => import('../../ai/src/providers/moonshot/messages.mjs')],
  ["@opencode/ai/providers/moonshot/responses", () => import('../../ai/src/providers/moonshot/responses.mjs')],
  ["@opencode/ai/providers/openai", () => import('../../ai/src/providers/openai.mjs')],
  ["@opencode/ai/providers/openai/chat", () => import('../../ai/src/providers/openai/chat.mjs')],
  ["@opencode/ai/providers/openai/responses", () => import('../../ai/src/providers/openai/responses.mjs')],
  ["@opencode/ai/providers/openai/images", () => import('../../ai/src/providers/openai/images.mjs')],
  ["@opencode/ai/providers/openai/embeddings", () => import('../../ai/src/providers/openai/embeddings.mjs')],
  ["@opencode/ai/providers/openai-compatible", () => import('../../ai/src/providers/openai-compatible.mjs')],
  [
    "@opencode/ai/providers/openai-compatible/responses",
    () => import('../../ai/src/providers/openai-compatible/responses.mjs')
  ],
  ["@opencode/ai/providers/openai-compatible/images", () => import('../../ai/src/providers/openai-compatible/images.mjs')],
  [
    "@opencode/ai/providers/openai-compatible/decisions",
    () => import('../../ai/src/providers/openai-compatible/decisions.mjs')
  ],
  [
    "@opencode/ai/providers/openai-compatible/embeddings",
    () => import('../../ai/src/providers/openai-compatible/embeddings.mjs')
  ],
  [
    "@opencode/ai/providers/openai-compatible-responses",
    () => import('../../ai/src/providers/openai-compatible-responses.mjs')
  ],
  ["@opencode/ai/providers/opencode/decisions", () => import('../../ai/src/providers/opencode/decisions.mjs')],
  ["@opencode/ai/providers/openrouter", () => import('../../ai/src/providers/openrouter.mjs')],
  ["@opencode/ai/providers/openrouter/decisions", () => import('../../ai/src/providers/openrouter/decisions.mjs')],
  ["@opencode/ai/providers/openrouter/embeddings", () => import('../../ai/src/providers/openrouter/embeddings.mjs')],
  ["@opencode/ai/providers/openrouter/images", () => import('../../ai/src/providers/openrouter/images.mjs')],
  ["@opencode/ai/providers/openrouter/videos", () => import('../../ai/src/providers/openrouter/videos.mjs')],
  ["@opencode/ai/providers/openrouter/responses", () => import('../../ai/src/providers/openrouter/responses.mjs')],
  ["@opencode/ai/providers/togetherai", () => import('../../ai/src/providers/togetherai.mjs')],
  ["@opencode/ai/providers/typesafe-ai/decisions", () => import('../../ai/src/providers/typesafe-ai/decisions.mjs')],
  ["@opencode/ai/providers/venice", () => import('../../ai/src/providers/venice.mjs')],
  ["@opencode/ai/providers/venice/responses", () => import('../../ai/src/providers/venice/responses.mjs')],
  ["@opencode/ai/providers/volcengine/videos", () => import('../../ai/src/providers/volcengine/videos.mjs')],
  ["@opencode/ai/providers/vercel-ai-gateway", () => import('../../ai/src/providers/vercel-ai-gateway.mjs')],
  ["@opencode/ai/providers/vercel-ai-gateway/chat", () => import('../../ai/src/providers/vercel-ai-gateway/chat.mjs')],
  [
    "@opencode/ai/providers/vercel-ai-gateway/messages",
    () => import('../../ai/src/providers/vercel-ai-gateway/messages.mjs')
  ],
  [
    "@opencode/ai/providers/vercel-ai-gateway/responses",
    () => import('../../ai/src/providers/vercel-ai-gateway/responses.mjs')
  ],
  [
    "@opencode/ai/providers/vercel-ai-gateway/decisions",
    () => import('../../ai/src/providers/vercel-ai-gateway/decisions.mjs')
  ],
  ["@opencode/ai/providers/vercel-ai-gateway/images", () => import('../../ai/src/providers/vercel-ai-gateway/images.mjs')],
  [
    "@opencode/ai/providers/vercel-ai-gateway/embeddings",
    () => import('../../ai/src/providers/vercel-ai-gateway/embeddings.mjs')
  ],
  ["@opencode/ai/providers/xai", () => import('../../ai/src/providers/xai.mjs')],
  ["@opencode/ai/providers/xai/images", () => import('../../ai/src/providers/xai/images.mjs')],
  ["@opencode/ai/providers/xai/videos", () => import('../../ai/src/providers/xai/videos.mjs')],
  ["@opencode/ai/providers/zai", () => import('../../ai/src/providers/zai.mjs')],
  ["@opencode/ai/providers/zai/chat", () => import('../../ai/src/providers/zai/chat.mjs')],
  ["@opencode/ai/providers/zai/images", () => import('../../ai/src/providers/zai/images.mjs')],
  ["@opencode/ai/providers/zai-coding-plan", () => import('../../ai/src/providers/zai-coding-plan.mjs')],
  ["@opencode/ai/providers/zai-coding-plan/chat", () => import('../../ai/src/providers/zai-coding-plan/chat.mjs')],
  ["@opencode/ai/providers/zai-coding-plan/messages", () => import('../../ai/src/providers/zai-coding-plan/messages.mjs')],
  [
    "@opencode/ai/providers/zai-coding-plan/responses",
    () => import('../../ai/src/providers/zai-coding-plan/responses.mjs')
  ]
]);
const builtinPackages = new Set(builtins.keys());
const loadPackage = fn("Provider.loadPackage")(function* (input, npm) {
  const specifier = packageName(input);
  const builtin = builtins.get(specifier);
  if (builtin) return yield* importPackage(specifier, specifier, builtin);
  const resolved = yield* sync(() => {
    if (specifier.startsWith("file://") || specifier.startsWith("@opencode/ai/")) return specifier;
    try {
      return import.meta.resolve(specifier);
    } catch {
      return void 0;
    }
  });
  if (resolved) return yield* importPackage(specifier, resolved);
  if (!npm) {
    return yield* new LoadError({
      package: specifier,
      cause: new Error(`Provider package ${specifier} is not installed`)
    });
  }
  const parts = specifier.split("/");
  const root = specifier.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0] ?? specifier;
  const installed = yield* npm.add(root).pipe(mapError((cause) => new LoadError({ package: specifier, cause })));
  const entrypoint = yield* try_({
    try: () => resolveModule(specifier, installed.directory),
    catch: (cause) => new LoadError({ package: specifier, cause })
  });
  return yield* importPackage(specifier, entrypoint);
});
const settingsKeys = keys(Settings$1.schema.fields);
const providerOnlyKeys = settingsKeys.filter((key) => !(key in Settings.schema.fields));
function nativeSettings(settings) {
  return omit(settings, settingsKeys);
}
function modelSettings(settings) {
  return settings && omit(settings, providerOnlyKeys);
}
const decodeTimeout = decodeUnknownOption(HttpTimeout);
const DEFAULT_TIMEOUT_MS = 3e5;
const LONG_HEADER_TIMEOUT_MS = 6e5;
const longHeaderFamilies = ["gemini", "deepseek"];
const DEFAULT_CHUNK_TIMEOUT_MS = 9e5;
function timeout(value) {
  return getOrUndefined(decodeTimeout(value));
}
function timeouts(settings, family) {
  return {
    timeout: timeout(settings.timeout),
    headerTimeout: timeout(settings.headerTimeout) ?? (longHeaderFamilies.some((prefix) => family?.startsWith(prefix)) ? LONG_HEADER_TIMEOUT_MS : DEFAULT_TIMEOUT_MS),
    chunkTimeout: timeout(settings.chunkTimeout) ?? DEFAULT_CHUNK_TIMEOUT_MS
  };
}
const decodeEncoding = decodeUnknownOption(Encoding);
function encoding(settings) {
  return getOrUndefined(decodeEncoding(settings.encoding));
}
const decodeTls = decodeUnknownOption(Tls);
function tls(settings) {
  const value = getOrUndefined(decodeTls(settings.tls));
  return value?.cert && value.key ? value : void 0;
}
const Info = Info$2;
class Service extends Service$4()("@opencode/Provider") {
}
const definitions = /* @__PURE__ */ new WeakMap();
function index(providerID, models) {
  const indexes = definitions.get(models) ?? /* @__PURE__ */ new Map();
  const cached = indexes.get(providerID);
  if (cached) return cached;
  const result = freeze(
    new Map(models.map((model) => [model.id, model.providerID === providerID ? model : { ...model, providerID }])),
    true
  );
  indexes.set(providerID, result);
  definitions.set(models, indexes);
  return result;
}
const layer = effect(
  Service,
  gen(function* () {
    const bus = yield* Service$1;
    const integrations = yield* Service$2;
    const location$1 = yield* Service$3;
    const state = create({
      name: "provider",
      initial: () => /* @__PURE__ */ new Map(),
      editor: (records) => {
        const maps = /* @__PURE__ */ new WeakSet();
        const models = /* @__PURE__ */ new WeakSet();
        const entry = (id) => {
          const current = records.get(id);
          if (current) return current;
          const added = { provider: Info.empty(id), models: /* @__PURE__ */ new Map() };
          records.set(id, added);
          maps.add(added.models);
          return added;
        };
        const writable = (id) => {
          const record = entry(id);
          if (maps.has(record.models)) return record.models;
          const owned = new Map(record.models);
          record.models = owned;
          maps.add(owned);
          return owned;
        };
        return {
          list: () => Array.from(records.values()),
          get: (id) => records.get(id),
          add: (definition) => {
            records.set(definition.info.id, {
              provider: structuredClone(definition.info),
              models: index(definition.info.id, definition.models),
              sourceConnection: definition.sourceConnection
            });
          },
          update: (id, update) => {
            const record = entry(id);
            update(record.provider);
            record.provider.id = id;
            rewrite(record.provider, {
              builtins: builtinPackages,
              specifier: record.provider.package,
              providerID: id,
              canonical: record.provider.canonical
            });
          },
          remove: (id) => {
            records.delete(id);
          },
          models: {
            set: (id, values) => {
              entry(id).models = index(id, values);
            },
            update: (providerID, modelID, update) => {
              const record = entry(providerID);
              const target = writable(providerID);
              const current = target.get(modelID);
              const model = (
                // An earlier add/set can publish and freeze an owned model within this fold.
                current && models.has(current) && !Object.isFrozen(current) ? current : current ? structuredClone(current) : Info$1.default(providerID, modelID)
              );
              update(model);
              model.id = modelID;
              model.providerID = providerID;
              rewrite(model, {
                builtins: builtinPackages,
                specifier: model.package ?? record.provider.package,
                providerID,
                canonical: model.canonical ?? record.provider.canonical,
                modelID: model.modelID ?? modelID
              });
              models.add(model);
              target.set(modelID, model);
            },
            remove: (providerID, modelID) => {
              if (!records.has(providerID)) return;
              writable(providerID).delete(modelID);
            }
          }
        };
      },
      notify: () => notify
    });
    yield* addFinalizer(() => shutdown(state.reload()));
    let cached;
    const snapshot = fn("Provider.snapshot")(function* () {
      while (true) {
        const revision = integrations.revision();
        const records = state.get();
        const connections = yield* integrations.list();
        if (revision !== integrations.revision() || records !== state.get()) continue;
        const byID = new Map(connections.map((integration) => [integration.id, integration]));
        const available = Array.from(records.values()).filter((record) => {
          if (record.provider.activation === "disabled") return false;
          const integration = byID.get(record.provider.integrationID ?? ID$2.make(record.provider.id));
          if (record.sourceConnection && key(record.sourceConnection) !== key(integration?.connections[0]))
            return false;
          if (record.provider.activation === "enabled") return true;
          if (integration?.connections.length) return true;
          return record.provider.integrationID === void 0 && !integration;
        });
        if (cached?.records === records && cached.value.available.length === available.length && cached.value.available.every((record, index2) => record === available[index2]))
          return cached.value;
        const value = freeze({ records, available, providers: available.map((record) => record.provider) }, true);
        cached = { records, value };
        return value;
      }
    });
    let published;
    const notify = gen(function* () {
      const value = yield* snapshot();
      if (value === published) return;
      published = value;
      yield* bus.publish(
        Event.Updated,
        {},
        {
          location: { directory: location$1.directory, workspaceID: location$1.workspaceID }
        }
      );
    });
    yield* bus.subscribe([Event$1.Updated, Event$2.Switched]).pipe(
      runForEach(() => notify),
      forkScoped({ startImmediately: true })
    );
    return Service.of({
      transform: state.transform,
      reload: state.reload,
      get: fn("Provider.get")((id) => sync(() => freeze(state.get().get(id)?.provider, true))),
      all: fn("Provider.all")(
        () => sync(() => Array.from(state.get().values(), (record) => freeze(record.provider, true)))
      ),
      available: fn("Provider.available")(() => snapshot().pipe(map((value) => value.providers))),
      snapshot
    });
  })
);
const node = makeLocationNode({ service: Service, layer, deps: [node$1, node$2, node$3] });
const importPackage = fn("Provider.importPackage")(function* (specifier, entrypoint, load = () => importModule(entrypoint)) {
  const module = yield* tryPromise({
    try: () => {
      const existing = packages.get(entrypoint);
      if (existing) return existing;
      const loaded = load();
      packages.set(entrypoint, loaded);
      return loaded;
    },
    catch: (cause) => new LoadError({ package: specifier, cause })
  });
  if (typeof module !== "object" || module === null || typeof module.model !== "function") {
    return yield* new LoadError({
      package: specifier,
      cause: new Error(`Provider package ${specifier} does not export model(modelID, settings)`)
    });
  }
  return module;
});

export { DEFAULT_CHUNK_TIMEOUT_MS, DEFAULT_TIMEOUT_MS, Event, ID, Info, LONG_HEADER_TIMEOUT_MS, LoadError, Service, builtinPackages, encoding, loadPackage, modelSettings, nativeSettings, node, packageName, timeout, timeouts, tls };
