import * as OpenAIChat from "./openai-chat.mjs";
import '../../../schema/src/tool.mjs';
import { Route } from '../route/client.mjs';
import { none } from '../route/auth.mjs';
import { path } from '../route/endpoint.mjs';
import { sseWithDone } from '../route/framing.mjs';
import { sseJson } from '../route/transport/http.mjs';
import '../route/transport/websocket.mjs';
import { make, jsonEvent } from '../route/protocol.mjs';
import '../schema/ids.mjs';
import { ReasoningEffort } from '../schema/options.mjs';
import '../schema/messages.mjs';
import { Usage } from '../schema/events.mjs';
import { AIError, InvalidProviderOutputError, ProviderInternalError, UnknownProviderError, AIErrorReason } from '../schema/errors.mjs';
import { classifyProviderFailure } from '../provider-error.mjs';
import { optionalNull, invalidRequest, flattenTools, optionalArray, acceptsAffinity, promptCacheKey, matchToolChoice, joinText, wrappedSystemUpdate, toolResultText, toolFileMedia, requireInlineMedia, mediaUrl, supportsContent, unsupportedContent, JsonObject, contentFilterCategory, eventError, sumTokens, subtractTokens, reportedBilling, totalTokens } from './shared.mjs';
import { placesMarkers, requestTTL } from '../cache-policy.mjs';
import { cacheControl, openAIRequestTTL } from './utils/cache.mjs';
import { resolveParallelToolCalls } from './open-responses.mjs';
import { ServiceTierSchema, TextVerbositySchema, resolve } from './utils/open-responses-options.mjs';
import { reasoningStart, reasoningEnd, start, finish, initial, reasoningDelta as reasoningDelta$1, textDelta } from './utils/lifecycle.mjs';
import { finishAll, empty, appendOrStart, isError } from './utils/tool-stream.mjs';
import { tools, grammar, description, close, toRaw, streamStart, streamDelta } from './openai-freeform.mjs';
import { StructWithRest, Record, Unknown, String, Struct, Array as ArraySchema, Number as Number$1, optional, Boolean as Boolean$1, Literal, Union, Literals, tag, NullOr, toTaggedUnion, decodeUnknownOption } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, fnUntraced, forEach, succeed, gen } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { encodeJson } from '../utils/json.mjs';
import { getOrUndefined, toArray } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const ADAPTER = "openai-chat";
const RESERVED_REASONING_FIELDS = /* @__PURE__ */ new Set(["role", "content", "refusal", "tool_calls"]);
const DEFAULT_BASE_URL = "https://api.openai.com/v1";
const PATH = "/chat/completions";
const OpenAIChatCacheControl = Struct({
  type: Literal("ephemeral"),
  ttl: optional(String)
});
const OpenAIChatTool = Union([
  Struct({
    type: tag("function"),
    function: Struct({
      name: String,
      description: String,
      parameters: JsonObject,
      strict: optional(Boolean$1)
    }),
    cache_control: optional(OpenAIChatCacheControl)
  }),
  Struct({
    type: tag("custom"),
    custom: Struct({
      name: String,
      description: String,
      format: Union([
        Struct({ type: tag("text") }),
        Struct({
          type: tag("grammar"),
          grammar: Struct({ syntax: Literals(["lark", "regex"]), definition: String })
        })
      ])
    }),
    cache_control: optional(OpenAIChatCacheControl)
  })
]);
const ExtraContent = Struct({
  google: Struct({ thought_signature: String })
});
const decodeExtraContent = (value) => getOrUndefined(decodeUnknownOption(ExtraContent)(value));
const OpenAIChatAssistantToolCall = Struct({
  id: String,
  type: tag("function"),
  function: Struct({
    name: String,
    arguments: String
  }),
  extra_content: optional(ExtraContent)
});
const OpenAIChatAssistantCustomToolCall = Struct({
  id: String,
  type: tag("custom"),
  custom: Struct({
    name: String,
    input: String
  })
});
const OpenRouterDetailFields = {
  id: optional(NullOr(String)),
  format: optional(String),
  index: optional(Number$1),
  signature: optional(NullOr(String))
};
const ReasoningDetail = Union([
  StructWithRest(
    Struct({
      type: Literal("reasoning.text"),
      text: optional(String),
      ...OpenRouterDetailFields
    }),
    [Record(String, Unknown)]
  ),
  StructWithRest(
    Struct({
      type: Literal("reasoning.summary"),
      summary: optional(String),
      ...OpenRouterDetailFields
    }),
    [Record(String, Unknown)]
  ),
  StructWithRest(
    Struct({ type: Literal("reasoning.encrypted"), data: String, ...OpenRouterDetailFields }),
    [Record(String, Unknown)]
  ),
  Struct({ type: Literal("summary"), summary: String, index: optional(Number$1) }),
  Struct({ type: Literal("encrypted"), encrypted: String, index: optional(Number$1) })
]);
const decodeReasoningDetail = decodeUnknownOption(ReasoningDetail);
const knownReasoningDetails = (details) => details.flatMap((detail) => toArray(decodeReasoningDetail(detail)));
const OpenAIChatTextContent = Struct({
  type: Literal("text"),
  text: String,
  cache_control: optional(OpenAIChatCacheControl)
});
const OpenAIChatUserContent = Union([
  OpenAIChatTextContent,
  Struct({
    type: Literal("image_url"),
    image_url: Struct({ url: String })
  }),
  Struct({
    type: Literal("video_url"),
    video_url: Struct({ url: String })
  }),
  Struct({
    type: Literal("file"),
    file: Struct({ filename: String, file_data: String })
  })
]);
const OpenAIChatMessage = Union([
  Struct({
    role: Literal("system"),
    content: Union([String, ArraySchema(OpenAIChatUserContent)])
  }),
  Struct({
    role: Literal("user"),
    content: Union([String, ArraySchema(OpenAIChatUserContent)])
  }),
  StructWithRest(
    Struct({
      role: Literal("assistant"),
      content: NullOr(Union([String, ArraySchema(OpenAIChatTextContent)])),
      tool_calls: optionalArray(Union([OpenAIChatAssistantToolCall, OpenAIChatAssistantCustomToolCall])),
      reasoning_content: optional(String),
      reasoning: optional(String),
      reasoning_text: optional(String),
      reasoning_details: optional(Unknown),
      reasoning_opaque: optional(String)
    }),
    [Record(String, Unknown)]
  ),
  Struct({
    role: Literal("tool"),
    tool_call_id: String,
    content: Union([String, ArraySchema(OpenAIChatTextContent)])
  })
]).pipe(toTaggedUnion("role"));
const OpenAIChatToolChoice = Union([
  Literals(["auto", "none", "required"]),
  Struct({
    type: tag("function"),
    function: Struct({ name: String })
  }),
  Struct({
    type: tag("custom"),
    custom: Struct({ name: String })
  })
]);
const bodyFields = {
  model: String,
  messages: ArraySchema(OpenAIChatMessage),
  tools: optionalArray(OpenAIChatTool),
  tool_choice: optional(OpenAIChatToolChoice),
  stream: Literal(true),
  stream_options: optional(Struct({ include_usage: Boolean$1 })),
  store: optional(Boolean$1),
  prompt_cache_key: optional(String),
  prompt_cache_retention: optional(String),
  prompt_cache_options: optional(Struct({ ttl: optional(String) })),
  reasoning_effort: optional(ReasoningEffort),
  verbosity: optional(TextVerbositySchema),
  service_tier: optional(ServiceTierSchema),
  parallel_tool_calls: optional(Boolean$1),
  metadata: optional(Record(String, String)),
  safety_identifier: optional(String),
  tool_stream: optional(Boolean$1),
  max_completion_tokens: optional(Number$1),
  max_tokens: optional(Number$1),
  temperature: optional(Number$1),
  top_p: optional(Number$1),
  frequency_penalty: optional(Number$1),
  presence_penalty: optional(Number$1),
  seed: optional(Number$1),
  stop: optionalArray(String)
};
const OpenAIChatBody = Struct(bodyFields);
const OpenAIChatUsage = StructWithRest(
  Struct({
    prompt_tokens: optionalNull(Number$1),
    completion_tokens: optionalNull(Number$1),
    total_tokens: optionalNull(Number$1),
    // Provider-specific cache accounting fields.
    cached_tokens: optionalNull(Number$1),
    prompt_cache_hit_tokens: optionalNull(Number$1),
    cache_read_input_tokens: optionalNull(Number$1),
    cache_created_input_tokens: optionalNull(Number$1),
    // GitHub Copilot reports reasoning at the top level instead of in `completion_tokens_details`.
    reasoning_tokens: optionalNull(Number$1),
    prompt_tokens_details: optionalNull(
      StructWithRest(
        Struct({
          cached_tokens: optionalNull(Number$1),
          cache_write_tokens: optionalNull(Number$1)
        }),
        [Record(String, Unknown)]
      )
    ),
    completion_tokens_details: optionalNull(
      StructWithRest(
        Struct({
          reasoning_tokens: optionalNull(Number$1),
          accepted_prediction_tokens: optionalNull(Number$1),
          rejected_prediction_tokens: optionalNull(Number$1)
        }),
        [Record(String, Unknown)]
      )
    )
  }),
  [Record(String, Unknown)]
);
const OpenAIChatToolCallDeltaFunction = Struct({
  name: optionalNull(String),
  arguments: optionalNull(String)
});
const OpenAIChatToolCallDelta = Struct({
  index: optionalNull(Number$1),
  id: optionalNull(String),
  function: optionalNull(OpenAIChatToolCallDeltaFunction),
  custom: optionalNull(Struct({ name: optionalNull(String), input: optionalNull(String) })),
  extra_content: optionalNull(Unknown)
});
const OpenAIChatDelta = StructWithRest(
  Struct({
    content: optionalNull(String),
    refusal: optionalNull(String),
    reasoning_content: optionalNull(String),
    reasoning: optionalNull(String),
    reasoning_text: optionalNull(String),
    reasoning_details: optionalNull(Unknown),
    // GitHub Copilot's opaque reasoning state, which must be replayed for multi-turn reasoning.
    reasoning_opaque: optionalNull(String),
    tool_calls: optionalNull(ArraySchema(OpenAIChatToolCallDelta))
  }),
  [Record(String, Unknown)]
);
const OpenAIChatChoice = StructWithRest(
  Struct({
    delta: optionalNull(OpenAIChatDelta),
    finish_reason: optionalNull(String),
    native_finish_reason: optionalNull(String),
    // Moonshot streams usage on `choice.usage` instead of top-level `usage`.
    usage: optionalNull(OpenAIChatUsage)
  }),
  [Record(String, Unknown)]
);
const OpenAIChatError = StructWithRest(
  Struct({
    code: optionalNull(Union([String, Number$1])),
    message: String
  }),
  [Record(String, Unknown)]
);
const OpenAIChatEvent = StructWithRest(
  Struct({
    choices: optionalNull(ArraySchema(OpenAIChatChoice)),
    usage: optionalNull(OpenAIChatUsage),
    error: optionalNull(OpenAIChatError)
  }),
  [Record(String, Unknown)]
);
const DONE = "[DONE]";
const OpenAIChatStreamEvent = Union([Literal(DONE), jsonEvent(OpenAIChatEvent)]);
const lowerTool = (tool, options, supportsStrictMode, custom) => {
  if (custom) {
    const grammar$1 = grammar(custom);
    return {
      type: "custom",
      custom: {
        name: tool.name,
        description: description(tool, custom),
        format: grammar$1 ? { type: "grammar", grammar: grammar$1 } : { type: "text" }
      },
      cache_control: options.cacheControl?.(tool.cache)
    };
  }
  return {
    type: "function",
    function: {
      name: tool.name,
      description: tool.description,
      parameters: tool.inputSchema,
      ...supportsStrictMode ? { strict: false } : {}
    },
    cache_control: options.cacheControl?.(tool.cache)
  };
};
const lowerToolChoice = (toolChoice, custom) => matchToolChoice("OpenAI Chat", toolChoice, {
  auto: () => "auto",
  none: () => "none",
  required: () => "required",
  tool: (name) => custom.has(name) ? { type: "custom", custom: { name } } : { type: "function", function: { name } }
});
const lowerToolCall = (part, options) => {
  const custom = options.custom.get(part.name);
  if (custom)
    return {
      id: options.toolCallID?.(part.id) ?? part.id,
      type: "custom",
      custom: {
        name: part.name,
        input: toRaw(custom, part.input, part.providerMetadata?.[options.providerMetadataKey]?.header)
      }
    };
  return {
    id: options.toolCallID?.(part.id) ?? part.id,
    type: "function",
    function: {
      name: part.name,
      arguments: encodeJson(part.input === void 0 ? {} : part.input)
    },
    extra_content: decodeExtraContent(part.providerMetadata?.[options.providerMetadataKey]?.extraContent)
  };
};
const lowerMedia = fnUntraced(function* (part) {
  if (part.media.mediaType.toLowerCase() === "application/pdf")
    return {
      type: "file",
      file: {
        filename: part.filename ?? "document.pdf",
        file_data: (yield* requireInlineMedia("OpenAI Chat", part.media)).dataUrl
      }
    };
  if (part.media.kind !== "image" && part.media.kind !== "video")
    return yield* invalidRequest(`OpenAI Chat does not support media type ${part.media.mediaType}`);
  const url = mediaUrl(part.media) ?? (yield* requireInlineMedia("OpenAI Chat", part.media)).dataUrl;
  if (part.media.kind === "video") return { type: "video_url", video_url: { url } };
  return { type: "image_url", image_url: { url } };
});
const reasoningField = (part, providerMetadataKey) => {
  const field = part.providerMetadata?.[providerMetadataKey]?.reasoningField;
  return typeof field === "string" ? field : void 0;
};
const reasoningDetails = (parts, providerMetadataKey) => {
  const observed = parts.flatMap((part) => {
    const details = part.providerMetadata?.[providerMetadataKey]?.reasoningDetails;
    return Array.isArray(details) ? details : [];
  });
  if (parts.some((part) => Array.isArray(part.providerMetadata?.[providerMetadataKey]?.reasoningDetails)))
    return knownReasoningDetails(observed).map(lowerReasoningDetail);
};
const lowerReasoningDetail = (detail) => {
  if (detail.type === "summary") return { type: detail.type, summary: detail.summary };
  if (detail.type === "encrypted") return { type: detail.type, encrypted: detail.encrypted };
  return detail;
};
const reasoningOpaque = (parts, providerMetadataKey) => parts.map((part) => part.providerMetadata?.[providerMetadataKey]?.reasoningOpaque).findLast((value) => typeof value === "string");
const isKimiDetail = (detail) => detail.type === "summary" || detail.type === "encrypted";
const lowerUserMessage = fnUntraced(function* (message, options) {
  const content = [];
  for (const part of message.content) {
    if (part.type === "text") {
      content.push({ type: "text", text: part.text, cache_control: options.cacheControl?.(part.cache) });
      continue;
    }
    if (part.type === "media") {
      content.push(yield* lowerMedia(part));
      continue;
    }
  }
  if (content.every((part) => part.type === "text" && part.cache_control === void 0))
    return {
      role: "user",
      content: content.map((part) => part.type === "text" ? part.text : "").join("")
    };
  return { role: "user", content };
});
const lowerAssistantMessage = fnUntraced(function* (message, configuredField, requireReasoning, options) {
  const content = [];
  const reasoning = [];
  const toolCalls = [];
  for (const part of message.content) {
    if (!supportsContent(part, ["text", "reasoning", "tool-call"]))
      return yield* unsupportedContent("OpenAI Chat", "assistant", ["text", "reasoning", "tool-call"]);
    if (part.type === "text") {
      content.push({ type: "text", text: part.text, cache_control: options.cacheControl?.(part.cache) });
      continue;
    }
    if (part.type === "reasoning") {
      reasoning.push(part);
      continue;
    }
    if (part.type === "tool-call") {
      toolCalls.push(lowerToolCall(part, options));
      continue;
    }
  }
  const text = reasoning.map((part) => part.text).join("");
  const details = reasoningDetails(reasoning, options.providerMetadataKey);
  const observedField = reasoning.map((part) => reasoningField(part, options.providerMetadataKey)).find((value) => value !== void 0);
  const fullyStructured = reasoning.every(
    (part) => Array.isArray(part.providerMetadata?.[options.providerMetadataKey]?.reasoningDetails)
  );
  const field = (() => {
    if (configuredField !== void 0 && (requireReasoning || reasoning.length > 0)) return configuredField;
    if (reasoning.length === 0) return requireReasoning ? "reasoning_content" : void 0;
    if (observedField !== void 0) return observedField;
    if (!fullyStructured || requireReasoning) return "reasoning_content";
    if (details?.some(isKimiDetail)) return "reasoning_content";
  })();
  const opaque = reasoningOpaque(reasoning, options.providerMetadataKey);
  const reasoningText = reasoning.length === 0 || opaque !== void 0 && text === "" ? requireReasoning ? "" : void 0 : text;
  const replaysStructured = configuredField === void 0 || configuredField === "reasoning_details";
  const result = {
    role: "assistant",
    content: (() => {
      if (content.some((part) => part.cache_control !== void 0)) return content;
      if (content.length === 0 && toolCalls.length > 0) return null;
      return content.map((part) => part.text).join("");
    })(),
    ...toolCalls.length > 0 ? { tool_calls: toolCalls } : {},
    ...details !== void 0 && replaysStructured ? { reasoning_details: details } : {},
    ...opaque !== void 0 && replaysStructured ? { reasoning_opaque: opaque } : {}
  };
  if (field === void 0 || reasoningText === void 0 || field === "reasoning_details") return result;
  return { ...result, [field]: reasoningText };
});
const lowerToolMessages = fnUntraced(function* (message, options) {
  const messages = [];
  const attachments = [];
  for (const part of message.content) {
    if (part.result.type !== "content") {
      messages.push(
        toolMessage(
          options.toolCallID?.(part.id) ?? part.id,
          toolResultText(part),
          options.cacheControl?.(part.cache)
        )
      );
      continue;
    }
    const content = part.result.value;
    const text = content.filter((item) => item.type === "text").map((item) => item.text);
    messages.push(
      toolMessage(options.toolCallID?.(part.id) ?? part.id, text.join("\n"), options.cacheControl?.(part.cache))
    );
    const files = content.filter((item) => item.type === "file");
    attachments.push(...yield* forEach(files, (item) => lowerMedia(toolFileMedia(item))));
  }
  return { messages, attachments };
});
const toolMessage = (toolCallID, text, cacheControl) => ({
  role: "tool",
  tool_call_id: toolCallID,
  content: cacheControl === void 0 ? text : [{ type: "text", text, cache_control: cacheControl }]
});
const lowerMessage = fnUntraced(function* (message, reasoningField2, requireReasoning, options) {
  if (message.role === "user") return [yield* lowerUserMessage(message, options)];
  const lowered = yield* lowerAssistantMessage(message, reasoningField2, requireReasoning, options);
  return [options.assistant?.(message, lowered) ?? lowered];
});
const lowerMessages = fnUntraced(function* (request, options) {
  const system = request.system.length === 0 ? [] : request.system.some((part) => part.cache !== void 0) && options.cacheControl !== void 0 ? [
    {
      role: "system",
      content: request.system.map((part) => ({
        type: "text",
        text: part.text,
        cache_control: options.cacheControl?.(part.cache)
      }))
    }
  ] : [{ role: "system", content: joinText(request.system) }];
  const messages = [...system];
  const modelID = request.model.id.toLowerCase();
  const requireReasoning = request.model.compatibility?.requireReasoning ?? (request.model.compatibility?.reasoningField !== void 0 || request.model.provider === "deepseek" || request.model.route.endpoint.baseURL?.toLowerCase().includes("deepseek.com") || modelID.includes("deepseek"));
  const reasoningField2 = request.model.compatibility?.reasoningField;
  const mistral = ["mistral", "devstral", "codestral", "pixtral", "mixtral"].some((family) => modelID.includes(family));
  const lowering = {
    ...options,
    providerMetadataKey: request.model.route.providerMetadataKey ?? request.model.provider,
    toolCallID: (id) => {
      if (mistral)
        return id.replace(/[^a-zA-Z0-9]/g, "").slice(0, 9).padEnd(9, "0");
      if (modelID.includes("claude")) return id.replace(/[^a-zA-Z0-9_-]/g, "_");
      if (request.model.provider === "openai" || request.model.provider === "azure" || modelID.startsWith("openai/"))
        return id.slice(0, 40);
      return id;
    }
  };
  const requireAssistantAfterTool = request.model.compatibility?.requireAssistantAfterTool ?? mistral;
  const bridgeTools = () => {
    if (requireAssistantAfterTool && messages.at(-1)?.role === "tool")
      messages.push({ role: "assistant", content: "Done." });
  };
  const pendingAttachments = [];
  const flushAttachments = () => {
    if (pendingAttachments.length === 0) return;
    bridgeTools();
    messages.push({ role: "user", content: pendingAttachments.splice(0) });
  };
  for (const message of request.messages) {
    if (message.role === "user") bridgeTools();
    if (message.role === "system") {
      const part = yield* wrappedSystemUpdate("OpenAI Chat", message);
      const cacheControl = options.cacheControl?.(part.cache);
      if (pendingAttachments.length > 0) {
        messages.push({
          role: "user",
          content: [...pendingAttachments.splice(0), { type: "text", text: part.text, cache_control: cacheControl }]
        });
        continue;
      }
      const previous = messages.at(-1);
      if (previous?.role === "user" && typeof previous.content === "string")
        messages[messages.length - 1] = cacheControl ? {
          role: "user",
          content: [
            { type: "text", text: previous.content },
            { type: "text", text: part.text, cache_control: cacheControl }
          ]
        } : { role: "user", content: `${previous.content}
${part.text}` };
      else if (previous?.role === "user" && Array.isArray(previous.content))
        messages[messages.length - 1] = {
          role: "user",
          content: [...previous.content, { type: "text", text: part.text, cache_control: cacheControl }]
        };
      else
        messages.push(
          cacheControl ? {
            role: "user",
            content: [{ type: "text", text: part.text, cache_control: cacheControl }]
          } : { role: "user", content: part.text }
        );
      continue;
    }
    if (message.role === "assistant" && message.content.every((part) => part.type === "text" && part.text.trim() === ""))
      continue;
    if (message.role === "tool") {
      const lowered = yield* lowerToolMessages(message, lowering);
      messages.push(...lowered.messages);
      pendingAttachments.push(...lowered.attachments);
      continue;
    }
    flushAttachments();
    messages.push(...yield* lowerMessage(message, reasoningField2, requireReasoning, lowering));
  }
  flushAttachments();
  return messages;
});
const hasToolHistory = (messages) => {
  for (const message of messages) {
    if (message.role === "tool") return true;
    if (message.role === "assistant" && message.content.some((part) => part.type === "tool-call")) return true;
  }
  return false;
};
const detectMaxTokensField = (provider, baseURL) => {
  const p = provider.toLowerCase();
  const url = (baseURL ?? "").toLowerCase();
  if (p === "deepseek" || url.includes("deepseek.com") || p === "moonshotai" || url.includes("api.moonshot.ai") || p === "togetherai" || url.includes("api.together.") || p === "zai" || p === "zai-coding-plan" || p === "zhipuai" || p === "zhipuai-coding-plan" || url.includes("api.z.ai") || url.includes("open.bigmodel.cn") || p === "nvidia" || url.includes("integrate.api.nvidia.com") || p === "cerebras" || url.includes("cerebras.ai") || url.includes("llm.chutes.ai") || p === "chutes" || p === "cloudflare-ai-gateway" || url.includes("gateway.ai.cloudflare.com") || p === "cloudflare-workers-ai" || url.includes("api.cloudflare.com"))
    return "max_tokens";
  return "max_completion_tokens";
};
const detectSupportsStore = (provider, baseURL) => {
  const p = provider.toLowerCase();
  const url = (baseURL ?? "").toLowerCase();
  return p === "openai" || p === "azure" || url.includes("api.openai.com") || url.includes(".openai.azure.com") || url.includes(".cognitiveservices.azure.com") || url.includes(".services.ai.azure.com");
};
const detectSupportsStrictMode = (provider, baseURL) => {
  const p = provider.toLowerCase();
  const url = (baseURL ?? "").toLowerCase();
  const isMoonshot = p === "moonshotai" || p === "moonshotai-cn" || url.includes("api.moonshot.");
  const isTogether = p === "togetherai" || p === "together" || url.includes("api.together.");
  const isCloudflareAiGateway = p === "cloudflare-ai-gateway" || url.includes("gateway.ai.cloudflare.com");
  const isNvidia = p === "nvidia" || url.includes("integrate.api.nvidia.com");
  return !isMoonshot && !isTogether && !isCloudflareAiGateway && !isNvidia;
};
const detectZaiToolStream = (provider, baseURL, modelID) => {
  const p = provider.toLowerCase();
  const url = (baseURL ?? "").toLowerCase();
  const isZai = p === "zai" || p === "zai-coding-plan" || p === "zhipuai" || p === "zhipuai-coding-plan" || url.includes("api.z.ai") || url.includes("open.bigmodel.cn");
  if (!isZai) return false;
  const id = modelID.toLowerCase();
  if (id === "glm-4.5" || id === "glm-4.5-air" || id === "glm-4.5-flash" || id === "glm-4.5v") return false;
  return true;
};
const lowerOptions = (request, supportsStore, hasActiveTools) => {
  const options = resolve(request);
  const parallelToolCalls = hasActiveTools ? resolveParallelToolCalls(request, options) : void 0;
  const cacheKey = acceptsAffinity(request.model) ?? false ? promptCacheKey(request) : void 0;
  return {
    ...supportsStore ? { store: options.store ?? false } : {},
    ...cacheKey ? { prompt_cache_key: cacheKey } : {},
    // Inline markers carry the lifetime when the policy places them.
    ...placesMarkers(request) ? {} : openAIRequestTTL(requestTTL(request)),
    ...options.reasoningEffort ? { reasoning_effort: options.reasoningEffort } : {},
    ...options.textVerbosity ? { verbosity: options.textVerbosity } : {},
    ...options.serviceTier ? { service_tier: options.serviceTier } : {},
    ...parallelToolCalls !== void 0 ? { parallel_tool_calls: parallelToolCalls } : {},
    ...options.metadata ? { metadata: options.metadata } : {},
    ...options.safetyIdentifier ? { safety_identifier: options.safetyIdentifier } : {}
  };
};
const fromRequest = fn("OpenAIChat.fromRequest")(function* (request, options = {}) {
  const reasoningField2 = request.model.compatibility?.reasoningField;
  if (reasoningField2 && RESERVED_REASONING_FIELDS.has(reasoningField2))
    return yield* invalidRequest(
      `OpenAI Chat reasoning field conflicts with reserved field ${reasoningField2}`
    );
  const definitions = flattenTools(request.tools);
  const provider = request.model.provider;
  const baseURL = request.model.route.endpoint.baseURL;
  const detectedMaxTokensField = detectMaxTokensField(provider, baseURL);
  const maxTokensField = request.model.compatibility?.maxTokensField ?? detectedMaxTokensField;
  const supportsStore = request.model.capabilities?.store ?? detectSupportsStore(provider, baseURL);
  const supportsStrictMode = request.model.capabilities?.tools?.strict ?? detectSupportsStrictMode(provider, baseURL);
  const zaiToolStream = request.model.compatibility?.zaiToolStream ?? detectZaiToolStream(provider, baseURL, request.model.id);
  const hasHistory = hasToolHistory(request.messages);
  const hasActiveTools = definitions.length > 0;
  const custom = tools(request);
  const lowering = { ...options, cacheControl: options.cacheControl ?? declaredCacheControl(request), custom };
  return {
    model: request.model.id,
    messages: yield* lowerMessages(request, lowering),
    tools: definitions.length === 0 ? hasHistory ? [] : void 0 : definitions.map((tool) => lowerTool(tool, lowering, supportsStrictMode, custom.get(tool.name))),
    tool_choice: hasActiveTools && request.toolChoice ? yield* lowerToolChoice(request.toolChoice, custom) : void 0,
    stream: true,
    ...request.model.capabilities?.streamUsage ?? true ? { stream_options: { include_usage: true } } : {},
    ...zaiToolStream && hasActiveTools ? { tool_stream: true } : {},
    ...maxTokensField === "max_completion_tokens" ? { max_completion_tokens: request.maxTokens } : { max_tokens: request.maxTokens },
    temperature: request.temperature,
    top_p: request.topP,
    frequency_penalty: request.frequencyPenalty,
    presence_penalty: request.presencePenalty,
    seed: request.seed,
    stop: request.stop,
    ...lowerOptions(request, supportsStore, hasActiveTools)
  };
});
const declaredCacheControl = (request) => request.model.compatibility?.cacheFormat === void 0 ? void 0 : cacheControl();
const mapFinishReason = fnUntraced(function* (event, reason) {
  switch (reason) {
    case "error":
      return yield* new AIError({
        reason: new UnknownProviderError({
          message: "Provider reported an error (finish_reason: error)",
          body: encodeJson(event)
        })
      });
    case "network_error":
      return yield* new AIError({
        reason: new ProviderInternalError({
          message: "Provider reported a network error (finish_reason: network_error)",
          body: encodeJson(event)
        })
      });
    case "stop":
    case "end":
      return "stop";
    case "length":
    // Z.AI stops with this when the prompt plus the generated output fill the context window.
    case "model_context_window_exceeded":
      return "length";
    case "content_filter":
    // Z.AI ends a response its safety review blocked with "sensitive".
    case "sensitive":
      return "content-filter";
    case "function_call":
    case "tool_calls":
      return "tool-calls";
    default:
      return "unknown";
  }
});
const mapUsage = (usage, providerMetadataKey, frame) => {
  if (!usage) return void 0;
  const input = usage.prompt_tokens ?? void 0;
  const completion = usage.completion_tokens ?? void 0;
  const cached = usage.prompt_tokens_details?.cached_tokens ?? usage.prompt_cache_hit_tokens ?? usage.cached_tokens ?? usage.cache_read_input_tokens ?? void 0;
  const cacheWrite = usage.prompt_tokens_details?.cache_write_tokens ?? usage.cache_created_input_tokens ?? void 0;
  const reasoning = usage.completion_tokens_details?.reasoning_tokens ?? usage.reasoning_tokens ?? void 0;
  const output = completion !== void 0 && reasoning !== void 0 && usage.total_tokens === sumTokens(input, completion, reasoning) ? completion + reasoning : completion;
  const nonCached = subtractTokens(input, sumTokens(cached, cacheWrite));
  return new Usage({
    inputTokens: input,
    outputTokens: output,
    nonCachedInputTokens: nonCached,
    cacheReadInputTokens: cached,
    cacheWriteInputTokens: cacheWrite,
    reasoningTokens: reasoning,
    totalTokens: totalTokens(input, output, usage.total_tokens ?? void 0),
    ...reportedBilling(usage, frame),
    providerMetadata: { [providerMetadataKey]: usage }
  });
};
const toolIndexByID = (tools, pendingTools, id) => {
  if (!id) return void 0;
  const entry = Object.entries({ ...pendingTools, ...tools }).find(([, tool]) => tool?.id === id);
  return entry ? Number(entry[0]) : void 0;
};
const reasoningDelta = (delta, configuredField) => {
  if (!delta) return void 0;
  const fields = /* @__PURE__ */ new Set([configuredField, "reasoning_content", "reasoning", "reasoning_text"]);
  for (const field of fields) {
    if (field === void 0) continue;
    const text = delta[field];
    if (typeof text === "string" && text.length > 0) return { field, text };
  }
  return void 0;
};
const detailText = (details, hideKimiSummary) => {
  const text = details.flatMap((detail) => {
    if (detail.type === "reasoning.text") return detail.text ? [detail.text] : [];
    if (detail.type === "reasoning.summary") return detail.summary ? [detail.summary] : [];
    if (detail.type === "summary") return detail.summary && !hideKimiSummary ? [detail.summary] : [];
    return [];
  });
  if (text.length > 0) return text.join("");
};
const appendReasoningDetails = (result, details) => {
  for (const detail of details) {
    const previous = result.at(-1);
    const merged = previous === void 0 ? void 0 : mergeReasoningDetails(previous, detail);
    if (merged === void 0) {
      result.push(detail);
      continue;
    }
    result[result.length - 1] = merged;
  }
};
const mergeReasoningDetails = (previous, detail) => {
  if (conflictingReasoningDetails(previous, detail)) return void 0;
  if (previous.type === "reasoning.text" && detail.type === "reasoning.text")
    return {
      ...previous,
      ...detail,
      text: `${previous.text ?? ""}${detail.text ?? ""}`,
      ...mergeDetailIdentity(previous, detail)
    };
  if (previous.type === "reasoning.summary" && detail.type === "reasoning.summary")
    return {
      ...previous,
      ...detail,
      summary: `${previous.summary ?? ""}${detail.summary ?? ""}`,
      ...mergeDetailIdentity(previous, detail)
    };
  if (previous.type === "summary" && detail.type === "summary")
    return { ...previous, ...detail, summary: previous.summary + detail.summary };
};
const mergeDetailIdentity = (previous, current) => {
  const signature = mergeDetailValue(previous.signature, current.signature);
  const format = mergeDetailValue(previous.format, current.format);
  return {
    ...signature === void 0 ? {} : { signature },
    ...format === void 0 ? {} : { format }
  };
};
const mergeDetailValue = (previous, current) => previous || current || (previous !== void 0 ? previous : current);
const conflictingReasoningDetails = (previous, current) => conflictingDetailValue(previous.id, current.id) || conflictingDetailValue(previous.index, current.index) || conflictingDetailValue(previous.format, current.format) || Boolean(previous.signature) && Boolean(current.signature) && previous.signature !== current.signature;
const conflictingDetailValue = (previous, current) => previous !== void 0 && previous !== null && current !== void 0 && current !== null && previous !== current;
const reasoningMetadata = (providerMetadataKey, field, details, opaque) => ({
  [providerMetadataKey]: {
    ...field ? { reasoningField: field } : {},
    ...details ? { reasoningDetails: details } : {},
    ...opaque ? { reasoningOpaque: opaque } : {}
  }
});
const step = (state, event) => gen(function* () {
  if (event.error) {
    const body = encodeJson(event);
    return yield* new AIError({
      reason: classifyProviderFailure({
        message: event.error.message,
        status: typeof event.error.code === "number" ? event.error.code : void 0,
        rawBody: body
      })
    });
  }
  const events = [];
  const choice = event.choices?.[0];
  const usage = mapUsage(event.usage, state.providerMetadataKey, event) ?? mapUsage(choice?.usage, state.providerMetadataKey, event) ?? state.usage;
  const rawFinishReason = choice?.finish_reason;
  const finish = rawFinishReason ? {
    reason: yield* mapFinishReason(event, rawFinishReason),
    raw: choice?.native_finish_reason ?? rawFinishReason,
    ...rawFinishReason === "content_filter" ? {
      detail: contentFilterCategory(
        choice?.delta?.copilot_annotations,
        choice?.content_filter_results
      )
    } : {}
  } : state.finish;
  const delta = choice?.delta;
  const toolDeltas = delta?.tool_calls ?? [];
  let tools = state.tools;
  let pendingTools = state.pendingTools;
  let customCalls = state.customCalls;
  let latestToolIndex = state.latestToolIndex;
  let nextToolIndex = state.nextToolIndex;
  let lifecycle = state.lifecycle;
  const reasoning = reasoningDelta(delta, state.reasoningField);
  if (state.finish !== void 0 && toolDeltas.some(
    (tool) => Boolean(tool.id) || Boolean(tool.function?.name) || Boolean(tool.function?.arguments) || Boolean(tool.custom?.input)
  ))
    return yield* eventError(
      ADAPTER,
      "OpenAI Chat received content after the finish reason",
      encodeJson(event)
    );
  const reasoningField2 = state.reasoningField ?? reasoning?.field;
  const reasoningTextObserved = state.reasoningTextObserved || reasoning !== void 0;
  const detailDelta = Array.isArray(delta?.reasoning_details) ? knownReasoningDetails(delta.reasoning_details) : void 0;
  if (detailDelta !== void 0) appendReasoningDetails(state.reasoningDetails, detailDelta);
  const reasoningDetailsObserved = state.reasoningDetailsObserved || detailDelta !== void 0;
  const reasoningOpaque2 = delta?.reasoning_opaque || state.reasoningOpaque;
  const deltaMetadata = reasoningMetadata(state.providerMetadataKey, reasoningField2);
  const text = detailDelta?.length ? detailText(detailDelta, reasoningTextObserved) ?? reasoning?.text : reasoning?.text;
  if (text !== void 0) lifecycle = reasoningDelta$1(lifecycle, events, "reasoning-0", text, deltaMetadata);
  else if ((reasoningDetailsObserved || reasoningOpaque2 !== void 0) && !lifecycle.reasoning.has("reasoning-0") && (Boolean(delta?.content) || Boolean(delta?.refusal) || toolDeltas.length > 0))
    lifecycle = reasoningStart(lifecycle, events, "reasoning-0", deltaMetadata);
  const reasoningEmitted = state.reasoningEmitted || lifecycle.reasoning.has("reasoning-0");
  if (delta?.content) lifecycle = textDelta(lifecycle, events, "text-0", delta.content);
  if (delta?.refusal) lifecycle = textDelta(lifecycle, events, "text-0", delta.refusal);
  for (const [position, tool] of toolDeltas.entries()) {
    const matched = toolIndexByID(tools, pendingTools, tool.id || void 0);
    const fallback = toolDeltas.length > 1 ? position : latestToolIndex ?? position;
    const fallbackTool = tools[fallback] ?? pendingTools[fallback];
    const index = tool.index ?? matched ?? (tool.id && fallbackTool?.id && fallbackTool.id !== tool.id ? nextToolIndex : fallback);
    const current = tools[index];
    const pending = pendingTools[index];
    const id = current?.id ?? pending?.id ?? (tool.id || void 0);
    const name = current?.name ?? pending?.name ?? (tool.function?.name || tool.custom?.name || void 0);
    const opening = Boolean(tool.custom) && !customCalls.has(index);
    if (opening) customCalls = /* @__PURE__ */ new Set([...customCalls, index]);
    const raw = tool.custom?.input ?? "";
    const fragment = tool.custom ? opening ? streamStart(state.custom.get(name ?? ""), raw) : streamDelta(raw) : tool.function?.arguments ?? "";
    const text2 = `${pending?.input ?? ""}${fragment}`;
    const extraContent = pending?.extraContent ?? decodeExtraContent(tool.extra_content);
    latestToolIndex = index;
    nextToolIndex = Math.max(nextToolIndex, index + 1);
    if (!current && (!id || !name)) {
      pendingTools = {
        ...pendingTools,
        [index]: { id: id || void 0, name: name || void 0, input: text2, extraContent }
      };
      continue;
    }
    if (pending) {
      pendingTools = { ...pendingTools };
      delete pendingTools[index];
    }
    const result = appendOrStart(
      ADAPTER,
      tools,
      index,
      {
        id: id || void 0,
        name: name || void 0,
        text: text2,
        providerMetadata: extraContent && { [state.providerMetadataKey]: { extraContent } }
      },
      "OpenAI Chat tool call delta is missing id or name"
    );
    if (isError(result))
      return yield* new AIError({
        reason: AIErrorReason.make({
          ...result.reason,
          message: result.message,
          cause: result.reason.cause,
          body: encodeJson(event)
        })
      });
    tools = result.tools;
    if (result.events.length) lifecycle = start(lifecycle);
    events.push(...result.events);
  }
  const incompleteTools = finish?.reason === "content-filter" || finish?.reason === "length";
  if (finish !== void 0 && !incompleteTools && state.finish === void 0 && Object.keys(pendingTools).length)
    return yield* eventError(
      ADAPTER,
      "OpenAI Chat tool call delta is missing id or name",
      encodeJson(event)
    );
  const finished = finish !== void 0 && !incompleteTools && state.finish === void 0 && Object.keys(tools).length > 0 ? yield* finishTools(state, tools, customCalls) : void 0;
  return [
    {
      providerMetadataKey: state.providerMetadataKey,
      tools: finished?.tools ?? tools,
      custom: state.custom,
      customCalls,
      pendingTools,
      toolCallEvents: finished?.events ?? state.toolCallEvents,
      usage,
      finish: state.finish ?? finish,
      lifecycle,
      reasoningField: reasoningField2,
      reasoningTextObserved,
      reasoningDetails: state.reasoningDetails,
      reasoningDetailsObserved,
      reasoningOpaque: reasoningOpaque2,
      reasoningEmitted,
      latestToolIndex,
      nextToolIndex,
      requireFinishReason: state.requireFinishReason
    },
    events
  ];
});
const finishTools = fnUntraced(function* (state, tools, customCalls) {
  const closed = close(tools, customCalls, state.custom, state.providerMetadataKey);
  const finished = yield* finishAll(ADAPTER, closed.tools);
  return { tools: finished.tools, events: [...closed.events, ...finished.events] };
});
const finishEvents = fnUntraced(function* (state) {
  if (state.finish === void 0 && state.requireFinishReason)
    return yield* new AIError({
      reason: new InvalidProviderOutputError({
        message: "OpenAI Chat stream ended without finish_reason",
        classification: "incomplete-stream",
        route: ADAPTER
      })
    });
  const events = [];
  const toolCallEvents = state.finish === void 0 && Object.keys(state.tools).length > 0 ? (yield* finishTools(state, state.tools, state.customCalls)).events : state.toolCallEvents;
  const hasToolCalls = toolCallEvents.length > 0;
  const finish$1 = state.finish ? { ...state.finish, reason: state.finish.reason === "stop" && hasToolCalls ? "tool-calls" : state.finish.reason } : { reason: hasToolCalls ? "tool-calls" : "stop" };
  const metadata = reasoningMetadata(
    state.providerMetadataKey,
    state.reasoningField,
    state.reasoningDetailsObserved ? [...state.reasoningDetails] : void 0,
    state.reasoningOpaque
  );
  const started = (state.reasoningDetailsObserved || state.reasoningOpaque !== void 0) && !state.reasoningEmitted ? reasoningStart(
    state.lifecycle,
    events,
    "reasoning-0",
    reasoningMetadata(state.providerMetadataKey, state.reasoningField)
  ) : state.lifecycle;
  const ended = reasoningEnd(started, events, "reasoning-0", metadata);
  const lifecycle = toolCallEvents.length ? start(ended) : ended;
  events.push(...toolCallEvents);
  finish(lifecycle, events, { ...finish$1, usage: state.usage });
  return events;
});
const protocol = make({
  id: ADAPTER,
  body: {
    schema: OpenAIChatBody,
    from: fromRequest
  },
  stream: {
    event: OpenAIChatStreamEvent,
    initial: (request) => ({
      providerMetadataKey: request.model.route.providerMetadataKey ?? request.model.provider,
      tools: empty(),
      custom: tools(request),
      customCalls: /* @__PURE__ */ new Set(),
      pendingTools: {},
      toolCallEvents: [],
      lifecycle: initial(),
      reasoningField: request.model.compatibility?.reasoningField,
      reasoningTextObserved: false,
      reasoningDetails: [],
      reasoningDetailsObserved: false,
      reasoningEmitted: false,
      nextToolIndex: 0,
      requireFinishReason: request.model.compatibility?.requireFinishReason ?? true
    }),
    step: (state, event) => event === DONE ? succeed([state, []]) : step(state, event),
    terminal: (event) => event === DONE,
    onHalt: finishEvents
  }
});
const framing = sseWithDone;
const httpTransport = sseJson.with().with({ framing });
const route = Route.make({
  id: ADAPTER,
  provider: "openai",
  providerMetadataKey: "openai",
  protocol,
  endpoint: path(PATH, { baseURL: DEFAULT_BASE_URL }),
  auth: none,
  transport: httpTransport
});

export { DEFAULT_BASE_URL, OpenAIChatAssistantCustomToolCall, OpenAIChatAssistantToolCall, OpenAIChatChoice, OpenAIChatDelta, OpenAIChatEvent, OpenAIChatMessage, OpenAIChatToolCallDelta, OpenAIChatUsage, PATH, bodyFields, finishEvents, framing, fromRequest, httpTransport, protocol, route };
