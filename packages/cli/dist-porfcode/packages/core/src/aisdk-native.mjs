import * as AISDKNative from "./aisdk-native.mjs";
import { isRecord } from '../../util/src/record.mjs';
import { decodeUnknownSync, StructWithRest, Record, Unknown, String, Struct, Array as ArraySchema, Number, Literals, Json, optional, UndefinedOr, catchDecoding, Boolean } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { omit } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Struct.mjs';
import { succeed } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { some } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const AISDK_PREFIX = "aisdk:";
const isAISDK = (value) => value?.startsWith(AISDK_PREFIX) ?? false;
const aisdk = (value) => isAISDK(value) ? value : `${AISDK_PREFIX}${value}`;
function packageName(value) {
  if (value?.startsWith("@opencode-ai/ai/")) return value.replace("@opencode-ai/", "@opencode/");
  if (value === void 0 || !isAISDK(value)) return value;
  return value.slice(AISDK_PREFIX.length);
}
const JsonRecord = Record(String, Json);
const decodeJsonRecord = decodeUnknownSync(JsonRecord);
function mergeOverlay(base, overlay) {
  if (base === void 0) return overlay && decodeJsonRecord({ ...overlay });
  if (overlay === void 0) return decodeJsonRecord({ ...base });
  return decodeJsonRecord(mergeRecord(base, overlay));
}
function mergeRecord(base, overlay) {
  return Object.fromEntries(
    (/* @__PURE__ */ new Set([...Object.keys(base), ...Object.keys(overlay)])).values().map((key) => {
      const left = base[key];
      const right = overlay[key];
      if (right === void 0) return [key, left];
      if (isRecord(left) && isRecord(right)) return [key, mergeRecord(left, right)];
      return [key, right];
    })
  );
}
function mergeHeaders(base, overlay) {
  if (base === void 0) return overlay && { ...overlay };
  if (overlay === void 0) return { ...base };
  return Object.fromEntries(
    [...Object.entries(base), ...Object.entries(overlay)].reduce((result, entry) => {
      result.set(entry[0].toLowerCase(), entry);
      return result;
    }, /* @__PURE__ */ new Map()).values()
  );
}
function rewrite(target, input) {
  if (input.specifier === void 0) return;
  const settings = decode(target.settings ?? {});
  const replacement = resolve(input.specifier, { ...input, settings });
  if (!replacement) return;
  const translated = options(replacement, input.modelID, settings);
  if (target.package !== void 0 || replacement !== input.specifier) target.package = replacement;
  const identity = replacement === "@opencode/ai/providers/openai-compatible" && !input.builtins.has(input.specifier) ? { provider: input.canonical ?? input.providerID } : {};
  target.settings = target.settings === void 0 ? void 0 : { ...translated.settings, ...identity };
  target.headers = mergeHeaders(translated.headers, target.headers);
  target.body = mergeOverlay(translated.body, target.body);
  target.variants = target.variants?.map((variant) => {
    const overlay = options(replacement, input.modelID, decode(variant.settings ?? {}));
    const headers = mergeHeaders(overlay.headers, variant.headers);
    const body = mergeOverlay(overlay.body, variant.body);
    return {
      id: variant.id,
      ...variant.settings === void 0 ? {} : { settings: overlay.settings },
      ...headers === void 0 ? {} : { headers },
      ...body === void 0 ? {} : { body }
    };
  });
}
const PACKAGES = {
  "@ai-sdk/amazon-bedrock": "@opencode/ai/providers/amazon-bedrock",
  "@ai-sdk/alibaba": "@opencode/ai/providers/alibaba/chat",
  "@ai-sdk/anthropic": "@opencode/ai/providers/anthropic",
  "@ai-sdk/azure": "@opencode/ai/providers/azure/responses",
  "@ai-sdk/cerebras": "@opencode/ai/providers/cerebras",
  "@ai-sdk/cohere": "@opencode/ai/providers/cohere",
  "@ai-sdk/deepinfra": "@opencode/ai/providers/deepinfra",
  "@ai-sdk/google": "@opencode/ai/providers/google",
  "@ai-sdk/google-vertex": "@opencode/ai/providers/google-vertex",
  "@ai-sdk/google-vertex/anthropic": "@opencode/ai/providers/google-vertex/messages",
  "@ai-sdk/groq": "@opencode/ai/providers/groq",
  "@ai-sdk/mistral": "@opencode/ai/providers/mistral",
  "@ai-sdk/openai": "@opencode/ai/providers/openai",
  "@ai-sdk/openai-compatible": "@opencode/ai/providers/openai-compatible",
  "@ai-sdk/togetherai": "@opencode/ai/providers/togetherai",
  "@ai-sdk/xai": "@opencode/ai/providers/xai",
  "@ai-sdk/gateway": "@opencode/ai/providers/vercel-ai-gateway",
  "@openrouter/ai-sdk-provider": "@opencode/ai/providers/openrouter",
  "ai-gateway-provider": "@opencode/ai/providers/cloudflare-ai-gateway",
  "venice-ai-sdk-provider": "@opencode/ai/providers/venice"
};
const protocols = (name) => ({
  "@ai-sdk/openai-compatible": `@opencode/ai/providers/${name}/chat`,
  "@ai-sdk/anthropic": `@opencode/ai/providers/${name}/messages`,
  "@ai-sdk/openai": `@opencode/ai/providers/${name}/responses`
});
const HOSTS = {
  alibaba: protocols("alibaba"),
  "alibaba-cn": protocols("alibaba"),
  "alibaba-coding-plan": protocols("alibaba"),
  "alibaba-coding-plan-cn": protocols("alibaba"),
  "alibaba-token-plan": protocols("alibaba"),
  "alibaba-token-plan-cn": protocols("alibaba"),
  baseten: { "@ai-sdk/openai-compatible": "@opencode/ai/providers/baseten" },
  "cloudflare-ai-gateway": {
    "@ai-sdk/anthropic": "@opencode/ai/providers/cloudflare-ai-gateway",
    "@ai-sdk/openai": "@opencode/ai/providers/cloudflare-ai-gateway",
    "@ai-sdk/openai-compatible": "@opencode/ai/providers/cloudflare-ai-gateway",
    "ai-gateway-provider": "@opencode/ai/providers/cloudflare-ai-gateway"
  },
  cohere: { "@ai-sdk/openai-compatible": "@opencode/ai/providers/cohere/chat" },
  "cloudflare-workers-ai": { "@ai-sdk/openai-compatible": "@opencode/ai/providers/cloudflare-workers-ai" },
  deepseek: { "@ai-sdk/openai-compatible": "@opencode/ai/providers/deepseek" },
  digitalocean: { "@ai-sdk/openai-compatible": "@opencode/ai/providers/digitalocean" },
  "fireworks-ai": { "@ai-sdk/openai-compatible": "@opencode/ai/providers/fireworks" },
  "google-vertex": {
    "@ai-sdk/openai-compatible": "@opencode/ai/providers/google-vertex/chat",
    "@ai-sdk/mistral": "@opencode/ai/providers/google-vertex/mistral"
  },
  "kimi-for-coding": protocols("moonshot"),
  meta: protocols("meta"),
  minimax: protocols("minimax"),
  "minimax-cn": protocols("minimax"),
  "minimax-coding-plan": protocols("minimax"),
  "minimax-cn-coding-plan": protocols("minimax"),
  moonshotai: protocols("moonshot"),
  "moonshotai-cn": protocols("moonshot"),
  zai: { "@ai-sdk/openai-compatible": "@opencode/ai/providers/zai/chat" },
  "zai-coding-plan": protocols("zai-coding-plan"),
  zhipuai: { "@ai-sdk/openai-compatible": "@opencode/ai/providers/zai/chat" },
  "zhipuai-coding-plan": protocols("zai-coding-plan")
};
function native(npm, context) {
  const hosts = Object.hasOwn(HOSTS, context.providerID) ? HOSTS[context.providerID] : void 0;
  const host = hosts && Object.hasOwn(hosts, npm) ? hosts[npm] : void 0;
  if (host) return host;
  if (npm === "@ai-sdk/amazon-bedrock/mantle") return mantle(context.modelID);
  if (npm === "@ai-sdk/azure" && azureChat(context)) return "@opencode/ai/providers/azure/chat";
  return Object.hasOwn(PACKAGES, npm) ? PACKAGES[npm] : void 0;
}
const azureChat = (context) => context.shape === "completions" || context.settings?.useCompletionUrls === true;
const mantle = (modelID) => {
  if (modelID === void 0) return "@opencode/ai/providers/amazon-bedrock/mantle";
  if (modelID.includes("anthropic.")) return "@opencode/ai/providers/amazon-bedrock/mantle/messages";
  return `@opencode/ai/providers/amazon-bedrock/mantle/${modelID.includes("gpt-oss") ? "chat" : "responses"}`;
};
const LEGACY_VERTEX = {
  "@opencode/ai/providers/google-vertex-chat": "@opencode/ai/providers/google-vertex/chat",
  "@opencode/ai/providers/google-vertex-responses": "@opencode/ai/providers/google-vertex/responses",
  "@opencode/ai/providers/google-vertex-interactions": "@opencode/ai/providers/google-vertex/interactions",
  "@opencode/ai/providers/google-vertex-mistral": "@opencode/ai/providers/google-vertex/mistral"
};
function resolve(specifier, context) {
  const npm = packageName(specifier);
  if (isAISDK(specifier) || Object.hasOwn(PACKAGES, npm) || Object.hasOwn(HOSTS, context.providerID) && Object.hasOwn(HOSTS[context.providerID], npm))
    return native(npm, context);
  if (npm === "@opencode/ai/providers/amazon-bedrock/mantle" || npm === "@opencode/ai/providers/amazon-bedrock-mantle")
    return mantle(context.modelID);
  if (Object.hasOwn(LEGACY_VERTEX, npm)) return LEGACY_VERTEX[npm];
  if ((npm === "@opencode/ai/providers/azure" || npm === "@opencode/ai/providers/azure/responses") && azureChat(context))
    return "@opencode/ai/providers/azure/chat";
  return context.builtins.has(npm) ? npm : void 0;
}
function options(replacement, modelID, settings) {
  const converse = replacement === "@opencode/ai/providers/amazon-bedrock" && modelID !== void 0;
  const kept = omit(settings, ["headers", "extraBody", "useCompletionUrls", ...OPENROUTER_KEYS]);
  const thinking = converse ? bedrockThinking(modelID, settings) : void 0;
  return {
    settings: {
      ...replacement.startsWith("@opencode/ai/providers/amazon-bedrock") ? bedrockSettings(kept, converse) : kept,
      ...thinking === void 0 ? {} : { thinking }
    },
    ...settings.headers === void 0 ? {} : { headers: settings.headers },
    ...settings.extraBody === void 0 ? {} : { body: settings.extraBody },
    ...converse ? bedrockRequest(modelID, settings) : {},
    ...replacement === "@opencode/ai/providers/openrouter" ? openRouterRequest(settings) : {}
  };
}
const BEDROCK_KEYS = [
  "bearerToken",
  "endpoint",
  "credentials",
  "credentialProvider",
  "accessKeyId",
  "secretAccessKey",
  "sessionToken"
];
const CONVERSE_KEYS = ["additionalModelRequestFields", "reasoningConfig", "anthropicBeta", "serviceTier"];
function bedrockSettings(settings, converse) {
  const region = settings.region ?? settings.credentials?.region;
  const credentials = settings.credentials ?? settings;
  const baseURL = settings.baseURL ?? settings.endpoint;
  return {
    ...omit(settings, converse ? [...BEDROCK_KEYS, ...CONVERSE_KEYS] : BEDROCK_KEYS),
    ...baseURL === void 0 ? {} : { baseURL: region === void 0 ? baseURL : baseURL.replaceAll("${AWS_REGION}", region) },
    ...settings.apiKey === void 0 && settings.bearerToken !== void 0 ? { apiKey: settings.bearerToken } : {},
    ...credentials.accessKeyId === void 0 || credentials.secretAccessKey === void 0 ? {} : {
      credentials: {
        ...region === void 0 ? {} : { region },
        accessKeyId: credentials.accessKeyId,
        secretAccessKey: credentials.secretAccessKey,
        ...credentials.sessionToken === void 0 ? {} : { sessionToken: credentials.sessionToken }
      }
    }
  };
}
function bedrockThinking(modelID, settings) {
  const reasoning = settings.reasoningConfig;
  if (!modelID?.includes("anthropic") || reasoning?.type !== "enabled" || reasoning.budgetTokens === void 0) return;
  return { type: "enabled", budgetTokens: reasoning.budgetTokens };
}
function bedrockRequest(modelID, settings) {
  const additional = settings.additionalModelRequestFields ?? {};
  const reasoning = settings.reasoningConfig;
  const anthropic = modelID?.includes("anthropic") ?? false;
  const openai = modelID?.includes("openai.") ?? false;
  const harmony = modelID?.includes("openai.gpt-oss") ?? false;
  const effort = reasoning?.maxReasoningEffort;
  const type = reasoning?.type;
  const budget = reasoning?.budgetTokens;
  const display = reasoning?.display;
  const betas = settings.anthropicBeta ?? [];
  const fields = mergeOverlay(additional, {
    ...betas.length > 0 ? { anthropic_beta: [...additional.anthropic_beta ?? [], ...betas] } : {},
    ...anthropic && type === "adaptive" ? { thinking: { type: "adaptive", ...display === void 0 ? {} : { display } } } : {},
    ...anthropic && effort !== void 0 ? { output_config: { ...additional.output_config, effort } } : {},
    ...!anthropic && openai && harmony && effort !== void 0 ? { reasoning_effort: effort } : {},
    ...!anthropic && openai && !harmony && effort !== void 0 ? { reasoning: { ...additional.reasoning, effort } } : {},
    ...!anthropic && !openai && effort !== void 0 ? {
      reasoningConfig: {
        ...type === void 0 || type === "adaptive" ? {} : { type },
        ...budget === void 0 ? {} : { budgetTokens: budget },
        maxReasoningEffort: effort
      }
    } : {}
  });
  const body = {
    ...fields && Object.keys(fields).length > 0 ? { additionalModelRequestFields: fields } : {},
    ...settings.serviceTier === void 0 ? {} : { serviceTier: { type: settings.serviceTier } }
  };
  return Object.keys(body).length === 0 ? {} : { body };
}
const OPENROUTER_KEYS = ["appName", "appUrl", "api_keys", "compatibility"];
function openRouterRequest(settings) {
  const headers = mergeHeaders(
    {
      ...settings.appName === void 0 ? {} : { "X-OpenRouter-Title": settings.appName },
      ...settings.appUrl === void 0 ? {} : { "HTTP-Referer": settings.appUrl },
      ...settings.api_keys === void 0 || Object.keys(settings.api_keys).length === 0 ? {} : { "X-Provider-API-Keys": JSON.stringify(settings.api_keys) }
    },
    settings.headers
  ) ?? {};
  return Object.keys(headers).length === 0 ? {} : { headers };
}
const lenient = (schema) => optional(UndefinedOr(schema).pipe(catchDecoding(() => succeed(some(void 0)))));
const Credentials = Struct({
  accessKeyId: String,
  secretAccessKey: String,
  sessionToken: lenient(String),
  region: lenient(String)
});
const Legacy = StructWithRest(
  Struct({
    apiKey: lenient(String),
    baseURL: lenient(String),
    headers: lenient(Record(String, String)),
    extraBody: lenient(Record(String, Unknown)),
    useCompletionUrls: lenient(Boolean),
    auth: lenient(Literals(["bearer", "sigv4"])),
    bearerToken: lenient(String),
    endpoint: lenient(String),
    region: lenient(String),
    credentials: lenient(Credentials),
    accessKeyId: lenient(String),
    secretAccessKey: lenient(String),
    sessionToken: lenient(String),
    anthropicBeta: lenient(ArraySchema(String)),
    serviceTier: lenient(String),
    reasoningConfig: lenient(
      Struct({
        type: lenient(String),
        display: lenient(String),
        maxReasoningEffort: lenient(String),
        budgetTokens: lenient(Number)
      })
    ),
    additionalModelRequestFields: lenient(
      StructWithRest(
        Struct({
          anthropic_beta: lenient(ArraySchema(String)),
          output_config: lenient(Record(String, Unknown)),
          reasoning: lenient(Record(String, Unknown))
        }),
        [Record(String, Unknown)]
      )
    ),
    appName: lenient(String),
    appUrl: lenient(String),
    api_keys: lenient(Record(String, String))
  }),
  [Record(String, Unknown)]
);
const decode = decodeUnknownSync(Legacy);

export { AISDK_PREFIX, aisdk, isAISDK, mergeHeaders, mergeOverlay, native, packageName, rewrite };
