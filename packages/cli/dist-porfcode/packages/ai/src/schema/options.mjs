import { ProviderID, ModelID } from './ids.mjs';
import { isRecord } from '../utils/record.mjs';
import { Class, optional, Boolean, String, Record, Unknown, Literals, TemplateLiteral, Number, isPattern, declare, Union, isGreaterThan, Literal, Struct, Natural } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const JsonSchema = Record(String, Unknown);
const mergeJsonRecords = (...items) => {
  const defined = items.filter((item) => item !== void 0);
  if (defined.length === 0) return void 0;
  if (defined.length === 1 && Object.values(defined[0]).every((value) => value !== void 0)) return defined[0];
  const result = {};
  for (const item of defined) {
    for (const [key, value] of Object.entries(item)) {
      if (value === void 0) continue;
      result[key] = isRecord(result[key]) && isRecord(value) ? mergeJsonRecords(result[key], value) : value;
    }
  }
  return Object.keys(result).length === 0 ? void 0 : result;
};
const mergeStringRecords = (...items) => {
  const defined = items.filter((item) => item !== void 0);
  if (defined.length === 0) return void 0;
  if (defined.length === 1) return defined[0];
  const result = Object.fromEntries(
    defined.flatMap(
      (item) => Object.entries(item).filter((entry) => entry[1] !== void 0)
    )
  );
  return Object.keys(result).length === 0 ? void 0 : result;
};
const ProviderOptions = Record(String, Unknown);
const ProviderMetadata = Record(String, Record(String, Unknown)).annotate({
  identifier: "LLM.ProviderMetadata"
});
const mergeProviderOptions = (...items) => mergeJsonRecords(...items);
const HttpTimeout = Union([Number.check(isGreaterThan(0)), Literal(false)]);
const DEFAULT_HTTP_TIMEOUT_MS = 3e5;
const DEFAULT_CHUNK_TIMEOUT_MS = 9e5;
Literals(["zstd", "gzip", "none"]);
const timeoutConfig = (timeout) => typeof timeout === "object" ? timeout : { total: timeout };
const last = (values) => values.findLast((value) => value !== void 0);
const someDefined = (value) => Object.values(value).some((item) => item !== void 0) ? value : void 0;
const mergeTransport = (...items) => {
  const http = items.map((item) => item?.http);
  const timeouts = http.map((item) => timeoutConfig(item?.timeout));
  return {
    http: someDefined({
      headers: mergeStringRecords(...http.map((item) => item?.headers)),
      timeout: someDefined({
        total: last(timeouts.map((item) => item.total)),
        headers: last(timeouts.map((item) => item.headers)),
        chunk: last(timeouts.map((item) => item.chunk))
      }),
      query: mergeStringRecords(...http.map((item) => item?.query)),
      body: mergeJsonRecords(...http.map((item) => item?.body)),
      encoding: last(http.map((item) => item?.encoding)),
      tls: last(http.map((item) => item?.tls))
    })
  };
};
const GENERATION_KEYS = /* @__PURE__ */ new Set([
  "maxTokens",
  "temperature",
  "topP",
  "topK",
  "frequencyPenalty",
  "presencePenalty",
  "seed",
  "stop"
]);
const mergeGeneration = (...items) => Object.fromEntries(
  [...GENERATION_KEYS].map((key) => [key, last(items.map((item) => item?.[key]))])
);
const mergeRequestOptions = (...items) => {
  const merged = Object.entries({
    ...mergeTransport(...items),
    ...mergeGeneration(...items),
    providerOptions: mergeProviderOptions(...items.map((item) => item?.providerOptions))
  }).filter(([, value]) => value !== void 0);
  return merged.length === 0 ? void 0 : Object.fromEntries(merged);
};
const ReasoningEfforts = ["none", "minimal", "low", "medium", "high", "xhigh", "max"];
const ReasoningEffort = declare(
  (value) => typeof value === "string",
  { title: "ReasoningEffort" }
);
const LanguageModelSanitizerCompatibility = Literals(["gemini", "moonshot", "none"]);
const LanguageModelMaxTokensFieldCompatibility = Literals(["max_completion_tokens", "max_tokens"]);
const LanguageModelCacheFormatCompatibility = Literals(["anthropic", "alibaba"]);
class LanguageModelCompatibility extends Class(
  "LLM.LanguageModelCompatibility"
)({
  sanitizer: optional(LanguageModelSanitizerCompatibility),
  reasoningField: optional(String),
  /** Require every assistant message to include its reasoning field, even when empty. */
  requireReasoning: optional(Boolean),
  maxTokensField: optional(LanguageModelMaxTokensFieldCompatibility),
  requireFinishReason: optional(Boolean),
  requireAssistantAfterTool: optional(Boolean),
  /** Prompt-cache marker syntax the endpoint accepts. Overrides the route default; both send `cache_control`, and `alibaba` skips tool definitions. */
  cacheFormat: optional(LanguageModelCacheFormatCompatibility),
  zaiToolStream: optional(Boolean),
  requireSignature: optional(Boolean),
  /** Supports Anthropic's thinking-prefix mismatch controls. Overrides model-ID detection. */
  supportsThinkingBlockBinding: optional(Boolean)
}) {
}
((LanguageModelCompatibility2) => {
  LanguageModelCompatibility2.make = (input) => input instanceof LanguageModelCompatibility2 ? input : new LanguageModelCompatibility2(input);
})(LanguageModelCompatibility || (LanguageModelCompatibility = {}));
class LanguageModel {
  id;
  provider;
  route;
  options;
  capabilities;
  compatibility;
  constructor(input) {
    this.id = input.id;
    this.provider = input.provider;
    this.route = input.route;
    this.options = input.options;
    this.capabilities = input.capabilities;
    this.compatibility = input.compatibility;
  }
  static make(input) {
    return new LanguageModel({
      id: ModelID.make(input.id),
      provider: ProviderID.make(input.provider),
      route: input.route,
      // The route's options are a preset under the model's own.
      options: mergeRequestOptions(input.route.options, input.options),
      capabilities: input.capabilities,
      compatibility: input.compatibility === void 0 ? void 0 : LanguageModelCompatibility.make(input.compatibility)
    });
  }
  static input(model) {
    return {
      id: model.id,
      provider: model.provider,
      route: model.route,
      options: model.options,
      capabilities: model.capabilities,
      compatibility: model.compatibility
    };
  }
  static update(model, patch) {
    if (Object.keys(patch).length === 0) return model;
    return LanguageModel.make({
      ...LanguageModel.input(model),
      ...patch,
      route: patch.route ?? model.route
    });
  }
}
declare((value) => value instanceof LanguageModel, {
  expected: "LLM.LanguageModel"
});
const CacheTTL = TemplateLiteral([Number, Literals(["ms", "s", "m", "h", "d"])]).check(
  isPattern(/^\d+(ms|s|m|h|d)$/)
);
class CacheHint extends Class("LLM.CacheHint")({
  type: Literals(["ephemeral", "persistent"]),
  ttl: optional(CacheTTL)
}) {
}
const CachePolicyObject = Struct({
  tools: optional(Boolean),
  system: optional(Boolean),
  messages: optional(
    Union([
      Literal("latest-user-message"),
      Literal("latest-assistant"),
      Struct({ tail: Natural })
    ])
  ),
  ttl: optional(CacheTTL)
});
Union([Literal("auto"), Literal("none"), CachePolicyObject]);

export { CacheHint, CachePolicyObject, CacheTTL, DEFAULT_CHUNK_TIMEOUT_MS, DEFAULT_HTTP_TIMEOUT_MS, GENERATION_KEYS, HttpTimeout, JsonSchema, LanguageModel, LanguageModelCacheFormatCompatibility, LanguageModelCompatibility, LanguageModelMaxTokensFieldCompatibility, LanguageModelSanitizerCompatibility, ProviderMetadata, ProviderOptions, ReasoningEffort, ReasoningEfforts, mergeGeneration, mergeJsonRecords, mergeProviderOptions, mergeRequestOptions, mergeTransport, timeoutConfig };
