import * as AnthropicMessages from "./anthropic-messages.mjs";
import { Buffer } from 'node:buffer';
import '../../../schema/src/tool.mjs';
import { Route } from '../route/client.mjs';
import { none } from '../route/auth.mjs';
import { path } from '../route/endpoint.mjs';
import { sseEvents } from '../route/framing.mjs';
import { make, jsonEvent } from '../route/protocol.mjs';
import { httpJson } from '../route/transport/http.mjs';
import '../route/transport/websocket.mjs';
import '../schema/ids.mjs';
import { CacheTTL, mergeJsonRecords } from '../schema/options.mjs';
import '../schema/messages.mjs';
import { LLMEvent, Usage } from '../schema/events.mjs';
import { AIError } from '../schema/errors.mjs';
import { optionalArray, knownString, optionalNull, JsonObject, validateWith, withUntypedFrames, mediaReference, mediaUrl, requireInlineMedia, toolFileMedia, toolResultText, systemUpdateText, wrappedSystemUpdate, flattenTools, eventError, invalidRequest, matchToolChoice, fitThinkingBudget, sumTokens, reportedBilling, totalTokens } from './shared.mjs';
import { classifyProviderFailure } from '../provider-error.mjs';
import { effortUpdate, resolveEffortUpdates } from '../effort-updates.mjs';
import { toolsUpdate, addsTools } from '../tool-updates.mjs';
import { warnDropped, take, newBreakpoints } from './utils/cache.mjs';
import { THINKING_BINDING_BETA, claudeVersion, supportsThinkingBlockBinding } from './utils/claude-model.mjs';
import { textDelta, reasoningDelta, start, reasoningEnd, textEnd, finish as finish$1, initial, textStart, reasoningStart } from './utils/lifecycle.mjs';
import { appendExisting, isError, finish, finishAll, empty, start as start$1 } from './utils/tool-stream.mjs';
import { fromInput } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/Headers.mjs';
import { Struct, Number, String as String$1, optional, NullOr, Literal, Array as ArraySchema, Boolean as Boolean$1, is, Union, tag, Literals, toTaggedUnion, Int, isGreaterThanOrEqualTo, Unknown, decodeTo, decodeUnknownEffect, StructWithRest, Record, decodeUnknownOption } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { passthrough, transform } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/SchemaGetter.mjs';
import { fnUntraced, map, forEach, fn, succeed, fail } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { isNone } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { isRecord } from '../utils/record.mjs';
import { encodeJson } from '../utils/json.mjs';

