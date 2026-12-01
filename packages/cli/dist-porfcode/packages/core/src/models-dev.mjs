import * as ModelsDev from "./models-dev.mjs";
import { Reasoning } from '../../schema/src/config/provider.mjs';
import { MaxTokensField, MediaInput } from '../../schema/src/model-compatibility.mjs';
import { Event } from '../../schema/src/models-dev.mjs';
import { USDPerMillionTokens } from '../../schema/src/money.mjs';
import { FreeformFormat } from '../../schema/src/tool.mjs';
import { node as node$2, Service as Service$3, useragent } from './app.mjs';
import { Hash } from '../../util/src/hash.mjs';
import { FSUtil } from '../../util/src/fs-util.mjs';
import { node as node$1, Service as Service$2 } from './bus.mjs';
import { makeGlobalNode } from '../../util/src/effect/app-node.mjs';
import { httpClient } from '../../util/src/effect/app-node-platform.mjs';
import { ID as ID$1, Family } from './model.mjs';
import { isAISDK, native, aisdk, packageName } from './aisdk-native.mjs';
import { ID, builtinPackages } from './provider.mjs';
import { resolve, supports } from './variant.mjs';
import { node as node$3, Service as Service$4 } from './kv.mjs';
import { bundled } from './models-dev/bundled.mjs';
import { isV1, toV2 } from './models-dev/v1.mjs';
import { Service as Service$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, forEach, andThen, fnUntraced, fn, catchIf, flatMap, orElseSucceed, orDie, cachedInvalidateWithTTL, logWarning, tapCause, logError, ignore, forkScoped, repeat, undefined as undefined_, map, timeout, as, catchCauseIf, logDebug, suspend, succeed, tap, sync, promise } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { HttpClient, retryTransient } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClient.mjs';
import { exponential, jittered, spaced } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schedule.mjs';
import { minutes, infinity, toMillis } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';
import { decodeUnknownOption, decodeUnknownEffect, Struct, Record, Unknown, String as String$1, Number as Number$1, optional, fromJsonString, decodeUnknownResult, Array as ArraySchema, Finite, Boolean, is, Literals, Union, suspend as suspend$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { isSome, getOrUndefined, getOrElse, match } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { isHttpClientError } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientError.mjs';
import { currentTimeMillis } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';
import { makeUnsafe } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Semaphore.mjs';
import { get, setHeader, setHeaders } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientRequest.mjs';
import { filterStatusOk } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientResponse.mjs';
import { hasInterruptsOnly } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';
import { isFailure, isSuccess } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Result.mjs';

const Price = USDPerMillionTokens;
const CacheWrite = Union([Price, Record(String$1, Price)]);
const CachePrices = Struct({
  read: optional(Price),
  write: optional(CacheWrite),
  explicit: optional(Struct({ write: optional(CacheWrite) }))
});
const When = Record(String$1, Unknown);
const Factor = Union([
  Finite,
  Record(
    String$1,
    suspend$1(() => Factor)
  )
]);
const SourceCost = Struct({
  text: optional(
    Struct({
      input: optional(
        Struct({
          unit: optional(String$1),
          price: Price,
          cache: optional(CachePrices),
          overrides: optional(
            ArraySchema(
              Struct({ when: When, price: optional(Price), cache: optional(CachePrices) })
            )
          )
        })
      ),
      output: optional(
        Struct({
          unit: optional(String$1),
          price: Price,
          overrides: optional(ArraySchema(Struct({ when: When, price: optional(Price) })))
        })
      )
    })
  ),
  multipliers: optional(ArraySchema(Struct({ when: When, factor: Factor })))
});
const SourceApi = Struct({
  base_url: optional(String$1),
  capabilities: optional(
    Struct({
      // Format names this version doesn't know are skipped when the route is built.
      tools: optional(Struct({ freeform: optional(ArraySchema(String$1)) })),
      // Mid-conversation changes the API takes without breaking the prompt cache.
      effort_updates: optional(Boolean),
      system_updates: optional(Boolean)
    })
  ),
  sdk: optional(
    Struct({ aisdk: optional(String$1), opencodeai: optional(String$1) })
  ),
  compatibility: optional(
    Struct({
      reasoning_field: optional(String$1),
      max_tokens_field: optional(String$1),
      media_input: optional(String$1)
    })
  )
});
const SourceMode = Struct({
  service_tier: optional(String$1),
  cost: optional(SourceCost),
  body: optional(Record(String$1, Unknown)),
  headers: optional(Record(String$1, String$1))
});
const SourceModel = Struct({
  id: String$1,
  type: String$1,
  name: String$1,
  family: optional(String$1),
  release_date: String$1,
  status: optional(String$1),
  modalities: Struct({ input: ArraySchema(String$1), output: ArraySchema(String$1) }),
  capabilities: Struct({
    tools: Struct({ supported: Boolean }),
    reasoning: Reasoning,
    temperature: optional(Boolean),
    // The faster and slower ways the provider serves the model, such as "priority" or "flex".
    service_tier: optional(ArraySchema(String$1))
  }),
  limit: optional(
    Struct({
      context: optional(Finite),
      input: optional(Finite),
      output: optional(Finite)
    })
  ),
  cost: optional(SourceCost),
  // Ordered: the first API is the model's default.
  api: Record(String$1, Unknown),
  recommended_api: optional(Unknown),
  experimental: optional(
    Struct({ modes: optional(Record(String$1, Unknown)) })
  )
});
const SourceProvider = Struct({
  id: String$1,
  name: String$1,
  env: ArraySchema(String$1),
  models: Record(String$1, Unknown)
});
const TYPES = ["chat", "decision", "image", "video", "realtime", "embedding", "transcription"];
const ContextCondition = Struct({ gt: optional(Finite), gte: optional(Finite) });
const decodeModel = decodeUnknownResult(SourceModel);
const decodeApi = decodeUnknownOption(SourceApi);
const decodeMode = decodeUnknownOption(SourceMode);
const decodeProvider = decodeUnknownOption(SourceProvider);
const decodeContext = decodeUnknownOption(ContextCondition);
const decodeMaxTokensField = decodeUnknownOption(MaxTokensField);
const decodeMediaInput = decodeUnknownOption(MediaInput);
const knownFreeformFormat = is(FreeformFormat);
const decodeStatus = decodeUnknownOption(Literals(["alpha", "beta", "deprecated"]));
const OPENAI_SUBSCRIPTIONS = ["openai-codex", "openai-chatgpt"];
const Subscription = Struct({
  models: Record(
    String$1,
    Struct({
      id: String$1,
      experimental: optional(
        Struct({ modes: optional(Record(String$1, Unknown)) })
      )
    })
  )
});
const decodeSubscription = decodeUnknownOption(Subscription);
const BUILDS_OWN_URL = /* @__PURE__ */ new Set([
  "@opencode/ai/providers/amazon-bedrock",
  "@opencode/ai/providers/azure/chat",
  "@opencode/ai/providers/azure/images",
  "@opencode/ai/providers/azure/messages",
  "@opencode/ai/providers/azure/responses",
  "@opencode/ai/providers/cloudflare-ai-gateway",
  "@opencode/ai/providers/cloudflare-ai-gateway/decisions",
  "@opencode/ai/providers/cloudflare-workers-ai",
  "@opencode/ai/providers/cloudflare-workers-ai/decisions",
  "@opencode/ai/providers/cloudflare-workers-ai/images",
  "@opencode/ai/providers/google-vertex/gemini",
  "@opencode/ai/providers/google-vertex/images",
  "@opencode/ai/providers/google-vertex/messages",
  "aisdk:@jerome-benoit/sap-ai-provider-v2",
  "aisdk:watsonx-ai-provider"
]);
const normalize = fnUntraced(function* (catalog, speeds, dateCosts) {
  const failed = [];
  const unknown = /* @__PURE__ */ new Set();
  const today = utcDay();
  const source = isV1(catalog) ? toV2(catalog) : catalog;
  const subscriptions = Object.fromEntries(
    OPENAI_SUBSCRIPTIONS.flatMap((id) => {
      const list = getOrUndefined(decodeSubscription(source[id]));
      if (!list) return [];
      const ids = Object.values(list.models).flatMap((model) => [
        model.id,
        ...Object.keys(model.experimental?.modes ?? {}).map((mode) => `${model.id}-${mode}`)
      ]);
      return [[id, ids]];
    })
  );
  const snapshots = Object.values(source).flatMap((value) => {
    const item = getOrUndefined(decodeProvider(value));
    if (!item || OPENAI_SUBSCRIPTIONS.includes(item.id)) return [];
    const providerID = ID.make(item.id);
    const prefer = providerID !== ID.googleVertex;
    const voices = [];
    const sources = Object.entries(item.models).flatMap(([key, value2]) => {
      const decoded = decodeModel(value2);
      if (isFailure(decoded)) failed.push({ model: `${item.id}/${key}`, issue: decoded.failure });
      const model = isSuccess(decoded) ? decoded.success : void 0;
      const api = model?.type === "realtime" ? Object.keys(model.api)[0] : void 0;
      const speaks = model?.modalities.output.some((output) => output.startsWith("audio"));
      if (model && api && speaks && model.capabilities.tools.supported && model.status !== "deprecated")
        voices.push({ id: model.id, name: model.name, api, releaseDate: model.release_date });
      const target = model && TYPES.includes(model.type) && route(providerID, model, unknown, prefer);
      return model && target ? [{ model, route: target }] : [];
    });
    if (sources.length === 0) return [];
    const packaged = sources.filter((source2) => source2.route.package !== void 0);
    const packageName = mostCommon(packaged.map((source2) => source2.route.package));
    if (!packageName) return [];
    const urls = packaged.map((source2) => source2.route.baseURL);
    const baseURL = urls.every((url) => url !== void 0) ? mostCommon(urls) : void 0;
    const info = {
      id: providerID,
      name: item.name,
      activation: "auto",
      package: packageName,
      ...baseURL ? { settings: { baseURL } } : {}
    };
    const ids = new Set(sources.map((source2) => source2.model.id));
    const models = sources.flatMap((source2) => {
      const baseCost = cost(source2.model.cost);
      const id = ID$1.make(source2.model.id);
      const base = modelInfo(providerID, { packageName, baseURL }, id, source2, { cost: baseCost });
      if (source2.route.package === void 0) return [base];
      const variants = resolve(
        { ...base, package: source2.route.package },
        supports(source2.model.capabilities.reasoning)
      );
      const modes = entries(source2.model.experimental?.modes, decodeMode);
      const tiers = speeds && !isAISDK(source2.route.package) ? [...source2.model.capabilities.service_tier ?? []].sort((a, b) => tierRank(a) - tierRank(b)) : [];
      const speed = (name, tier) => ({
        name: `${source2.model.name} ${name.charAt(0).toUpperCase()}${name.slice(1)}`,
        variants,
        ...speeds ? { speed: { base: id, id: name, faster: !SLOWER.has(tier) } } : {}
      });
      return [
        { ...base, variants },
        ...tiers.flatMap((tier) => {
          const name = tier === "priority" && !tiers.includes("fast") ? "fast" : tier;
          const speedID = ID$1.make(`${source2.model.id}-${name}`);
          if (ids.has(speedID)) return [];
          const mode = modes.find(([key, options]) => (options.service_tier ?? key) === tier)?.[1];
          return [
            modelInfo(providerID, { packageName, baseURL }, speedID, source2, {
              ...speed(name, tier),
              cost: modeCost(providerID, speedID, source2.model, baseCost, tier, { cost: mode?.cost }, today, dateCosts),
              request: tierRequest(source2.route.protocol, tier)
            })
          ];
        }),
        // A mode says how to ask for it itself. models.dev keeps the modes of a service tier for versions that
        // don't read the tiers, so here they only add what the tiers don't cover, such as OpenAI's "pro".
        ...modes.filter(([mode, options]) => !tiers.includes(options.service_tier ?? mode)).map(([mode, options]) => {
          const modeID = ID$1.make(`${source2.model.id}-${mode}`);
          return modelInfo(providerID, { packageName, baseURL }, modeID, source2, {
            ...TIERS.includes(mode) ? speed(mode, mode) : { name: `${source2.model.name} ${mode.charAt(0).toUpperCase()}${mode.slice(1)}`, variants },
            cost: modeCost(providerID, modeID, source2.model, baseCost, mode, options, today, dateCosts),
            request: options
          });
        })
      ];
    });
    return [
      {
        info,
        models,
        ...voices.length > 0 ? { voices } : {},
        environment: [...item.env],
        ...providerID === ID.openai && Object.keys(subscriptions).length > 0 ? { subscriptions } : {}
      }
    ];
  });
  if (failed.length > 0)
    yield* logWarning("Skipped models.dev models that failed to parse", {
      count: failed.length,
      models: failed.slice(0, 10).map((item) => item.model),
      issue: String(failed[0]?.issue)
    });
  if (unknown.size > 0)
    yield* logDebug("Skipped models.dev APIs with entrypoints this build doesn't have", {
      entrypoints: [...unknown]
    });
  return snapshots;
});
const TIERS = ["standby", "flex", "priority", "fast", "ultrafast"];
const SLOWER = /* @__PURE__ */ new Set(["standby", "flex"]);
const tierRank = (tier) => TIERS.includes(tier) ? TIERS.indexOf(tier) : TIERS.length;
function tierRequest(protocol, tier) {
  if (protocol === "messages" && tier === "fast") return { settings: { speed: "fast" } };
  if (protocol === "converse" && tier !== "priority" && tier !== "flex")
    return { body: { additionalModelRequestFields: { service_tier: tier } } };
  return { settings: { serviceTier: tier } };
}
function entries(record, decode) {
  return Object.entries(record ?? {}).flatMap(
    ([key, value]) => match(decode(value), { onNone: () => [], onSome: (entry) => [[key, entry]] })
  );
}
function route(providerID, model, unknown, recommended) {
  const apis = entries(model.api, decodeApi).map(
    ([protocol2, entry]) => [protocol2, entry, loadable(entry.sdk?.opencodeai, unknown)]
  );
  if (model.type === "realtime") {
    const [protocol2, api2] = apis[0] ?? [];
    if (!protocol2 || !api2) return void 0;
    return { protocol: protocol2, ...api2.base_url ? { baseURL: api2.base_url } : {} };
  }
  if (model.type === "transcription") {
    const api2 = apis.find(([protocol2, entry]) => protocol2 === "transcriptions" && entry.sdk?.opencodeai)?.[1];
    if (!api2?.sdk?.opencodeai) return void 0;
    return {
      protocol: "transcriptions",
      package: api2.sdk.opencodeai,
      ...api2.base_url ? { baseURL: api2.base_url } : {}
    };
  }
  const eligible = ([, entry, opencodeai2]) => model.type === "chat" ? opencodeai2 || entry.sdk?.aisdk : opencodeai2?.endsWith(`/${model.type}s`);
  const preferred = recommended ? apis.find((api2) => api2[0] === model.recommended_api && eligible(api2)) : void 0;
  const [protocol, api, opencodeai] = preferred ?? apis.find(eligible) ?? [];
  if (!protocol || !api) return void 0;
  const aisdk$1 = api.sdk?.aisdk;
  const packageName = opencodeai ?? (aisdk$1 && (native(aisdk$1, {
    providerID,
    modelID: model.id,
    shape: protocol === "responses" ? "responses" : protocol === "chat-completions" ? "completions" : void 0
  }) ?? aisdk(aisdk$1)));
  if (!packageName) return void 0;
  const maxTokensField = getOrUndefined(decodeMaxTokensField(api.compatibility?.max_tokens_field));
  const mediaInput = getOrUndefined(decodeMediaInput(api.compatibility?.media_input));
  const compatibility = {
    ...api.compatibility?.reasoning_field ? { reasoningField: api.compatibility.reasoning_field } : {},
    ...maxTokensField ? { maxTokensField } : {},
    ...mediaInput ? { mediaInput } : {},
    // Only a tested yes on this API turns one on. Unset or false keeps the protocol's own model-ID detection, and a
    // model-wide flag isn't read: it can describe another API, such as Chat Completions developer messages.
    ...api.capabilities?.effort_updates === true ? { supportsEffortUpdates: true } : {},
    ...api.capabilities?.system_updates === true ? { supportsSystemUpdates: true } : {}
  };
  return {
    protocol,
    package: packageName,
    freeform: api.capabilities?.tools?.freeform?.filter(knownFreeformFormat),
    // An empty base_url is how models.dev says it has no URL for the API.
    ...BUILDS_OWN_URL.has(packageName) || !api.base_url ? {} : { baseURL: api.base_url },
    ...Object.keys(compatibility).length > 0 ? { compatibility } : {}
  };
}
function loadable(opencodeai, unknown) {
  const name = packageName(opencodeai);
  if (!name?.startsWith("@opencode/ai/") || builtinPackages.has(name)) return opencodeai;
  unknown.add(name);
  return void 0;
}
function mostCommon(values) {
  const counts = /* @__PURE__ */ new Map();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts].reduce(
    (best, entry) => !best || entry[1] > best[1] ? entry : best,
    void 0
  )?.[0];
}
function released(date) {
  const time = Date.parse(date);
  return Number.isFinite(time) ? time : 0;
}
const COMPATIBLE = /* @__PURE__ */ new Set(["@opencode/ai/providers/openai-compatible", "@opencode/ai/providers/anthropic-compatible"]);
const zero = USDPerMillionTokens.zero;
function cost(input) {
  const text = perTokenText(input);
  if (!text) return [{ input: zero, output: zero, cache: { read: zero, write: zero } }];
  const textInput = text.input;
  const textOutput = text.output;
  const base = {
    input: textInput.price,
    output: textOutput.price,
    cache: { read: textInput.cache?.read ?? zero, write: cacheWrite(textInput.cache) ?? zero }
  };
  const tiers = /* @__PURE__ */ new Map();
  const tier = (when) => {
    const context = Object.keys(when).length === 1 ? getOrUndefined(decodeContext(when.context)) : void 0;
    const size = context?.gt ?? context?.gte;
    if (size === void 0) return void 0;
    const entry = tiers.get(size) ?? { ...base, tier: { type: "context", size } };
    tiers.set(size, entry);
    return entry;
  };
  for (const override of textInput.overrides ?? []) {
    const entry = tier(override.when);
    if (!entry) continue;
    tiers.set(entry.tier.size, {
      ...entry,
      input: override.price ?? entry.input,
      cache: {
        read: override.cache?.read ?? entry.cache.read,
        write: cacheWrite(override.cache) ?? entry.cache.write
      }
    });
  }
  for (const override of textOutput.overrides ?? []) {
    const entry = tier(override.when);
    if (entry) tiers.set(entry.tier.size, { ...entry, output: override.price ?? entry.output });
  }
  return [base, ...tiers.values()];
}
function perTokenText(source) {
  const text = source?.text;
  const perToken = (unit) => unit === void 0 || unit === "token";
  if (!text?.input || !text.output || !perToken(text.input.unit) || !perToken(text.output.unit)) return void 0;
  return { input: text.input, output: text.output };
}
function cacheWrite(cache) {
  const first = (write) => typeof write === "object" ? Object.values(write)[0] : write;
  return first(cache?.write) ?? first(cache?.explicit?.write);
}
const utcDay = () => (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
function matchesDate(date, today) {
  return (date.lt === void 0 || today < date.lt) && (date.lte === void 0 || today <= date.lte) && (date.gt === void 0 || today > date.gt) && (date.gte === void 0 || today >= date.gte);
}
function scaleModeCost(base, factor) {
  const [baseDefault, ...baseTiers] = base;
  if (!baseDefault) return base;
  const scale = (price, path) => USDPerMillionTokens.make(Math.round(price * factorAt(factor, path) * 1e10) / 1e10);
  return [
    {
      input: scale(baseDefault.input, ["text", "input", "price"]),
      output: scale(baseDefault.output, ["text", "output", "price"]),
      cache: {
        read: scale(baseDefault.cache.read, ["text", "input", "cache", "read"]),
        write: scale(baseDefault.cache.write, ["text", "input", "cache", "write"])
      }
    },
    ...baseTiers
  ];
}
function modeCost(providerID, modelID, model, base, name, mode, today, dateCosts) {
  const [baseDefault, ...baseTiers] = base;
  if (mode.cost) return [cost(mode.cost)[0], ...baseTiers];
  if (!baseDefault) return base;
  const tier = mode.service_tier ?? name;
  const cases = [];
  let dated = false;
  for (const multiplier of model.cost?.multipliers ?? []) {
    if (!Object.keys(multiplier.when).every((key) => key === "service_tier" || key === "date")) continue;
    if (getOrUndefined(decodeServiceTier(multiplier.when.service_tier))?.equals !== tier) continue;
    if (multiplier.when.date === void 0) {
      cases.push({ cost: scaleModeCost(base, multiplier.factor) });
      break;
    }
    const date = getOrUndefined(decodeDate(multiplier.when.date));
    if (!date) continue;
    dated = true;
    cases.push({ date, cost: scaleModeCost(base, multiplier.factor) });
  }
  const last = cases.at(-1);
  const fallback = last && last.date === void 0 ? last.cost : [baseDefault, ...baseTiers].map((prices) => tierPrices(model.cost, prices, tier));
  if (!last || last.date !== void 0) cases.push({ cost: fallback });
  if (dated && dateCosts) {
    dateCosts.push({ providerID, modelID, cases });
    return fallback;
  }
  return cases.find((item) => !item.date || matchesDate(item.date, today))?.cost ?? fallback;
}
function tierPrices(source, base, tier) {
  const matches = (when) => {
    const context = getOrUndefined(decodeContext(when.context));
    return Object.keys(when).length === (base.tier ? 2 : 1) && getOrUndefined(decodeServiceTier(when.service_tier))?.equals === tier && (!base.tier || (context?.gt ?? context?.gte) === base.tier.size);
  };
  const text = perTokenText(source);
  if (!text) return base;
  const input = text.input.overrides?.find((override) => matches(override.when));
  const output = text.output.overrides?.find((override) => matches(override.when));
  return {
    ...base,
    input: input?.price ?? base.input,
    output: output?.price ?? base.output,
    cache: { read: input?.cache?.read ?? base.cache.read, write: cacheWrite(input?.cache) ?? base.cache.write }
  };
}
const decodeServiceTier = decodeUnknownOption(Struct({ equals: optional(String$1) }));
const DateCondition = Struct({
  lt: optional(String$1),
  lte: optional(String$1),
  gt: optional(String$1),
  gte: optional(String$1)
});
const decodeDate = decodeUnknownOption(DateCondition);
function factorAt(factor, path) {
  const node2 = path.reduce(
    (node3, key) => node3 === void 0 || typeof node3 === "number" ? node3 : node3[key],
    factor
  );
  if (node2 === void 0) return 1;
  if (typeof node2 === "number") return node2;
  const first = Object.values(node2)[0];
  return typeof first === "number" ? first : 1;
}
function modality(value) {
  if (value === "application/pdf") return "pdf";
  const kind = value.split("/")[0];
  return kind === "text" || kind === "image" || kind === "audio" || kind === "video" ? kind : value;
}
function modalities(values) {
  return [...new Set(values.map(modality))];
}
function modelInfo(providerID, provider, id, source, input = {}) {
  const model = source.model;
  const settings = {
    ...source.route.baseURL !== void 0 && source.route.baseURL !== provider.baseURL ? { baseURL: source.route.baseURL } : {},
    ...source.route.package && COMPATIBLE.has(source.route.package) ? { provider: providerID } : {},
    ...input.request?.settings
  };
  return {
    id,
    modelID: ID$1.make(model.id),
    providerID,
    type: model.type,
    name: input.name ?? model.name,
    compatibility: source.route.compatibility,
    family: model.family ? Family.make(model.family) : void 0,
    package: source.route.package !== provider.packageName ? source.route.package : void 0,
    settings: Object.keys(settings).length === 0 ? void 0 : settings,
    capabilities: {
      tools: model.capabilities.tools.supported,
      ...source.route.freeform && { freeform: source.route.freeform },
      input: modalities(model.modalities.input),
      output: modalities(model.modalities.output),
      temperature: model.capabilities.temperature
    },
    variants: [...input.variants ?? []],
    ...input.speed ? { experimental: { speed: input.speed } } : {},
    time: { released: released(model.release_date) },
    cost: (input.cost ?? cost(model.cost)).map((item) => ({
      ...item,
      tier: item.tier && { ...item.tier },
      cache: { ...item.cache }
    })),
    status: getOrElse(decodeStatus(model.status), () => "active"),
    enabled: true,
    limit: { context: model.limit?.context ?? 0, input: model.limit?.input, output: model.limit?.output ?? 0 },
    headers: input.request?.headers ? { ...input.request.headers } : void 0,
    body: input.request?.body ? { ...input.request.body } : void 0
  };
}
Struct({
  url: optional(String$1),
  file: optional(String$1),
  fetch: optional(Boolean),
  snapshot: optional(Boolean)
});
class Service extends Service$1()("@opencode/ModelsDev") {
}
const Catalog = Record(String$1, Unknown);
const CatalogJson = fromJsonString(Catalog);
const decodeCatalog = (text) => decodeUnknownEffect(CatalogJson)(text);
const CacheMeta = Struct({
  updatedAt: Number$1,
  digest: optional(String$1),
  etag: optional(String$1)
});
const Cache = Struct({ ...CacheMeta.fields, body: CatalogJson });
const defaultSource = "https://models.opencode.ai";
const catalogPath = `/experimental/v2.0/api.json?type=${TYPES.join(",")}&include=${OPENAI_SUBSCRIPTIONS.join(",")}`;
const decodeSnapshot = (text, speeds = false) => decodeCatalog(text).pipe(flatMap((catalog) => normalize(catalog, speeds)));
function decodeBase64(input) {
  const binary = atob(input);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
async function gunzipJson(input) {
  const stream = new Blob([decodeBase64(input)]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).json();
}
function applyDateCosts(snapshots, overrides, today) {
  if (overrides.length === 0) return snapshots;
  const byProvider = /* @__PURE__ */ new Map();
  for (const override of overrides) {
    const matched = override.cases.find((item) => !item.date || matchesDate(item.date, today));
    if (!matched) continue;
    const models = byProvider.get(override.providerID) ?? /* @__PURE__ */ new Map();
    models.set(override.modelID, matched.cost);
    byProvider.set(override.providerID, models);
  }
  return snapshots.map((snapshot) => {
    const models = byProvider.get(snapshot.info.id);
    if (!models) return snapshot;
    return {
      ...snapshot,
      models: snapshot.models.map((model) => {
        const updated = models.get(model.id);
        return updated ? { ...model, cost: updated } : model;
      })
    };
  });
}
const decodeCompiledSnapshot = (compiled, speeds = false, today = utcDay()) => promise(async () => {
  const [base, diff] = speeds && compiled.speeds ? await Promise.all([gunzipJson(compiled.base), gunzipJson(compiled.speeds)]) : [await gunzipJson(compiled.base), void 0];
  const baseSnapshots = base;
  if (!speeds || !diff) return applyDateCosts(baseSnapshots, compiled.dateCosts[speeds ? "speeds" : "base"], today);
  const diffSnapshots = diff;
  const overrides = new Map(diffSnapshots.map((snapshot) => [snapshot.info.id, snapshot]));
  const seen = new Set(baseSnapshots.map((snapshot) => snapshot.info.id));
  const merged = [
    ...baseSnapshots.map((snapshot) => overrides.get(snapshot.info.id) ?? snapshot),
    ...diffSnapshots.filter((snapshot) => !seen.has(snapshot.info.id))
  ];
  return applyDateCosts(merged, compiled.dateCosts.speeds, today);
});
const bundledCache = { values: /* @__PURE__ */ new Map() };
const bundledSnapshot = (speeds) => suspend(() => {
  const day = utcDay();
  if (bundledCache.day !== day) {
    bundledCache.day = day;
    bundledCache.values.clear();
  }
  const cached = bundledCache.values.get(speeds);
  if (cached) return succeed(cached);
  const load = typeof bundled === "string" ? decodeSnapshot(bundled, speeds) : decodeCompiledSnapshot(bundled, speeds, day);
  return load.pipe(tap((snapshot) => sync(() => bundledCache.values.set(speeds, snapshot))));
});
const cacheKey = (source) => source === defaultSource ? "models-dev:v4:catalog" : `models-dev:v4:catalog:${Hash.fast(source)}`;
const bodyDigest = (text) => Hash.sha256(text);
const metaEntry = (updatedAt, digest, etag) => ({
  updatedAt,
  ...digest ? { digest } : {},
  ...etag ? { etag } : {}
});
const layer = (options) => effect(
  Service,
  gen(function* () {
    const fs = yield* FSUtil.Service;
    const bus = yield* Service$2;
    const app = yield* Service$3;
    const kv = yield* Service$4;
    const http = (yield* HttpClient).pipe(
      retryTransient({
        retryOn: "errors-and-responses",
        times: 2,
        schedule: exponential(200).pipe(jittered)
      })
    );
    const source = options?.url || defaultSource;
    const fetch = options?.fetch ?? true;
    const useKV = !options?.file;
    const userAgent = useragent(app);
    const key = cacheKey(source);
    const metaKey = `${key}:meta`;
    const ttl = minutes(5);
    const lock = makeUnsafe(1);
    yield* forEach(
      ["models-dev:", "models-dev:v2:", "models-dev:v3:"].map((prefix) => key.replace("models-dev:v4:", prefix)),
      (old) => andThen(kv.remove(old), kv.remove(`${old}:meta`)),
      { discard: true }
    );
    const populated = /* @__PURE__ */ new Set();
    const memory = {};
    const loadFromCache = fnUntraced(function* () {
      if (!useKV) return;
      const value = yield* kv.get(key);
      const cached = decodeUnknownOption(Cache)(value);
      if (isSome(cached)) return cached.value.body;
      if (value === void 0) return;
      yield* kv.remove(key);
      yield* kv.remove(metaKey);
    });
    const fetchApi = fn("ModelsDev.fetchApi")(function* (etag) {
      const request = (path) => get(`${source}${path}`).pipe(
        setHeader("User-Agent", userAgent),
        setHeaders(etag ? { "If-None-Match": etag } : {}),
        http.execute,
        flatMap(
          (res) => etag && res.status === 304 ? undefined_ : filterStatusOk(res).pipe(
            flatMap((ok) => map(ok.text, (text) => ({ text, etag: ok.headers.etag })))
          )
        ),
        timeout("10 seconds")
      );
      return yield* request(catalogPath).pipe(
        // A custom mirror may only serve the v1 catalog, which is converted when decoded.
        catchIf(
          (error) => source !== defaultSource && isHttpClientError(error) && error.response?.status === 404,
          () => request("/api.json")
        )
      );
    });
    const tryKV = (message, effect) => effect.pipe(
      as(true),
      catchCauseIf(
        (cause) => !hasInterruptsOnly(cause),
        (cause) => logWarning(message, { cause }).pipe(as(false))
      )
    );
    const writeCache = fn("ModelsDev.writeCache")(function* (text, etag, digest = bodyDigest(text)) {
      const entry = metaEntry(yield* currentTimeMillis, digest, etag);
      const ok = yield* tryKV(
        "Failed to cache models.dev catalog",
        kv.set(key, { updatedAt: entry.updatedAt, digest, body: text }).pipe(andThen(kv.set(metaKey, entry)))
      );
      memory.meta = ok ? void 0 : entry;
    });
    const populate = fn("ModelsDev.populate")(function* (speeds) {
      populated.add(speeds);
      const fromFile = options?.file ? yield* fs.readJson(options.file).pipe(
        flatMap(decodeUnknownEffect(Catalog)),
        orElseSucceed(() => void 0)
      ) : void 0;
      if (fromFile) return yield* normalize(fromFile, speeds);
      if (useKV && memory.pending) {
        const pending = memory.pending;
        pending.remaining.delete(speeds);
        if (pending.remaining.size === 0) memory.pending = void 0;
        return yield* normalize(pending.catalog, speeds);
      }
      const cached = yield* loadFromCache();
      if (cached) return yield* normalize(cached, speeds);
      const bundled2 = options?.snapshot === false ? void 0 : yield* bundledSnapshot(speeds);
      if (bundled2) return bundled2;
      if (!fetch) return [];
      const catalog = yield* lock.withPermit(
        gen(function* () {
          const stored = (useKV ? memory.pending?.catalog : void 0) ?? (yield* loadFromCache());
          if (stored) return stored;
          const response = yield* fetchApi();
          if (!response) return {};
          const decoded = yield* decodeCatalog(response.text);
          if (Object.keys(decoded).length === 0) return {};
          yield* writeCache(response.text, response.etag);
          return decoded;
        })
      );
      return yield* normalize(catalog, speeds);
    }, orDie);
    const caches = yield* forEach(
      [false, true],
      (speeds) => cachedInvalidateWithTTL(populate(speeds), infinity)
    );
    const get$1 = (speeds = false) => caches[Number(speeds)][0];
    const refresh = fn("ModelsDev.refresh")(function* (force = false) {
      yield* lock.withPermit(
        gen(function* () {
          const stored = memory.meta ?? getOrUndefined(
            decodeUnknownOption(CacheMeta)((yield* kv.get(metaKey)) ?? (yield* kv.get(key)))
          );
          if (!force && stored && (yield* currentTimeMillis) - stored.updatedAt < toMillis(ttl))
            return;
          const response = yield* fetchApi(!force && stored?.digest ? stored.etag : void 0);
          const digest = response && bodyDigest(response.text);
          if (!force && stored && (!response || stored.digest === digest)) {
            memory.pending = void 0;
            const entry = metaEntry(yield* currentTimeMillis, stored.digest, response?.etag ?? stored.etag);
            if (memory.meta) {
              memory.meta = entry;
              return;
            }
            yield* tryKV("Failed to cache models.dev metadata", kv.set(metaKey, entry));
            return;
          }
          if (!response) return;
          const catalog = yield* decodeCatalog(response.text);
          if (Object.keys(catalog).length === 0) {
            yield* logWarning("Ignored empty models.dev catalog");
            return;
          }
          yield* writeCache(response.text, response.etag, digest);
          memory.pending = { catalog, remaining: new Set(populated) };
          populated.clear();
          yield* forEach(caches, ([, invalidate]) => invalidate, { discard: true });
          yield* bus.publish(Event.Refreshed, {}, { global: true });
        })
      ).pipe(
        tapCause((cause) => logError("Failed to fetch models.dev", { cause })),
        ignore
      );
    });
    if (fetch && !process.argv.includes("--get-yargs-completions"))
      yield* forkScoped(refresh().pipe(repeat(spaced(ttl)), ignore));
    return Service.of({ get: get$1, refresh });
  })
);
function configured(options) {
  return makeGlobalNode({
    service: Service,
    layer: layer(options),
    deps: [FSUtil.node, node$1, node$2, node$3, httpClient]
  });
}
const node = configured();

export { Event, Service, bodyDigest, catalogPath, configured, decodeCompiledSnapshot, decodeSnapshot, layer, node };
