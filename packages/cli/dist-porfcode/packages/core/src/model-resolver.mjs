import * as ModelResolver from "./model-resolver.mjs";
import { makeLocationNode } from '../../util/src/effect/app-node.mjs';
import { DecisionModel, DecisionModelCompatibility, DecisionModelSchema } from '../../ai/src/decision.mjs';
import '../../ai/src/embedding.mjs';
import { ImageModel, ImageModelSchema } from '../../ai/src/image.mjs';
import '../../ai/src/route/media.mjs';
import '../../ai/src/schema/ids.mjs';
import { LanguageModel, mergeTransport } from '../../ai/src/schema/options.mjs';
import '../../ai/src/schema/messages.mjs';
import '../../ai/src/schema/events.mjs';
import { ProviderConfigurationError } from '../../ai/src/schema/errors.mjs';
import '../../ai/src/route/client.mjs';
import '../../ai/src/utils/json.mjs';
import '../../ai/src/protocols/shared.mjs';
import '../../ai/src/speech.mjs';
import '../../ai/src/transcription.mjs';
import { VideoModel, VideoModelSchema } from '../../ai/src/video.mjs';
import '../../ai/src/ai.mjs';
import { none } from '../../ai/src/route/auth.mjs';
import '../../ai/src/route/executor.mjs';
import '../../ai/src/media.mjs';
import '../../ai/src/generation.mjs';
import '../../ai/src/provider-error.mjs';
import '../../ai/src/route/transport/websocket.mjs';
import { node as node$5, Service as Service$5 } from './aisdk.mjs';
import './credential.mjs';
import { node as node$3, Service as Service$3, ID } from './integration.mjs';
import { node as node$2, Service as Service$2, Ref, supportsText, VariantID, ID as ID$1 } from './model.mjs';
import { node as node$4, Service as Service$4 } from '../../util/src/npm.mjs';
import { node as node$1, Service as Service$1, modelSettings, timeout, tls, loadPackage, timeouts, ID as ID$2, nativeSettings, encoding } from './provider.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fn, fnUntraced, fail, succeed, flatMap, try as try_, mapError, map } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { mergeOverlay, mergeHeaders, packageName, isAISDK } from './aisdk-native.mjs';
import { Service as Service$6 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { omit } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Struct.mjs';
import { is, TaggedError, String, Array as ArraySchema, Literals } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

class VariantUnavailableError extends TaggedError()(
  "SessionRunnerModel.VariantUnavailableError",
  {
    providerID: ID$2,
    modelID: ID$1,
    variant: VariantID
  }
) {
  get message() {
    return `Variant unavailable for ${this.providerID}/${this.modelID}: ${this.variant}`;
  }
}
class UnsupportedPackageError extends TaggedError()(
  "SessionRunnerModel.UnsupportedPackageError",
  {
    providerID: ID$2,
    modelID: ID$1,
    package: String
  }
) {
  get message() {
    return `Unsupported package for ${this.providerID}/${this.modelID}: ${this.package}`;
  }
}
const InitializationPhase = Literals(["load", "init", "construct"]);
class ModelConfigurationError extends TaggedError()(
  "SessionRunnerModel.ModelConfigurationError",
  {
    providerID: ID$2,
    modelID: ID$1,
    package: String,
    detail: String
  }
) {
  get message() {
    return `Cannot initialize ${this.providerID}/${this.modelID}: ${this.detail}`;
  }
}
class ModelInitializationError extends TaggedError()(
  "SessionRunnerModel.ModelInitializationError",
  {
    providerID: ID$2,
    modelID: ID$1,
    package: String,
    phase: InitializationPhase,
    detail: String
  }
) {
  get message() {
    return `Cannot initialize ${this.providerID}/${this.modelID}: ${this.detail}`;
  }
}
class UnresolvedProviderVariablesError extends TaggedError()(
  "SessionRunnerModel.UnresolvedProviderVariablesError",
  {
    providerID: ID$2,
    modelID: ID$1,
    variables: ArraySchema(String)
  }
) {
  get message() {
    return `Cannot initialize ${this.providerID}/${this.modelID}: ${this.variables.join(", ")} ${this.variables.length === 1 ? "is" : "are"} required to resolve the provider endpoint`;
  }
}
class UnsupportedCompactionError extends TaggedError()(
  "SessionRunnerModel.UnsupportedCompactionError",
  {
    providerID: ID$2,
    modelID: ID$1,
    route: String
  }
) {
  get message() {
    return `Provider compaction is not supported by ${this.providerID}/${this.modelID} (${this.route})`;
  }
}
class Service extends Service$6()("@opencode/ModelResolver") {
}
const withVariant = (model, variantID) => {
  const id = variantID === "default" ? void 0 : variantID;
  const variant = model.variants?.find((item) => item.id === id);
  if (!variant && id !== void 0)
    return fail(
      new VariantUnavailableError({
        providerID: model.providerID,
        modelID: model.id,
        variant: id
      })
    );
  return succeed(
    variant ? {
      ...model,
      // Config accepts unknown variant keys, so drop `cache` here too; a variant can't change the prompt cache.
      settings: mergeOverlay(
        model.settings,
        modelSettings(variant.settings && omit(variant.settings, ["cache"]))
      ),
      headers: mergeHeaders(model.headers, variant.headers),
      body: mergeOverlay(model.body, variant.body)
    } : model
  );
};
const fromCatalogModel = (model, credential, dependencies) => resolveCatalogModel(model, credential, dependencies).pipe(
  flatMap((resolved) => validateProviderVariables(model, resolved)),
  flatMap((resolved) => {
    if (model.settings?.compaction?.type !== "native" || resolved.route.compact?.trigger || resolved.route.compact?.endpoint)
      return succeed(resolved);
    return fail(
      new UnsupportedCompactionError({ providerID: model.providerID, modelID: model.id, route: resolved.route.id })
    );
  })
);
const resolveCatalogModel = fn("ModelResolver.resolveCatalogModel")(function* (model, credential, dependencies) {
  if (isAISDK(model.package)) {
    const resolved2 = prepareRuntimeModel(model);
    const loadAISDK = dependencies?.loadAISDK;
    if (!loadAISDK) return yield* unsupported(resolved2);
    const settings2 = yield* prepareProviderSettings(
      resolved2,
      mergeOverlay(
        resolved2.settings,
        nativeCredentialSettings(resolved2, resolved2.package ?? "", credential)
      ) ?? {}
    );
    return yield* loadAISDK({ ...resolved2, settings: settings2 }).pipe(
      mapError((error) => initialization(resolved2, "init", error.cause))
    );
  }
  const { resolved, configured, module, settings } = yield* loadCatalogPackage(model, credential, dependencies);
  return yield* try_({
    try: () => {
      const runtime = module.model(resolved.modelID ?? resolved.id, settings);
      const timeouts$1 = timeouts(configured, resolved.family);
      const base = resolved.compatibility ? capabilities(runtime.capabilities, resolved.compatibility) : runtime.capabilities;
      return LanguageModel.update(runtime, {
        provider: resolved.canonical ?? resolved.providerID,
        // The catalog's freeform formats decide whether the AI package sends a tool as raw text, and with which grammar.
        capabilities: { ...base, tools: { ...base?.tools, freeform: model.capabilities.freeform ?? [] } },
        compatibility: resolved.compatibility ? Object.assign({}, runtime.compatibility, omit(resolved.compatibility, CAPABILITY_KEYS)) : runtime.compatibility,
        // Timeouts and body encoding are transport policy, so they land on the model's options instead of package settings.
        options: {
          ...runtime.options,
          ...mergeTransport(runtime.options, {
            http: {
              timeout: { total: timeouts$1.timeout, headers: timeouts$1.headerTimeout, chunk: timeouts$1.chunkTimeout },
              encoding: defaultEncoding(resolved, configured, runtime.route.endpoint.baseURL),
              tls: tls(configured)
            }
          })
        }
      });
    },
    catch: (cause) => constructionError(resolved, cause)
  });
});
const CAPABILITY_KEYS = [
  "supportsPromptCacheKey",
  "streamUsage",
  "supportsEffortUpdates",
  "supportsSystemUpdates"
];
const capabilities = (base, compatibility) => ({
  ...base,
  ..."supportsPromptCacheKey" in compatibility && base?.cache !== false ? { cache: { ...base?.cache, affinity: compatibility.supportsPromptCacheKey } } : {},
  ..."streamUsage" in compatibility ? { streamUsage: compatibility.streamUsage } : {},
  ..."supportsEffortUpdates" in compatibility ? { reasoning: { ...base?.reasoning, updates: compatibility.supportsEffortUpdates } } : {},
  ..."supportsSystemUpdates" in compatibility ? { systemUpdates: compatibility.supportsSystemUpdates } : {}
});
const gzipProviders = /* @__PURE__ */ new Set([ID$2.opencode, "opencode-go"]);
const isOpencodeHost = (value) => {
  if (!value || !URL.canParse(value)) return false;
  const url = new URL(value);
  if (url.protocol !== "https:") return false;
  const host = url.hostname.toLowerCase();
  return host === "opencode.ai" || host.endsWith(".opencode.ai");
};
const defaultEncoding = (resolved, configured, baseURL) => {
  const explicit = encoding(configured);
  if (explicit !== void 0) return explicit;
  if (["1", "true"].includes(globalThis.process?.env?.OPENCODE_DISABLE_GZIP?.toLowerCase() ?? "")) return void 0;
  return gzipProviders.has(resolved.canonical ?? resolved.providerID) && isOpencodeHost(baseURL) ? "gzip" : void 0;
};
const loadCatalogPackage = fn("ModelResolver.loadCatalogPackage")(function* (model, credential, dependencies) {
  const resolved = prepareRuntimeModel(model);
  const configured = resolved.settings ?? {};
  const specifier = packageName(resolved.package);
  if (!specifier || isAISDK(specifier)) return yield* unsupported(resolved);
  const mapped = yield* prepareProviderSettings(resolved, nativeSettings(configured));
  const module = yield* (dependencies?.loadPackage ?? loadPackage)(specifier).pipe(
    mapError((error) => initialization(resolved, "load", error.cause))
  );
  const settings = {
    ...credential ? omit(mapped, ["accessToken", "apiKey", "authToken"]) : mapped,
    ...resolved.canonical === void 0 ? {} : { provider: resolved.canonical },
    ...nativeCredentialSettings(resolved, specifier, credential),
    headers: resolved.headers,
    body: resolved.body
  };
  return { resolved, configured, module, settings };
});
const fromCatalogMedia = fn("ModelResolver.fromCatalogMedia")(function* (model, is, credential, dependencies) {
  const { resolved, configured, module, settings } = yield* loadCatalogPackage(model, credential, dependencies);
  const timeouts$1 = timeouts(configured, resolved.family);
  const tls$1 = tls(configured);
  const runtime = yield* try_({
    try: () => module.model(resolved.modelID ?? resolved.id, settings),
    catch: (cause) => constructionError(resolved, cause)
  });
  const mediaInput = resolved.compatibility?.mediaInput;
  const adapted = runtime instanceof DecisionModel && mediaInput !== void 0 ? new DecisionModel({
    ...runtime,
    compatibility: DecisionModelCompatibility.make({ ...runtime.compatibility, mediaInput })
  }) : runtime;
  if (!is(adapted)) return yield* unsupported(resolved);
  if (!(adapted instanceof DecisionModel || adapted instanceof ImageModel || adapted instanceof VideoModel))
    return adapted;
  const copy = Object.assign(Object.create(Object.getPrototypeOf(adapted)), adapted, {
    transport: mergeTransport(adapted.transport, {
      http: {
        timeout: { total: timeouts$1.timeout, headers: timeouts$1.headerTimeout, chunk: timeouts$1.chunkTimeout },
        tls: tls$1
      }
    })
  });
  return copy;
});
const constructionError = (model, cause) => cause instanceof ProviderConfigurationError ? new ModelConfigurationError({
  providerID: model.providerID,
  modelID: model.id,
  package: model.package ?? "unknown",
  detail: cause.message
}) : initialization(model, "construct", cause);
const isImageModel = is(ImageModelSchema);
const isDecisionModel = is(DecisionModelSchema);
const isVideoModel = is(VideoModelSchema);
function prepareRuntimeModel(model) {
  if (model.settings?.apiKey !== "") return model;
  return { ...model, settings: omit(model.settings, ["apiKey"]) };
}
function validateProviderVariables(model, resolved) {
  const baseURL = resolved.route.endpoint.baseURL;
  if (typeof baseURL !== "string") return succeed(resolved);
  const failure = unresolvedProviderVariables(model, baseURL);
  return failure ? fail(failure) : succeed(resolved);
}
function prepareProviderSettings(model, settings) {
  const baseURL = settings.baseURL;
  if (typeof baseURL !== "string") return succeed(settings);
  return prepareProviderURL(model, baseURL, settings).pipe(
    map((prepared) => prepared === baseURL ? settings : { ...settings, baseURL: prepared })
  );
}
function prepareProviderURL(model, baseURL, settings) {
  if (!baseURL.includes("${")) return succeed(baseURL);
  const prepared = baseURL.replace(
    /\$\{([^}]+)\}/g,
    (placeholder, name) => (name === "AWS_REGION" && typeof settings.region === "string" ? settings.region : process.env[name]) ?? placeholder
  );
  const failure = unresolvedProviderVariables(model, prepared);
  return failure ? fail(failure) : succeed(prepared);
}
function unresolvedProviderVariables(model, baseURL) {
  const variables = new Set(Array.from(baseURL.matchAll(/\$\{([^}]+)\}/g), (match) => match[1]));
  if (variables.size === 0) return;
  return new UnresolvedProviderVariablesError({
    providerID: model.providerID,
    modelID: model.id,
    variables: Array.from(variables)
  });
}
const nativeCredentialSettings = (model, specifier, credential) => {
  if (!credential) return {};
  if (credential.type === "key") return { apiKey: credential.key };
  if (credential.type === "oauth") return tokenSettings(specifier, credential.access);
  if (specifier.startsWith("@opencode/ai/providers/amazon-bedrock")) return { auth: "sigv4" };
  if (model.providerID === ID$2.azure) return tokenSettings(specifier, "azure-cli");
  return {};
};
const tokenSettings = (specifier, token) => {
  if (specifier === "@opencode/ai/providers/anthropic" || specifier === "@opencode/ai/providers/anthropic-compatible")
    return { authToken: token };
  if (specifier === "@opencode/ai/providers/google-vertex" || specifier.startsWith("@opencode/ai/providers/google-vertex/"))
    return { accessToken: token };
  return { apiKey: token };
};
const unsupported = (model) => new UnsupportedPackageError({
  providerID: model.providerID,
  modelID: model.id,
  package: model.package ?? "unknown"
});
const initialization = (model, phase, cause) => new ModelInitializationError({
  providerID: model.providerID,
  modelID: model.id,
  package: model.package ?? "unknown",
  phase,
  detail: causeMessage(cause) ?? `${phase} failed for ${model.package ?? "unknown"}`
});
const causeMessage = (cause) => {
  if (typeof cause === "string") return cause.trim() || void 0;
  if (!(cause instanceof globalThis.Error)) return void 0;
  const message = cause.message.trim();
  if (message) return message;
  return causeMessage(cause.cause);
};
const hasPackage = (model) => Boolean(model.package);
const layer = effect(
  Service,
  gen(function* () {
    const providers = yield* Service$1;
    const models = yield* Service$2;
    const integrations = yield* Service$3;
    const npm = yield* Service$4;
    const aisdk = yield* Service$5;
    const dependencies = {
      loadPackage: (specifier) => loadPackage(specifier, npm),
      loadAISDK: (model) => aisdk.model(model)
    };
    const prepare = fn("ModelResolver.prepare")(function* (selected, variant) {
      const provider = yield* providers.get(selected.providerID);
      const connection = yield* integrations.connection.active(
        provider?.integrationID ?? ID.make(selected.providerID)
      );
      const credential = connection ? yield* integrations.connection.resolve(connection) : void 0;
      const selectedVariant = yield* withVariant(selected, variant);
      const runtimeInfo = {
        ...selectedVariant,
        settings: mergeOverlay(provider?.settings, modelSettings(selectedVariant.settings))
      };
      return { provider, credential, runtimeInfo };
    });
    const load = fn("ModelResolver.resolveModel")(function* (selected, variant) {
      const { provider, credential, runtimeInfo } = yield* prepare(selected, variant);
      const model = yield* fromCatalogModel(runtimeInfo, credential, dependencies);
      const runtime = provider?.activation === "enabled" && credential === void 0 && !hasConfiguredAuth(runtimeInfo) && usesAPIKeyAuth(runtimeInfo.package) ? LanguageModel.update(model, { route: model.route.with({ auth: none }) }) : model;
      return {
        model: runtime,
        ref: Ref.make({
          id: selected.id,
          providerID: selected.providerID,
          ...variant === void 0 ? {} : { variant }
        }),
        capabilities: selected.capabilities,
        cost: selected.cost,
        limit: selected.limit,
        compaction: runtimeInfo.settings?.compaction,
        cache: runtimeInfo.settings?.cache,
        // The WebSocket transport can't present a client certificate, so `tls` keeps the model on HTTP.
        transport: tls(provider?.settings ?? {}) ? "http" : provider?.settings?.transport,
        chunkTimeout: timeout(provider?.settings?.chunkTimeout)
      };
    });
    const loadMedia = fnUntraced(function* (ref, type, is) {
      const info = (yield* models.available([type])).find(
        (model) => model.providerID === ref.providerID && model.id === ref.id
      );
      if (!info) return void 0;
      const { provider, credential, runtimeInfo } = yield* prepare(info, ref.variant);
      const keyless = provider?.activation === "enabled" && credential === void 0 && !hasConfiguredAuth(runtimeInfo) && usesAPIKeyAuth(runtimeInfo.package);
      return yield* fromCatalogMedia(
        keyless ? { ...runtimeInfo, settings: { ...runtimeInfo.settings, apiKey: false } } : runtimeInfo,
        is,
        credential,
        dependencies
      );
    });
    const fallback = fn("ModelResolver.fallback")(function* () {
      const model = yield* models.default();
      if (model && hasPackage(model)) return model;
      return (yield* models.available()).find((model2) => hasPackage(model2) && supportsText(model2));
    });
    return Service.of({
      resolve: fn("ModelResolver.resolve")(function* (requested) {
        const selected = requested ? yield* models.get(requested.providerID, requested.id) : yield* fallback();
        if (!selected) return void 0;
        return yield* load(selected, requested?.variant);
      }),
      fallback,
      resolveModel: load,
      resolveImage: fn("ModelResolver.resolveImage")(function* (ref) {
        return yield* loadMedia(ref, "image", isImageModel);
      }),
      resolveVideo: fn("ModelResolver.resolveVideo")(function* (ref) {
        return yield* loadMedia(ref, "video", isVideoModel);
      }),
      resolveDecision: fn("ModelResolver.resolveDecision")(function* (ref) {
        return yield* loadMedia(ref, "decision", isDecisionModel);
      })
    });
  })
);
function hasConfiguredAuth(model) {
  return [
    model.settings?.apiKey,
    model.settings?.gatewayApiKey,
    model.settings?.authToken,
    model.settings?.accessToken
  ].some((value) => typeof value === "string" && value !== "");
}
const API_KEY_AUTH_PACKAGES = /* @__PURE__ */ new Set([
  "@ai-sdk/openai",
  "@ai-sdk/anthropic",
  "@ai-sdk/cerebras",
  "@ai-sdk/deepinfra",
  "@ai-sdk/openai-compatible",
  "@ai-sdk/google",
  "@ai-sdk/groq",
  "@ai-sdk/mistral",
  "@ai-sdk/togetherai",
  "@ai-sdk/xai",
  "@openrouter/ai-sdk-provider",
  "@ai-sdk/azure",
  "@opencode/ai/providers/openai",
  "@opencode/ai/providers/anthropic",
  "@opencode/ai/providers/anthropic-compatible",
  "@opencode/ai/providers/baseten",
  "@opencode/ai/providers/cerebras",
  "@opencode/ai/providers/cloudflare-ai-gateway",
  "@opencode/ai/providers/cloudflare-workers-ai",
  "@opencode/ai/providers/deepinfra",
  "@opencode/ai/providers/deepseek",
  "@opencode/ai/providers/fireworks",
  "@opencode/ai/providers/openai-compatible",
  "@opencode/ai/providers/openai-compatible/decisions",
  "@opencode/ai/providers/google",
  "@opencode/ai/providers/google/interactions",
  "@opencode/ai/providers/groq",
  "@opencode/ai/providers/mistral",
  "@opencode/ai/providers/togetherai",
  "@opencode/ai/providers/vercel-ai-gateway",
  "@opencode/ai/providers/xai",
  "@opencode/ai/providers/openrouter",
  "@opencode/ai/providers/azure"
]);
function usesAPIKeyAuth(packageName$1) {
  const name = packageName(packageName$1);
  if (name === void 0) return false;
  return API_KEY_AUTH_PACKAGES.has(name) || name.startsWith("@opencode/ai/providers/openai/") || name.startsWith("@opencode/ai/providers/azure/");
}
const node = makeLocationNode({
  service: Service,
  layer,
  deps: [node$1, node$2, node$3, node$4, node$5]
});

export { InitializationPhase, ModelConfigurationError, ModelInitializationError, Service, UnresolvedProviderVariablesError, UnsupportedCompactionError, UnsupportedPackageError, VariantUnavailableError, fromCatalogModel, hasPackage, layer, node, withVariant };