const ADAPTER = "anthropic-messages";
const DEFAULT_BASE_URL = "https://api.anthropic.com/v1";
const PATH = "/messages";
const DEFAULT_MAX_TOKENS = 32e3;
const MIN_THINKING_BUDGET = 1024;
const DEFAULT_EFFORT = "high";
const SSE_EVENTS = /* @__PURE__ */ new Set([
  "message",
  "message_start",
  "message_delta",
  "message_stop",
  "content_block_start",
  "content_block_delta",
  "content_block_stop",
  "ping",
  "error"
]);
const framing = sseEvents(SSE_EVENTS);
const ContextManagement = Struct({
  edits: ArraySchema(
    Struct({
      type: Literal("compact_20260112"),
      trigger: optional(
        Struct({
          type: Literal("input_tokens"),
          value: Int.check(isGreaterThanOrEqualTo(5e4))
        })
      ),
      pauseAfterCompaction: optional(Boolean$1),
      instructions: optional(String$1)
    })
  )
});
const AnthropicCacheControl = Struct({
  type: tag("ephemeral"),
  ttl: optional(CacheTTL)
});
const AnthropicServiceTier = knownString();
const AnthropicSpeed = knownString();
const AnthropicTextBlock = Struct({
  type: tag("text"),
  text: String$1,
  cache_control: optional(AnthropicCacheControl)
});
const AnthropicBase64ImageSource = Struct({
  type: tag("base64"),
  media_type: String$1,
  data: String$1
});
const AnthropicURLImageSource = Struct({ type: tag("url"), url: String$1 });
const AnthropicFileImageSource = Struct({ type: tag("file"), file_id: String$1 });
const AnthropicImageSource = Union([
  AnthropicBase64ImageSource,
  AnthropicURLImageSource,
  AnthropicFileImageSource
]);
const AnthropicImageTransformations = Struct({
  oversized_image: optional(Literals(["downsize", "error"]))
});
const AnthropicImageBlock = Struct({
  type: tag("image"),
  source: AnthropicImageSource,
  cache_control: optional(AnthropicCacheControl),
  transformations: optional(AnthropicImageTransformations)
});
const AnthropicVideoBlock = Struct({
  type: tag("video"),
  source: AnthropicImageSource,
  cache_control: optional(AnthropicCacheControl)
});
const AnthropicBase64PDFSource = Struct({
  type: tag("base64"),
  media_type: Literal("application/pdf"),
  data: String$1
});
const AnthropicPlainTextSource = Struct({
  type: tag("text"),
  media_type: Literal("text/plain"),
  data: String$1
});
const AnthropicURLPDFSource = Struct({ type: tag("url"), url: String$1 });
const AnthropicFileDocumentSource = Struct({ type: tag("file"), file_id: String$1 });
const AnthropicDocumentSource = Union([
  AnthropicBase64PDFSource,
  AnthropicPlainTextSource,
  AnthropicURLPDFSource,
  AnthropicFileDocumentSource
]);
const AnthropicDocumentBlock = Struct({
  type: tag("document"),
  source: AnthropicDocumentSource,
  cache_control: optional(AnthropicCacheControl),
  title: optional(String$1),
  context: optional(String$1),
  citations: optional(Struct({ enabled: Boolean$1 }))
});
const AnthropicThinkingBlock = Struct({
  type: tag("thinking"),
  thinking: String$1,
  signature: String$1,
  cache_control: optional(AnthropicCacheControl)
});
const AnthropicRedactedThinkingBlock = Struct({
  type: tag("redacted_thinking"),
  data: String$1,
  cache_control: optional(AnthropicCacheControl)
});
const AnthropicToolUseBlock = Struct({
  type: tag("tool_use"),
  id: String$1,
  name: String$1,
  input: Unknown,
  cache_control: optional(AnthropicCacheControl)
});
const AnthropicServerToolUseBlock = Struct({
  type: tag("server_tool_use"),
  id: String$1,
  name: String$1,
  input: Unknown,
  cache_control: optional(AnthropicCacheControl)
});
const AnthropicServerToolResultType = Literals([
  "web_search_tool_result",
  "code_execution_tool_result",
  "web_fetch_tool_result"
]);
const AnthropicServerToolResultBlock = Struct({
  type: AnthropicServerToolResultType,
  tool_use_id: String$1,
  content: Unknown,
  cache_control: optional(AnthropicCacheControl)
});
const AnthropicToolResultContent = Union([
  AnthropicTextBlock,
  AnthropicImageBlock,
  AnthropicDocumentBlock,
  AnthropicVideoBlock
]);
const AnthropicToolResultBlock = Struct({
  type: tag("tool_result"),
  tool_use_id: String$1,
  content: Union([String$1, ArraySchema(AnthropicToolResultContent)]),
  is_error: optional(Boolean$1),
  cache_control: optional(AnthropicCacheControl)
});
const AnthropicUserBlock = Union([
  AnthropicTextBlock,
  AnthropicImageBlock,
  AnthropicDocumentBlock,
  AnthropicVideoBlock,
  AnthropicToolResultBlock
]);
const AnthropicCompactionBlock = Struct({
  type: Literal("compaction"),
  content: NullOr(String$1)
});
const AnthropicAssistantBlock = Union([
  AnthropicCompactionBlock,
  AnthropicTextBlock,
  AnthropicThinkingBlock,
  AnthropicRedactedThinkingBlock,
  AnthropicToolUseBlock,
  AnthropicServerToolUseBlock,
  AnthropicServerToolResultBlock
]);
const AnthropicTool = Struct({
  name: String$1,
  description: String$1,
  input_schema: JsonObject,
  cache_control: optional(AnthropicCacheControl)
});
const AnthropicToolAdditionBlock = Struct({
  type: tag("tool_addition"),
  tool: Struct({ type: tag("tool_definition"), definition: AnthropicTool })
});
const AnthropicToolRemovalBlock = Struct({
  type: tag("tool_removal"),
  tool: Struct({ type: tag("tool_reference"), name: String$1 })
});
const AnthropicMessage = Union([
  Struct({ role: Literal("user"), content: ArraySchema(AnthropicUserBlock) }),
  Struct({ role: Literal("assistant"), content: ArraySchema(AnthropicAssistantBlock) }),
  Struct({
    role: Literal("system"),
    content: ArraySchema(Union([AnthropicTextBlock, AnthropicToolAdditionBlock, AnthropicToolRemovalBlock])),
    output_config: optional(Struct({ effort: String$1 }))
  })
]).pipe(toTaggedUnion("role"));
const AnthropicToolChoice = Union([
  Struct({
    type: Literals(["auto", "any", "none"]),
    disable_parallel_tool_use: optional(Boolean$1)
  }),
  Struct({
    type: tag("tool"),
    name: String$1,
    disable_parallel_tool_use: optional(Boolean$1)
  })
]);
const AnthropicThinkingBlockBinding = Struct({
  prefix_mismatch_behavior: optional(knownString())
});
const AnthropicThinkingFields = {
  display: optional(knownString()),
  block_binding: optional(AnthropicThinkingBlockBinding)
};
const AnthropicThinkingEnabled = Struct({
  type: tag("enabled"),
  budget_tokens: Number,
  ...AnthropicThinkingFields
});
const AnthropicThinkingAdaptive = Struct({ type: tag("adaptive"), ...AnthropicThinkingFields });
const AnthropicThinkingDisabled = Struct({ type: Literals(["disabled", "between_tools"]) });
const AnthropicThinking = Union([AnthropicThinkingEnabled, AnthropicThinkingAdaptive, AnthropicThinkingDisabled]);
const AnthropicJsonOutputFormat = Struct({
  type: Literal("json_schema"),
  schema: JsonObject
});
const AnthropicOutputConfig = Struct({
  effort: optional(String$1),
  format: optional(NullOr(AnthropicJsonOutputFormat))
});
const AnthropicMetadata = Struct({ user_id: optionalNull(String$1) });
const AnthropicContainer = Union([
  String$1,
  Struct({
    id: optionalNull(String$1),
    skills: optionalNull(ArraySchema(JsonObject))
  })
]);
const ThinkingEnabledInput = Union([
  Struct({ type: tag("enabled"), budgetTokens: Number, ...AnthropicThinkingFields }),
  Struct({ type: tag("enabled"), budget_tokens: Number, ...AnthropicThinkingFields })
]).pipe(
  decodeTo(AnthropicThinkingEnabled, {
    decode: transform((input) => ({
      type: "enabled",
      budget_tokens: "budgetTokens" in input ? input.budgetTokens : input.budget_tokens,
      display: input.display,
      block_binding: input.block_binding
    })),
    encode: passthrough()
  })
);
const Thinking = Union([ThinkingEnabledInput, AnthropicThinkingAdaptive, AnthropicThinkingDisabled]);
const OutputConfigInput = Struct({
  effort: optionalNull(String$1),
  format: optionalNull(AnthropicJsonOutputFormat)
});
const Options = Struct({
  /** Advanced in-band compaction. The caller owns checkpoint persistence and recovery. */
  contextManagement: optional(ContextManagement),
  thinking: optional(Thinking),
  effort: optional(String$1),
  service_tier: optional(AnthropicServiceTier),
  serviceTier: optional(AnthropicServiceTier),
  speed: optional(AnthropicSpeed),
  metadata: optional(AnthropicMetadata),
  container: optional(AnthropicContainer),
  inference_geo: optionalNull(String$1),
  inferenceGeo: optionalNull(String$1),
  cache_control: optional(AnthropicCacheControl),
  cacheControl: optional(AnthropicCacheControl),
  output_config: optional(OutputConfigInput),
  outputConfig: optional(OutputConfigInput)
});
const decodeOptions = validateWith(decodeUnknownEffect(Options));
const AnthropicBodyFields = {
  context_management: optional(
    Struct({
      edits: ArraySchema(
        Struct({
          type: Literal("compact_20260112"),
          trigger: ContextManagement.fields.edits.value.fields.trigger,
          pause_after_compaction: optional(Boolean$1),
          instructions: optional(String$1)
        })
      )
    })
  ),
  model: String$1,
  system: optionalArray(AnthropicTextBlock),
  messages: ArraySchema(AnthropicMessage),
  tools: optionalArray(AnthropicTool),
  tool_choice: optional(AnthropicToolChoice),
  stream: Literal(true),
  max_tokens: Number,
  temperature: optional(Number),
  top_p: optional(Number),
  top_k: optional(Number),
  stop_sequences: optionalArray(String$1),
  thinking: optional(AnthropicThinking),
  output_config: optional(AnthropicOutputConfig),
  // SDK top-level passthrough: cache_control:4638, container:4643, inference_geo:4649, metadata:4654, service_tier:4670
  cache_control: optional(AnthropicCacheControl),
  container: optional(NullOr(AnthropicContainer)),
  inference_geo: optional(NullOr(String$1)),
  metadata: optional(AnthropicMetadata),
  service_tier: optional(AnthropicServiceTier),
  speed: optional(AnthropicSpeed)
};
const AnthropicMessagesBody = Struct(AnthropicBodyFields);
const AnthropicIterationUsage = StructWithRest(
  Struct({
    input_tokens: optionalNull(Number),
    output_tokens: optional(Number),
    cache_creation_input_tokens: optionalNull(Number),
    cache_read_input_tokens: optionalNull(Number),
    server_tool_use: optionalNull(
      StructWithRest(Struct({ web_search_requests: optional(Number) }), [
        Record(String$1, Unknown)
      ])
    ),
    output_tokens_details: optionalNull(
      StructWithRest(Struct({ thinking_tokens: optional(Number) }), [
        Record(String$1, Unknown)
      ])
    )
  }),
  [Record(String$1, Unknown)]
);
const AnthropicUsage = StructWithRest(
  Struct({
    ...AnthropicIterationUsage.schema.fields,
    iterations: optional(ArraySchema(AnthropicIterationUsage))
  }),
  [JsonObject]
);
const AnthropicStreamBlock = StructWithRest(
  Struct({
    type: String$1,
    id: optional(String$1),
    name: optional(String$1),
    text: optional(String$1),
    thinking: optional(String$1),
    signature: optional(String$1),
    // redacted_thinking blocks arrive whole in content_block_start with the
    // encrypted payload in `data`; there is no streaming delta sequence.
    data: optional(String$1),
    input: optional(Unknown),
    // *_tool_result blocks arrive whole as content_block_start (no streaming
    // delta) with the structured payload in `content` and the originating
    // server_tool_use id in `tool_use_id`.
    tool_use_id: optional(String$1),
    content: optional(Unknown)
  }),
  [JsonObject]
);
const decodeAnthropicStreamBlock = decodeUnknownOption(AnthropicStreamBlock);
const AnthropicStreamDelta = StructWithRest(
  Struct({
    content: optionalNull(String$1),
    type: optional(String$1),
    text: optional(String$1),
    thinking: optional(String$1),
    partial_json: optional(String$1),
    signature: optional(String$1),
    stop_reason: optionalNull(String$1),
    stop_sequence: optionalNull(String$1),
    stop_details: optionalNull(
      StructWithRest(
        Struct({ category: optionalNull(String$1), explanation: optionalNull(String$1) }),
        [JsonObject]
      )
    )
  }),
  [JsonObject]
);
const decodeAnthropicStreamDelta = decodeUnknownOption(AnthropicStreamDelta);
const TypedAnthropicEvent = StructWithRest(
  Struct({
    type: String$1,
    index: optional(Number),
    message: optional(
      StructWithRest(Struct({ usage: optional(AnthropicUsage) }), [JsonObject])
    ),
    content_block: optional(Unknown),
    delta: optional(Unknown),
    usage: optional(AnthropicUsage),
    // `type` and `message` are both required per Anthropic's spec, but
    // OpenAI-compatible proxies and gateway translations occasionally drop one
    // or the other; mark them optional so a partial payload still parses and
    // the parser can fall back to whichever field is populated.
    error: optional(
      StructWithRest(
        Struct({ type: optional(String$1), message: optional(String$1) }),
        [JsonObject]
      )
    )
  }),
  [JsonObject]
);
const AnthropicEvent = withUntypedFrames(TypedAnthropicEvent);
const invalid = invalidRequest;
const ANTHROPIC_BREAKPOINT_CAP = 4;
const cacheControl = (breakpoints, cache) => {
  if (cache?.type !== "ephemeral" && cache?.type !== "persistent") return void 0;
  if (!take(breakpoints)) return void 0;
  return { type: "ephemeral", ...cache.ttl === void 0 ? {} : { ttl: cache.ttl } };
};
const providerMetadata = (key, metadata) => ({ [key]: metadata });
const signatureFromMetadata = (metadata, key) => {
  const provider = metadata?.[key];
  if (!provider) return void 0;
  return typeof provider.signature === "string" ? provider.signature : void 0;
};
const redactedDataFromMetadata = (metadata, key) => {
  const provider = metadata?.[key];
  if (!provider) return void 0;
  return typeof provider.redactedData === "string" ? provider.redactedData : void 0;
};
const lowerTool = (breakpoints, tool) => ({
  name: tool.name,
  description: tool.description,
  input_schema: tool.inputSchema,
  cache_control: cacheControl(breakpoints, tool.cache)
});
const lowerToolChoice = (toolChoice) => matchToolChoice("Anthropic Messages", toolChoice, {
  auto: () => ({
    type: "auto",
    ...toolChoice.disableParallelToolUse === void 0 ? {} : { disable_parallel_tool_use: toolChoice.disableParallelToolUse }
  }),
  none: () => ({ type: "none" }),
  required: () => ({
    type: "any",
    ...toolChoice.disableParallelToolUse === void 0 ? {} : { disable_parallel_tool_use: toolChoice.disableParallelToolUse }
  }),
  tool: (name) => ({
    type: "tool",
    name,
    ...toolChoice.disableParallelToolUse === void 0 ? {} : { disable_parallel_tool_use: toolChoice.disableParallelToolUse }
  })
});
const scrubToolCallID = (id) => id.replace(/[^a-zA-Z0-9_-]/g, "_");
const lowerToolCall = (part) => ({
  type: "tool_use",
  id: scrubToolCallID(part.id),
  name: part.name,
  input: part.input
});
const lowerServerToolCall = (part) => ({
  type: "server_tool_use",
  id: scrubToolCallID(part.id),
  name: part.name,
  input: part.input
});
const serverToolResultType = (name) => {
  if (name === "web_search") return "web_search_tool_result";
  if (name === "code_execution") return "code_execution_tool_result";
  if (name === "web_fetch") return "web_fetch_tool_result";
  return void 0;
};
const lowerServerToolResult = fnUntraced(function* (part, providerMetadataKey) {
  const wireType = serverToolResultType(part.name);
  if (!wireType)
    return yield* invalid(`Anthropic Messages does not know how to round-trip server tool result for ${part.name}`);
  const payload = part.providerMetadata?.[providerMetadataKey]?.["result"] ?? part.result.value;
  return {
    type: wireType,
    tool_use_id: scrubToolCallID(part.id),
    content: payload
  };
});
const MediaOptions = Struct({
  file_id: optional(String$1),
  title: optional(String$1),
  context: optional(String$1),
  citations: optional(Struct({ enabled: Boolean$1 })),
  transformations: optional(AnthropicImageTransformations)
});
const decodeMediaOptions = validateWith(decodeUnknownEffect(MediaOptions));
const isHttpUrl = (value) => /^https?:\/\//i.test(value.trim());
const lowerMedia = fnUntraced(function* (part, request, breakpoints) {
  const mime = part.media.mediaType.toLowerCase();
  const cacheControlValue = breakpoints ? cacheControl(breakpoints, part.cache) : void 0;
  if (mime.startsWith("video/")) {
    const inline = part.media.inline();
    const source = inline ? { type: "base64", media_type: mime, data: inline.base64 } : yield* mediaReference(part.media, request.model.provider, "Messages video").pipe(
      map(
        (reference) => reference.type === "ref" && !reference.value.includes("://") ? { type: "file", file_id: reference.value } : { type: "url", url: reference.value }
      )
    );
    return {
      type: "video",
      source,
      ...cacheControlValue === void 0 ? {} : { cache_control: cacheControlValue }
    };
  }
  const options = yield* decodeMediaOptions(
    part.providerMetadata?.[request.model.route.providerMetadataKey ?? request.model.provider] ?? {}
  );
  const image = (source) => ({
    type: "image",
    source,
    ...cacheControlValue === void 0 ? {} : { cache_control: cacheControlValue },
    ...options.transformations === void 0 ? {} : { transformations: options.transformations }
  });
  const document = (source) => {
    const title = options.title ?? (part.filename ? part.filename : void 0);
    return {
      type: "document",
      source,
      ...cacheControlValue === void 0 ? {} : { cache_control: cacheControlValue },
      ...title === void 0 ? {} : { title },
      ...options.context === void 0 ? {} : { context: options.context },
      ...options.citations === void 0 ? {} : { citations: options.citations }
    };
  };
  if (options.file_id) {
    if (mime.startsWith("image/")) return image({ type: "file", file_id: options.file_id });
    return document({ type: "file", file_id: options.file_id });
  }
  const rawString = mediaUrl(part.media)?.trim();
  if (rawString && isHttpUrl(rawString)) {
    if (mime.startsWith("image/")) return image({ type: "url", url: rawString });
    if (mime === "application/pdf") return document({ type: "url", url: rawString });
  }
  const media = yield* requireInlineMedia("Anthropic Messages", part.media);
  if (mime === "text/plain")
    return document({
      type: "text",
      media_type: "text/plain",
      data: Buffer.from(media.base64, "base64").toString("utf8")
    });
  if (media.mime === "application/pdf")
    return document({ type: "base64", media_type: "application/pdf", data: media.base64 });
  if (!media.mime.startsWith("image/"))
    return yield* invalid(`Anthropic Messages does not support media type ${part.media.mediaType}`);
  return image({ type: "base64", media_type: media.mime, data: media.base64 });
});
const lowerToolResultContentItem = fnUntraced(function* (item, request) {
  if (item.type === "text") return { type: "text", text: item.text };
  return yield* lowerMedia(toolFileMedia(item), request);
});
const lowerToolResultContent = fnUntraced(function* (part, request) {
  if (part.result.type !== "content") return toolResultText(part);
  const content = part.result.value;
  return yield* forEach(content, (item) => lowerToolResultContentItem(item, request));
});
const requireThinkingSignature = (request) => {
  if (request.model.compatibility?.requireSignature !== void 0) return request.model.compatibility.requireSignature;
  const provider = request.model.provider.toLowerCase();
  const model = request.model.id.toLowerCase();
  const baseURL = (request.model.route.endpoint.baseURL ?? "").toLowerCase();
  if (provider === "kimi-for-coding" || provider === "moonshotai" || provider === "moonshotai-cn" || model.startsWith("kimi-") || baseURL.includes("api.kimi.com/coding") || baseURL.includes("api.moonshot.ai/anthropic") || baseURL.includes("api.moonshot.cn/anthropic"))
    return false;
  if (provider.includes("xiaomi") || model.includes("mimo") || baseURL.includes("xiaomimimo.com")) return false;
  if (model.startsWith("qwen") || model.startsWith("minimax-")) return false;
  return true;
};
const supportsNativeSystemUpdates = (request) => {
  const override = request.model.capabilities?.systemUpdates;
  if (override !== void 0) return override;
  const version = claudeVersion(request.model.id);
  if (version === void 0) return false;
  if (version.family === "opus" && version.major === 4) return version.minor >= 8;
  return version.major >= 5;
};
const acceptsNativeSystemAfter = (message) => message?.role === "user" || message?.role === "assistant" && message.content.at(-1)?.type === "server_tool_use";
const splitsLocalToolResults = (messages, index) => {
  const pending = /* @__PURE__ */ new Set();
  for (const message of messages.slice(0, index)) {
    for (const part of message.content) {
      if (message.role === "assistant" && part.type === "tool-call" && part.providerExecuted !== true)
        pending.add(part.id);
      if (message.role === "tool" && part.type === "tool-result") pending.delete(part.id);
    }
  }
  return pending.size > 0;
};
const lowerNativeSystemUpdate = fnUntraced(function* (message, breakpoints) {
  const content = yield* systemUpdateText("Anthropic Messages", message);
  return {
    role: "system",
    content: content.map((part) => ({
      type: "text",
      text: part.text,
      cache_control: cacheControl(breakpoints, part.cache)
    }))
  };
});
const lowerWrappedSystemUpdate = fnUntraced(function* (message, breakpoints) {
  const part = yield* wrappedSystemUpdate("Anthropic Messages", message);
  return { type: "text", text: part.text, cache_control: cacheControl(breakpoints, part.cache) };
});
const lowerToolsUpdate = fnUntraced(function* (message, update, breakpoints) {
  const text = message.content.length === 0 ? [] : (yield* lowerNativeSystemUpdate(message, breakpoints)).content;
  return {
    role: "system",
    content: [
      ...flattenTools(update.add).map((tool) => ({
        type: "tool_addition",
        tool: { type: "tool_definition", definition: lowerTool(breakpoints, tool) }
      })),
      ...update.remove.map((name) => ({
        type: "tool_removal",
        tool: { type: "tool_reference", name }
      })),
      ...text
    ]
  };
});
const appendToUserTurn = (messages, block) => {
  const last = messages.at(-1);
  if (last?.role === "user") messages[messages.length - 1] = { role: "user", content: [...last.content, block] };
  else messages.push({ role: "user", content: [block] });
};
const lowerMessages = fnUntraced(function* (request, breakpoints) {
  const messages = [];
  const providerMetadataKey = request.model.route.providerMetadataKey ?? request.model.provider;
  const holdUpdates = supportsNativeSystemUpdates(request);
  const held = [];
  const releaseHeld = fnUntraced(function* () {
    const native = acceptsNativeSystemAfter(messages.findLast((message) => message.role !== "system"));
    for (const update of held.splice(0)) {
      const tools = toolsUpdate(update);
      if (tools !== void 0) {
        if (!native) return yield* invalid("Anthropic Messages tool updates must follow a user message or tool result");
        const lowered = yield* lowerToolsUpdate(update, tools, breakpoints);
        if (lowered.content.length > 0) messages.push(lowered);
        continue;
      }
      if (native) messages.push(yield* lowerNativeSystemUpdate(update, breakpoints));
      else appendToUserTurn(messages, yield* lowerWrappedSystemUpdate(update, breakpoints));
    }
  });
  for (const [index, message] of request.messages.entries()) {
    if (message.role === "system") {
      const update = effortUpdate(message);
      if (update) {
        messages.push({ role: "system", content: [], output_config: { effort: update.effort ?? DEFAULT_EFFORT } });
        continue;
      }
      if (toolsUpdate(message) !== void 0) {
        held.push(message);
        continue;
      }
      if (splitsLocalToolResults(request.messages, index))
        return yield* invalid("Anthropic Messages system updates cannot split a local tool call from its tool result");
      if (holdUpdates) held.push(message);
      else appendToUserTurn(messages, yield* lowerWrappedSystemUpdate(message, breakpoints));
      continue;
    }
    if (message.role === "user") {
      const content2 = [];
      for (const part of message.content) {
        if (part.type === "text") {
          if (part.text.trim().length === 0) continue;
          content2.push({ type: "text", text: part.text, cache_control: cacheControl(breakpoints, part.cache) });
          continue;
        }
        if (part.type === "media") {
          content2.push(yield* lowerMedia(part, request, breakpoints));
          continue;
        }
      }
      if (content2.length > 0) messages.push({ role: "user", content: content2 });
      continue;
    }
    if (message.role === "assistant") {
      const content2 = [];
      for (const part of message.content) {
        if (part.type === "compaction") {
          if (part.provider !== request.model.provider || part.text === void 0)
            return yield* invalid("Compaction state must be replayed to its originating provider and API");
          content2.push({ type: "compaction", content: part.text });
          continue;
        }
        if (part.type === "text") {
          if (part.text.trim().length === 0) continue;
          content2.push({ type: "text", text: part.text, cache_control: cacheControl(breakpoints, part.cache) });
          continue;
        }
        if (part.type === "reasoning") {
          const signature = part.encrypted ?? signatureFromMetadata(part.providerMetadata, providerMetadataKey);
          const redactedData = redactedDataFromMetadata(part.providerMetadata, providerMetadataKey);
          if (signature === void 0 && redactedData !== void 0) {
            content2.push({ type: "redacted_thinking", data: redactedData });
            continue;
          }
          if (!signature || signature.trim().length === 0) {
            if (part.text.trim().length > 0 && !requireThinkingSignature(request)) {
              content2.push({ type: "thinking", thinking: part.text, signature: "" });
            }
            continue;
          }
          content2.push({ type: "thinking", thinking: part.text, signature });
          continue;
        }
        if (part.type === "tool-call") {
          content2.push(part.providerExecuted ? lowerServerToolCall(part) : lowerToolCall(part));
          continue;
        }
        if (part.type === "tool-result" && part.providerExecuted) {
          content2.push(yield* lowerServerToolResult(part, providerMetadataKey));
          continue;
        }
        return yield* invalid(
          `Anthropic Messages assistant messages only support text, reasoning, and tool-call content for now`
        );
      }
      if (content2.length === 0) continue;
      yield* releaseHeld();
      messages.push({ role: "assistant", content: content2 });
      continue;
    }
    const content = [];
    for (const part of message.content) {
      content.push({
        type: "tool_result",
        tool_use_id: scrubToolCallID(part.id),
        content: yield* lowerToolResultContent(part, request),
        is_error: part.result.type === "error" ? true : void 0,
        cache_control: cacheControl(breakpoints, part.cache)
      });
    }
    const previous = messages.at(-1);
    if (previous?.role === "user" && previous.content.every((block) => block.type === "tool_result"))
      messages[messages.length - 1] = { role: "user", content: [...previous.content, ...content] };
    else messages.push({ role: "user", content });
  }
  yield* releaseHeld();
  return messages;
});
const isThinkingOff = is(AnthropicThinkingDisabled);
const supportsEffortUpdates = (request) => {
  if (isThinkingOff(request.providerOptions?.thinking)) return false;
  const override = request.model.capabilities?.reasoning?.updates;
  if (override !== void 0) return override;
  const version = claudeVersion(request.model.id);
  if (version === void 0) return false;
  if (version.family === "opus" && version.major >= 5) return true;
  return version.major > 5 || version.major === 5 && version.minor >= 1;
};
const toolUpdates = {
  kinds: ["add", "remove", "replace"],
  placeable: (request, index) => {
    if (!supportsNativeSystemUpdates(request)) return false;
    const end = request.messages.findIndex((next, at) => at > index && next.role === "assistant");
    const role = request.messages.slice(0, end === -1 ? void 0 : end).findLast((next) => next.role !== "system")?.role;
    return role === "user" || role === "tool";
  }
};
const applyThinkingBindingDefault = (model, thinking) => {
  if (isThinkingOff(thinking)) return thinking;
  if (!supportsThinkingBlockBinding(model)) return thinking;
  return {
    ...thinking ?? { type: "adaptive" },
    block_binding: {
      prefix_mismatch_behavior: "drop_block",
      ...thinking?.block_binding
    }
  };
};
const fitThinking = (thinking, maxTokens) => thinking?.type === "enabled" ? {
  ...thinking,
  budget_tokens: fitThinkingBudget(thinking.budget_tokens, maxTokens, MIN_THINKING_BUDGET)
} : thinking;
const fromRequest = fn("AnthropicMessages.fromRequest")(function* (request) {
  const options = yield* decodeOptions(request.providerOptions ?? {});
  const management = options.contextManagement;
  const outputConfig = options.output_config ?? options.outputConfig;
  const format = outputConfig?.format ?? void 0;
  const updates = resolveEffortUpdates(request, options.effort ?? outputConfig?.effort ?? void 0);
  const breakpoints = newBreakpoints(ANTHROPIC_BREAKPOINT_CAP);
  const definitions = flattenTools(updates.request.tools);
  const tools = definitions.length === 0 ? void 0 : definitions.map((tool) => lowerTool(breakpoints, tool));
  const declared = tools !== void 0 || addsTools(request);
  const toolChoice = !declared || !request.toolChoice ? void 0 : yield* lowerToolChoice(request.toolChoice);
  const systemParts = request.system.filter((part) => part.text.length > 0);
  const system = systemParts.length === 0 ? void 0 : systemParts.map((part) => ({
    type: "text",
    text: part.text,
    cache_control: cacheControl(breakpoints, part.cache)
  }));
  const messages = yield* lowerMessages(updates.request, breakpoints);
  yield* warnDropped(breakpoints, "Anthropic Messages", ANTHROPIC_BREAKPOINT_CAP);
  const output_config = updates.effort === void 0 && format === void 0 ? void 0 : { effort: updates.effort, format };
  const maxTokens = request.maxTokens ?? DEFAULT_MAX_TOKENS;
  const body = {
    model: request.model.id,
    system,
    messages,
    tools,
    tool_choice: toolChoice,
    stream: true,
    max_tokens: maxTokens,
    temperature: request.temperature,
    top_p: request.topP,
    top_k: request.topK,
    stop_sequences: request.stop,
    thinking: applyThinkingBindingDefault(request.model, fitThinking(options.thinking, maxTokens)),
    output_config,
    // top-level passthrough per SDK MessageCreateParamsBase:4638,4643,4649,4654,4670
    cache_control: options.cache_control ?? options.cacheControl,
    container: options.container,
    inference_geo: options.inference_geo ?? options.inferenceGeo ?? void 0,
    metadata: options.metadata,
    service_tier: options.service_tier ?? options.serviceTier,
    speed: options.speed
  };
  if (!management) return body;
  return {
    ...body,
    context_management: {
      edits: management.edits.map((edit) => ({
        type: edit.type,
        trigger: edit.trigger,
        pause_after_compaction: edit.pauseAfterCompaction,
        instructions: edit.instructions
      }))
    }
  };
});
const mapFinishReason = (reason) => {
  if (reason === "end_turn" || reason === "stop_sequence" || reason === "pause_turn") return "stop";
  if (reason === "max_tokens" || reason === "model_context_window_exceeded") return "length";
  if (reason === "tool_use") return "tool-calls";
  if (reason === "refusal") return "content-filter";
  return "unknown";
};
const mapUsage = (usage, providerMetadataKey, frame) => {
  if (!usage) return void 0;
  const iterations = usage.iterations?.length ? usage.iterations : [usage];
  const last = usage.iterations?.at(-1);
  const nonCached = sumTokens(...iterations.map((item) => item.input_tokens ?? void 0));
  const cacheRead = sumTokens(...iterations.map((item) => item.cache_read_input_tokens ?? void 0));
  const cacheWrite = sumTokens(
    ...iterations.map((item) => item.cache_creation_input_tokens ?? void 0)
  );
  const inputTokens = sumTokens(nonCached, cacheRead, cacheWrite);
  const outputTokens = sumTokens(...iterations.map((item) => item.output_tokens));
  return new Usage({
    inputTokens,
    outputTokens,
    contextTokens: last?.type === "message" ? sumTokens(
      last.input_tokens ?? void 0,
      last.cache_read_input_tokens ?? void 0,
      last.cache_creation_input_tokens ?? void 0
    ) : void 0,
    nonCachedInputTokens: nonCached,
    cacheReadInputTokens: cacheRead,
    cacheWriteInputTokens: cacheWrite,
    reasoningTokens: sumTokens(...iterations.map((item) => item.output_tokens_details?.thinking_tokens)),
    totalTokens: totalTokens(inputTokens, outputTokens, void 0),
    ...reportedBilling(usage, frame),
    providerMetadata: { [providerMetadataKey]: usage }
  });
};
const mergeUsage = (left, right, providerMetadataKey) => {
  if (!left) return right;
  if (!right) return left;
  const nonCachedInputTokens = right.nonCachedInputTokens ?? left.nonCachedInputTokens;
  const cacheReadInputTokens = right.cacheReadInputTokens ?? left.cacheReadInputTokens;
  const cacheWriteInputTokens = right.cacheWriteInputTokens ?? left.cacheWriteInputTokens;
  const inputTokens = sumTokens(nonCachedInputTokens, cacheReadInputTokens, cacheWriteInputTokens);
  const outputTokens = right.outputTokens ?? left.outputTokens;
  const reasoningTokens = right.reasoningTokens ?? left.reasoningTokens;
  return new Usage({
    inputTokens,
    outputTokens,
    contextTokens: right.contextTokens ?? left.contextTokens,
    nonCachedInputTokens,
    cacheReadInputTokens,
    cacheWriteInputTokens,
    reasoningTokens,
    totalTokens: totalTokens(inputTokens, outputTokens, void 0),
    cost: right.cost ?? left.cost,
    providerMetadata: {
      [providerMetadataKey]: mergeJsonRecords(left.providerMetadata?.[providerMetadataKey], right.providerMetadata?.[providerMetadataKey]) ?? {}
    }
  });
};
const SERVER_TOOL_RESULT_NAMES = {
  web_search_tool_result: "web_search",
  code_execution_tool_result: "code_execution",
  web_fetch_tool_result: "web_fetch"
};
const isServerToolResultType = (type) => type in SERVER_TOOL_RESULT_NAMES;
const serverToolResultEvent = (block, providerMetadataKey) => {
  if (!block.type || !isServerToolResultType(block.type)) return void 0;
  const errorPayload = isRecord(block.content) && "type" in block.content ? String(block.content.type) : "";
  const isError = errorPayload.endsWith("_tool_result_error");
  return LLMEvent.toolResult({
    id: block.tool_use_id ?? "",
    name: SERVER_TOOL_RESULT_NAMES[block.type],
    result: isError ? { type: "error", value: block.content } : { type: "json", value: block.content },
    providerExecuted: true,
    // The complete payload is irreducible provider replay state: subsequent
    // stateless requests must round-trip the typed result block verbatim.
    providerMetadata: providerMetadata(providerMetadataKey, { blockType: block.type, result: block.content })
  });
};
const NO_EVENTS = [];
const onMessageStart = (state, event) => {
  const usage = mapUsage(event.message?.usage, state.providerMetadataKey);
  return [usage ? { ...state, usage: mergeUsage(state.usage, usage, state.providerMetadataKey) } : state, NO_EVENTS];
};
const onContentBlockStart = (state, event) => {
  const block = event.content_block;
  if (block.type === "tool_use" || block.type === "server_tool_use") {
    if (event.index === void 0 || !block.id) return [state, NO_EVENTS];
    const events2 = [];
    const lifecycle = start(state.lifecycle);
    return [
      {
        ...state,
        lifecycle,
        tools: start$1(state.tools, event.index, {
          id: block.id,
          name: block.name ?? "",
          input: block.input !== void 0 && (!isRecord(block.input) || Object.keys(block.input).length > 0) ? encodeJson(block.input) : void 0,
          providerExecuted: block.type === "server_tool_use"
        })
      },
      [
        ...events2,
        LLMEvent.toolInputStart({
          id: block.id,
          name: block.name ?? "",
          providerExecuted: block.type === "server_tool_use" ? true : void 0
        })
      ]
    ];
  }
  if (block.type === "text" && block.text !== void 0) {
    const events2 = [];
    const id = `text-${event.index ?? 0}`;
    const lifecycle = textStart(state.lifecycle, events2, id);
    return [
      { ...state, lifecycle: block.text ? textDelta(lifecycle, events2, id, block.text) : lifecycle },
      events2
    ];
  }
  if (block.type === "thinking" && block.thinking !== void 0) {
    const events2 = [];
    const id = `reasoning-${event.index ?? 0}`;
    const metadata = block.signature === void 0 ? void 0 : providerMetadata(state.providerMetadataKey, { signature: block.signature });
    const lifecycle = reasoningStart(state.lifecycle, events2, id, metadata);
    return [
      {
        ...state,
        lifecycle: block.thinking ? reasoningDelta(lifecycle, events2, id, block.thinking, metadata) : lifecycle,
        reasoningSignatures: event.index === void 0 || block.signature === void 0 ? state.reasoningSignatures : { ...state.reasoningSignatures, [event.index]: block.signature }
      },
      events2
    ];
  }
  if (block.type === "redacted_thinking" && block.data !== void 0) {
    const events2 = [];
    return [
      {
        ...state,
        lifecycle: reasoningStart(
          state.lifecycle,
          events2,
          `reasoning-${event.index ?? 0}`,
          providerMetadata(state.providerMetadataKey, { redactedData: block.data })
        )
      },
      events2
    ];
  }
  const result = serverToolResultEvent(block, state.providerMetadataKey);
  if (!result) return [state, NO_EVENTS];
  const events = [];
  return [{ ...state, lifecycle: start(state.lifecycle) }, [...events, result]];
};
const onContentBlockDelta = fnUntraced(function* (state, event) {
  const delta = event.delta;
  if (delta.type === "compaction_delta") {
    if (event.index === void 0 || !(event.index in state.compactions) || delta.content === void 0)
      return yield* eventError(ADAPTER, "Compaction delta is missing its block or content");
    return [
      { ...state, compactions: { ...state.compactions, [event.index]: delta.content } },
      NO_EVENTS
    ];
  }
  if (delta.type === "text_delta" && delta.text) {
    if (!state.lifecycle.text.has(`text-${event.index ?? 0}`)) return [state, NO_EVENTS];
    const events = [];
    return [
      { ...state, lifecycle: textDelta(state.lifecycle, events, `text-${event.index ?? 0}`, delta.text) },
      events
    ];
  }
  if (delta.type === "thinking_delta" && delta.thinking) {
    if (!state.lifecycle.reasoning.has(`reasoning-${event.index ?? 0}`)) return [state, NO_EVENTS];
    const events = [];
    return [
      {
        ...state,
        lifecycle: reasoningDelta(state.lifecycle, events, `reasoning-${event.index ?? 0}`, delta.thinking)
      },
      events
    ];
  }
  if (delta.type === "signature_delta" && delta.signature) {
    const index = event.index ?? 0;
    if (!state.lifecycle.reasoning.has(`reasoning-${index}`)) return [state, NO_EVENTS];
    return [
      {
        ...state,
        reasoningSignatures: { ...state.reasoningSignatures, [index]: delta.signature }
      },
      NO_EVENTS
    ];
  }
  if (delta.type === "input_json_delta" && event.index !== void 0) {
    if (!delta.partial_json) return [state, NO_EVENTS];
    if (!state.tools[event.index]) return [state, NO_EVENTS];
    const result = appendExisting(
      ADAPTER,
      state.tools,
      event.index,
      delta.partial_json,
      "Anthropic Messages tool argument delta is missing its tool call"
    );
    if (isError(result)) return yield* result;
    const events = [];
    const lifecycle = result.events.length ? start(state.lifecycle) : state.lifecycle;
    events.push(...result.events);
    return [{ ...state, lifecycle, tools: result.tools }, events];
  }
  return [state, NO_EVENTS];
});
const onContentBlockStop = fnUntraced(function* (state, event) {
  if (event.index === void 0) return [state, NO_EVENTS];
  if (event.index in state.compactions) {
    const { [event.index]: content, ...compactions } = state.compactions;
    const events2 = [];
    const lifecycle2 = start(state.lifecycle);
    events2.push(
      LLMEvent.compaction({
        provider: state.provider,
        text: content
      })
    );
    return [{ ...state, compactions, lifecycle: lifecycle2 }, events2];
  }
  const result = yield* finish(ADAPTER, state.tools, event.index);
  const events = [];
  const resultEvents = result.events ?? [];
  const signature = state.reasoningSignatures[event.index];
  const lifecycle = resultEvents.length ? start(state.lifecycle) : reasoningEnd(
    textEnd(state.lifecycle, events, `text-${event.index}`),
    events,
    `reasoning-${event.index}`,
    signature === void 0 ? void 0 : providerMetadata(state.providerMetadataKey, { signature })
  );
  events.push(...resultEvents);
  const reasoningSignatures = { ...state.reasoningSignatures };
  delete reasoningSignatures[event.index];
  return [{ ...state, lifecycle, tools: result.tools, reasoningSignatures }, events];
});
const onMessageDelta = (state, event) => {
  const usage = mergeUsage(
    state.usage,
    mapUsage(event.usage, state.providerMetadataKey, event),
    state.providerMetadataKey
  );
  const pendingFinish = (() => {
    const stopReason = event.delta?.stop_reason;
    if (stopReason === null || stopReason === void 0) return state.pendingFinish;
    const stopSequence = event.delta?.stop_sequence;
    const finishMetadata = stopSequence === null || stopSequence === void 0 ? state.pendingFinish?.providerMetadata : providerMetadata(state.providerMetadataKey, { stopSequence });
    const category = event.delta?.stop_details?.category;
    const explanation = event.delta?.stop_details?.explanation;
    const detail = explanation && category ? `${explanation} (${category})` : explanation || category;
    return {
      reason: mapFinishReason(stopReason),
      raw: stopReason,
      ...detail ? { detail } : {},
      providerMetadata: finishMetadata
    };
  })();
  return [
    {
      ...state,
      usage,
      pendingFinish
    },
    NO_EVENTS
  ];
};
const onMessageStop = fnUntraced(function* (state) {
  if (Object.keys(state.compactions).length)
    return yield* eventError(ADAPTER, "Response ended with an incomplete compaction block");
  const result = yield* finishAll(ADAPTER, state.tools);
  const events = [];
  const lifecycle = result.events.length ? start(state.lifecycle) : state.lifecycle;
  events.push(...result.events);
  const closed = Object.entries(state.reasoningSignatures).reduce(
    (current, [index, signature]) => reasoningEnd(
      current,
      events,
      `reasoning-${index}`,
      providerMetadata(state.providerMetadataKey, { signature })
    ),
    lifecycle
  );
  const finished = finish$1(closed, events, {
    ...state.pendingFinish ?? { reason: "unknown" },
    usage: state.usage
  });
  return [{ ...state, lifecycle: finished, tools: result.tools }, events];
});
const providerErrorMessage = (event) => {
  const type = event.error?.type;
  const message = event.error?.message;
  if (type && message) return `${type}: ${message}`;
  return message || type || "Anthropic Messages stream error";
};
const onError = (event) => {
  const message = providerErrorMessage(event);
  const body = encodeJson(event);
  return fail(
    new AIError({
      reason: classifyProviderFailure({ message, rawBody: body })
    })
  );
};
const STREAM_BLOCK_TYPES = /* @__PURE__ */ new Set([
  "compaction",
  "text",
  "thinking",
  "redacted_thinking",
  "tool_use",
  "server_tool_use"
]);
const STREAM_DELTA_TYPES = /* @__PURE__ */ new Set([
  "compaction_delta",
  "text_delta",
  "thinking_delta",
  "signature_delta",
  "input_json_delta"
]);
const invalidStreamEvent = (event) => fail(
  eventError(
    ADAPTER,
    "Invalid anthropic/anthropic-messages stream event",
    encodeJson(event)
  )
);
const step = (state, event) => {
  if (!SSE_EVENTS.has(event.type)) return succeed([state, NO_EVENTS]);
  if (event.type !== "content_block_start" && event.content_block !== void 0 && isNone(decodeAnthropicStreamBlock(event.content_block)))
    return invalidStreamEvent(event);
  if (event.type !== "content_block_delta" && event.delta !== void 0 && isNone(decodeAnthropicStreamDelta(event.delta)))
    return invalidStreamEvent(event);
  if (event.type === "message_start") return succeed(onMessageStart(state, event));
  if (event.type === "content_block_start") {
    if (!isRecord(event.content_block) || typeof event.content_block.type !== "string")
      return invalidStreamEvent(event);
    if (event.content_block.type === "compaction") {
      const decoded2 = decodeUnknownOption(AnthropicCompactionBlock)(event.content_block);
      if (event.index === void 0 || isNone(decoded2)) return invalidStreamEvent(event);
      return succeed([
        { ...state, compactions: { ...state.compactions, [event.index]: decoded2.value.content } },
        NO_EVENTS
      ]);
    }
    if (!STREAM_BLOCK_TYPES.has(event.content_block.type) && !isServerToolResultType(event.content_block.type))
      return succeed([state, NO_EVENTS]);
    const decoded = decodeAnthropicStreamBlock(event.content_block);
    if (isNone(decoded)) return invalidStreamEvent(event);
    const block = decoded.value;
    if (block.type === "tool_use" || block.type === "server_tool_use") {
      if (event.index === void 0)
        return fail(eventError(ADAPTER, `Anthropic ${block.type} missing index`));
      if (!block.id)
        return fail(eventError(ADAPTER, `Anthropic tool_use missing id at index ${event.index}`));
    }
    return succeed(onContentBlockStart(state, { ...event, content_block: block }));
  }
  if (event.type === "content_block_delta") {
    if (!isRecord(event.delta)) return invalidStreamEvent(event);
    if (typeof event.delta.type === "string" && !STREAM_DELTA_TYPES.has(event.delta.type))
      return succeed([state, NO_EVENTS]);
    const decoded = decodeAnthropicStreamDelta(event.delta);
    if (isNone(decoded)) return invalidStreamEvent(event);
    return onContentBlockDelta(state, { ...event, delta: decoded.value });
  }
  if (event.type === "content_block_stop") return onContentBlockStop(state, event);
  if (event.type === "message_delta") {
    const decoded = decodeAnthropicStreamDelta(event.delta);
    if (isNone(decoded)) return invalidStreamEvent(event);
    return succeed(onMessageDelta(state, { ...event, delta: decoded.value }));
  }
  if (event.type === "message_stop") return onMessageStop(state);
  if (event.type === "error") return onError(event);
  return succeed([state, NO_EVENTS]);
};
const protocol = make({
  id: ADAPTER,
  body: {
    schema: AnthropicMessagesBody,
    from: fromRequest
  },
  stream: {
    event: jsonEvent(AnthropicEvent),
    initial: (request) => ({
      provider: request.model.provider,
      compactions: {},
      providerMetadataKey: request.model.route.providerMetadataKey ?? request.model.provider,
      tools: empty(),
      reasoningSignatures: {},
      lifecycle: initial()
    }),
    step
  },
  supportsEffortUpdates,
  toolUpdates
});
const transport = () => {
  const http = httpJson({ framing });
  return {
    ...http,
    prepare: (input) => {
      const requiredBetas = requiredBetaHeaders(input.body);
      if (requiredBetas.length === 0) return http.prepare(input);
      const headers = fromInput(input.request.http?.headers);
      const existingBetas = (headers["anthropic-beta"] ?? "").split(",").map((item) => item.trim()).filter(Boolean);
      const betas = /* @__PURE__ */ new Set([...existingBetas, ...requiredBetas]);
      return http.prepare({
        ...input,
        request: {
          ...input.request,
          http: { ...input.request.http, headers: { ...headers, "anthropic-beta": [...betas].join(",") } }
        }
      });
    }
  };
};
function requiredBetaHeaders(body) {
  const betas = ["interleaved-thinking-2025-05-14"];
  const requestsCompaction = (body.context_management?.edits.length ?? 0) > 0;
  const replaysCompaction = body.messages.some(
    (message) => message.content.some((block) => block.type === "compaction")
  );
  if (requestsCompaction || replaysCompaction) betas.push("compact-2026-01-12");
  if (body.messages.some((message) => message.role === "system" && message.output_config !== void 0))
    betas.push("mid-conversation-output-config-2026-07-01");
  if (body.messages.some(
    (message) => message.role === "system" && message.content.some((block) => block.type === "tool_addition" || block.type === "tool_removal")
  ))
    betas.push("inline-tools-2026-09-15");
  if (body.speed !== void 0) betas.push("fast-mode-2026-02-01");
  const thinking = body.thinking;
  if (thinking && !isThinkingOff(thinking) && thinking.block_binding) betas.push(THINKING_BINDING_BETA);
  return betas;
}
const route = Route.make({
  id: ADAPTER,
  provider: "anthropic",
  providerMetadataKey: "anthropic",
  protocol,
  endpoint: path((input) => input.request.model.provider === "anthropic" ? `${PATH}?beta=true` : PATH, {
    baseURL: DEFAULT_BASE_URL
  }),
  auth: none,
  transport: transport(),
  headers: () => ({ "anthropic-version": "2023-06-01" })
});

export { AnthropicMessagesBody, ContextManagement, DEFAULT_BASE_URL, DEFAULT_MAX_TOKENS, PATH, framing, protocol, route, transport };
