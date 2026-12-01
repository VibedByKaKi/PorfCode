import * as OpenResponses from "./open-responses.mjs";
import '../schema/ids.mjs';
import { ReasoningEffort } from '../schema/options.mjs';
import '../schema/messages.mjs';
import { Usage, LLMEvent } from '../schema/events.mjs';
import { ProviderInternalError, AIError } from '../schema/errors.mjs';
import { sseJson } from '../route/transport/http.mjs';
import '../route/transport/websocket.mjs';
import { make, jsonEvent } from '../route/protocol.mjs';
import { flattenTools, eventError, subtractTokens, sumTokens, reportedBilling, totalTokens, joinText, promptCacheKey, matchToolChoice, optionalArray, systemUpdateText, invalidRequest, toolResultText, unsupportedContent, JsonObject, lenient, optionalNull, contentFilterCategory as contentFilterCategory$1, validateWith, toolFileMedia, mediaUrl, requireInlineMedia, withUntypedFrames, optionalNullish } from './shared.mjs';
import { classifyProviderFailure } from '../provider-error.mjs';
import { resolveEffortUpdates, effortUpdate } from '../effort-updates.mjs';
import { toolsUpdate } from '../tool-updates.mjs';
import { resolve, TextVerbositySchema, ResponseIncludableSchema, ServiceTierSchema, TruncationSchema } from './utils/open-responses-options.mjs';
import { initial as initial$1, textStart, textDelta, textEnd, reasoningDelta, reasoningStart, start, reasoningEnd, finish as finish$1 } from './utils/lifecycle.mjs';
import { empty, start as start$1, append, appendExisting, isError, finish, finishAll } from './utils/tool-stream.mjs';
import { tools, streamDelta, metadata, streamStart, close, grammar, description, keepsItemID, toRaw } from './openai-freeform.mjs';
import { fn, succeed, fnUntraced, forEach } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Struct, String as String$1, Literal, optional, Number as Number$1, Boolean, Int, Literals, isBetween, Record, Union, Array as ArraySchema, is, StructWithRest, optionalKey, tag, decodeUnknownEffect, decodeUnknownOption, NullOr, Unknown } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { encodeJson } from '../utils/json.mjs';
import { getOrUndefined, getOrElse } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { isRecord } from '../utils/record.mjs';

const ADAPTER = "open-responses";
const NAME = "Open Responses";
const PATH = "/responses";
const OpenResponsesInputText = Struct({
  type: tag("input_text"),
  text: String$1
});
const OpenResponsesInputImage = Struct({
  type: tag("input_image"),
  image_url: String$1,
  detail: optional(String$1)
});
const OpenResponsesInputFile = Struct({
  type: tag("input_file"),
  filename: optional(String$1),
  detail: optional(String$1),
  file_data: optional(String$1),
  file_url: optional(String$1)
});
const OpenResponsesInputVideo = Struct({
  type: tag("input_video"),
  video_url: String$1
});
const MediaInput = Union([OpenResponsesInputImage, OpenResponsesInputFile, OpenResponsesInputVideo]);
const OpenResponsesInputContent = Union([OpenResponsesInputText, MediaInput]);
const OpenResponsesOutputText = Struct({
  type: tag("output_text"),
  text: String$1
});
const MessagePhase = NullOr(Literals(["commentary", "final_answer"]));
const MessageMetadata = Struct({
  itemId: optional(String$1),
  status: optional(String$1),
  phase: optional(MessagePhase)
});
const messagePhase = (value) => {
  if (value === null || value === "commentary" || value === "final_answer") return value;
  return void 0;
};
const OpenResponsesReasoningSummaryText = Struct({
  type: tag("summary_text"),
  text: String$1
});
const OpenResponsesReasoningItem = Struct({
  type: tag("reasoning"),
  id: optionalKey(String$1),
  summary: ArraySchema(OpenResponsesReasoningSummaryText),
  encrypted_content: optionalNull(String$1)
});
const OpenResponsesWebSearchCall = StructWithRest(
  Struct({
    type: tag("web_search_call"),
    id: String$1,
    status: optional(String$1),
    action: optionalNull(JsonObject)
  }),
  [JsonObject]
);
const OpenResponsesFileSearchCall = StructWithRest(
  Struct({
    type: tag("file_search_call"),
    id: String$1,
    status: optional(String$1),
    queries: optional(ArraySchema(String$1)),
    results: optionalNull(ArraySchema(JsonObject))
  }),
  [JsonObject]
);
const OpenResponsesCodeInterpreterCall = StructWithRest(
  Struct({
    type: tag("code_interpreter_call"),
    id: String$1,
    status: optional(String$1),
    code: optionalNull(String$1),
    container_id: optionalNull(String$1),
    outputs: optionalNull(ArraySchema(JsonObject))
  }),
  [JsonObject]
);
const OpenResponsesMCPCall = StructWithRest(
  Struct({
    type: tag("mcp_call"),
    id: String$1,
    status: optional(String$1),
    server_label: optional(String$1),
    name: optional(String$1),
    arguments: optional(String$1),
    output: optionalNull(String$1),
    error: optional(Unknown)
  }),
  [JsonObject]
);
const HostedToolItem = Union([
  OpenResponsesWebSearchCall,
  OpenResponsesFileSearchCall,
  OpenResponsesCodeInterpreterCall,
  OpenResponsesMCPCall
]);
const OpenResponsesFunctionCallOutputContent = Union([
  OpenResponsesInputText,
  OpenResponsesInputImage,
  OpenResponsesInputFile,
  OpenResponsesInputVideo
]);
const OpenResponsesFunctionCallOutput = Union([
  String$1,
  ArraySchema(OpenResponsesFunctionCallOutputContent)
]);
const CompactionItem = Struct({
  type: Literal("compaction"),
  id: optionalNull(String$1),
  encrypted_content: String$1
});
const ConfigurationUpdate = Struct({
  type: Literal("configuration_update"),
  reasoning: Struct({ effort: ReasoningEffort })
});
const HostedToolReplay = StructWithRest(
  Struct({
    type: String$1,
    id: String$1
  }),
  [JsonObject]
);
const Tool = Struct({
  type: tag("function"),
  name: String$1,
  description: String$1,
  parameters: JsonObject,
  strict: optional(Boolean)
});
const CustomTool = Struct({
  type: tag("custom"),
  name: String$1,
  description: String$1,
  format: Union([
    Struct({ type: tag("text") }),
    Struct({
      type: tag("grammar"),
      syntax: Literals(["lark", "regex"]),
      definition: String$1
    })
  ])
});
const HostedTool = StructWithRest(
  Struct({
    type: String$1
  }),
  [JsonObject]
);
const NamedTool = Struct({ type: Literals(["function", "custom"]), name: String$1 });
const AdditionalTools = Struct({
  type: Literal("additional_tools"),
  role: Literal("developer"),
  tools: ArraySchema(Union([Tool, CustomTool, HostedTool]))
});
const InputItem = Union([
  CompactionItem,
  ConfigurationUpdate,
  AdditionalTools,
  Struct({ type: tag("message"), role: tag("system"), content: String$1 }),
  Struct({ type: tag("message"), role: tag("developer"), content: String$1 }),
  Struct({
    type: tag("message"),
    role: tag("user"),
    content: ArraySchema(OpenResponsesInputContent),
    id: optional(String$1),
    status: optional(String$1)
  }),
  Struct({
    type: tag("message"),
    id: optionalKey(String$1),
    role: tag("assistant"),
    content: ArraySchema(OpenResponsesOutputText),
    phase: optionalKey(MessagePhase),
    status: optional(String$1)
  }),
  OpenResponsesReasoningItem,
  Struct({
    type: tag("function_call"),
    id: optionalKey(String$1),
    call_id: String$1,
    name: String$1,
    namespace: optional(String$1),
    arguments: String$1
  }),
  Struct({
    type: Literals(["function_call_output", "custom_tool_call_output"]),
    call_id: String$1,
    output: OpenResponsesFunctionCallOutput
  }),
  Struct({
    type: tag("custom_tool_call"),
    id: optionalKey(String$1),
    call_id: String$1,
    name: String$1,
    input: String$1
  }),
  HostedToolItem,
  HostedToolReplay
]);
const ToolChoice = Union([
  Literals(["auto", "none", "required"]),
  NamedTool,
  Struct({
    type: tag("allowed_tools"),
    mode: Literals(["auto", "none", "required"]),
    tools: ArraySchema(NamedTool)
  })
]);
const coreFields = {
  model: String$1,
  input: ArraySchema(InputItem),
  instructions: optional(String$1),
  tools: optionalArray(Union([Tool, CustomTool, HostedTool])),
  tool_choice: optional(ToolChoice),
  store: optional(Boolean),
  metadata: optional(Record(String$1, String$1)),
  safety_identifier: optional(String$1),
  stream_options: optional(
    Struct({
      include_obfuscation: optional(Boolean)
    })
  ),
  top_logprobs: optional(Int.check(isBetween({ minimum: 0, maximum: 20 }))),
  truncation: optional(TruncationSchema),
  service_tier: optional(ServiceTierSchema),
  prompt_cache_key: optional(String$1),
  include: optionalArray(ResponseIncludableSchema),
  reasoning: optional(
    Struct({
      effort: optional(ReasoningEffort),
      summary: optional(Literals(["auto", "concise", "detailed"]))
    })
  ),
  text: optional(
    Struct({
      verbosity: optional(TextVerbositySchema)
    })
  ),
  max_output_tokens: optional(Number$1),
  max_tool_calls: optional(Int),
  parallel_tool_calls: optional(Boolean),
  temperature: optional(Number$1),
  top_p: optional(Number$1),
  presence_penalty: optional(Number$1),
  frequency_penalty: optional(Number$1)
};
const OpenResponsesBody = Struct({
  ...coreFields,
  stream: Literal(true)
});
const OpenResponsesUsage = StructWithRest(
  Struct({
    input_tokens: lenient(Number$1),
    input_tokens_details: optionalNull(
      StructWithRest(
        Struct({
          cached_tokens: lenient(Number$1),
          cache_write_tokens: lenient(Number$1)
        }),
        [JsonObject]
      )
    ),
    output_tokens: lenient(Number$1),
    output_tokens_details: optionalNull(
      StructWithRest(Struct({ reasoning_tokens: lenient(Number$1) }), [JsonObject])
    ),
    total_tokens: lenient(Number$1)
  }),
  [JsonObject]
);
const StreamItem = StructWithRest(
  Struct({
    type: String$1,
    id: optionalNullish(String$1),
    call_id: optionalNullish(String$1),
    name: optionalNullish(String$1),
    namespace: optionalNullish(String$1),
    arguments: optionalNullish(String$1),
    encrypted_content: optionalNull(String$1)
  }),
  [Record(String$1, Unknown)]
);
const asText = (value) => typeof value === "string" && value.length > 0 ? value : typeof value === "number" ? String(value) : void 0;
const TypedEvent = StructWithRest(
  Struct({
    type: String$1,
    delta: optionalNullish(String$1),
    arguments: optionalNullish(String$1),
    text: optionalNullish(String$1),
    // Kept strict: item-scoped events always carry an id, so null means a broken stream.
    item_id: optional(String$1),
    output_index: optionalNullish(Number$1),
    summary_index: optionalNullish(Number$1),
    // OutputItemAdded/Done permit a null item in the Open Responses OpenAPI schema.
    item: optionalNull(StreamItem),
    response: optionalNullish(
      StructWithRest(
        Struct({
          id: optionalNullish(String$1),
          service_tier: optionalNull(String$1),
          incomplete_details: optionalNull(Struct({ reason: optionalNullish(String$1) })),
          output: optionalNullish(ArraySchema(StreamItem)),
          usage: optionalNull(OpenResponsesUsage),
          error: optional(Unknown)
        }),
        [Record(String$1, Unknown)]
      )
    ),
    code: optional(Unknown),
    message: optional(Unknown),
    error: optional(Unknown),
    status: optional(Unknown),
    status_code: optional(Unknown)
  }),
  [Record(String$1, Unknown)]
);
const Event = withUntypedFrames(TypedEvent);
const decodeChannelEvent = decodeUnknownEffect(jsonEvent(Event));
const BASE_ADAPTER = { id: ADAPTER, name: NAME };
const lowerTool = fnUntraced(function* (protocolName, tool) {
  if (tool.native !== void 0)
    return yield* invalidRequest(`${protocolName} does not support provider-native tool ${tool.name}`);
  return {
    type: "function",
    name: tool.name,
    description: tool.description,
    parameters: tool.inputSchema,
    // The common tool definition does not currently express Responses strict-schema policy.
    strict: false
  };
});
const lowerCustomTool = (tool, custom) => {
  const grammar$1 = grammar(custom);
  return {
    type: "custom",
    name: tool.name,
    description: description(tool, custom),
    format: grammar$1 ? { type: "grammar", ...grammar$1 } : { type: "text" }
  };
};
const lowerTools = (tools, adapter, custom) => forEach(
  tools,
  (tool) => {
    if (tool.native !== void 0 && adapter.nativeTool) return adapter.nativeTool(tool.native);
    const definition = custom.get(tool.name);
    return definition ? succeed(lowerCustomTool(tool, definition)) : lowerTool(adapter.name, tool);
  }
);
const namedTool = (name, custom) => ({
  type: custom.has(name) ? "custom" : "function",
  name
});
const lowerToolChoice = (protocolName, toolChoice, custom) => matchToolChoice(protocolName, toolChoice, {
  auto: () => "auto",
  none: () => "none",
  required: () => "required",
  tool: (toolName) => namedTool(toolName, custom)
});
const itemID = (providerMetadata2, providerMetadataKey) => {
  const metadata = providerMetadata2?.[providerMetadataKey];
  if (!metadata || typeof metadata.itemId !== "string") return void 0;
  const separator = metadata.itemId.indexOf("_");
  return separator > 0 && separator < metadata.itemId.length - 1 ? metadata.itemId : void 0;
};
const lowerToolCall = (part, providerMetadataKey, custom) => {
  const id = keepsItemID(part.providerMetadata, providerMetadataKey, custom !== void 0) ? itemID(part.providerMetadata, providerMetadataKey) : void 0;
  if (custom)
    return {
      type: "custom_tool_call",
      ...id === void 0 ? {} : { id },
      call_id: part.id,
      name: part.name,
      input: toRaw(custom, part.input, part.providerMetadata?.[providerMetadataKey]?.header)
    };
  return {
    type: "function_call",
    ...id === void 0 ? {} : { id },
    call_id: part.id,
    name: part.name,
    namespace: part.namespace,
    arguments: encodeJson(part.input === void 0 ? {} : part.input)
  };
};
const lowerReasoning = (part, providerMetadataKey) => {
  const metadata = part.providerMetadata?.[providerMetadataKey];
  if (!metadata) return void 0;
  const id = itemID(part.providerMetadata, providerMetadataKey);
  const encryptedContent = typeof metadata.reasoningEncryptedContent === "string" || metadata.reasoningEncryptedContent === null ? metadata.reasoningEncryptedContent : void 0;
  if (part.text.length === 0 && !encryptedContent) return void 0;
  return {
    type: "reasoning",
    ...id === void 0 ? {} : { id },
    summary: part.text.length > 0 ? [{ type: "summary_text", text: part.text }] : [],
    encrypted_content: encryptedContent
  };
};
const decodeImageDetail = validateWith(decodeUnknownEffect(OpenResponsesInputImage.fields.detail));
const decodeMessageMetadata = validateWith(decodeUnknownEffect(MessageMetadata));
const lowerMedia = fnUntraced(function* (part, request, adapter) {
  const media = part.media.inline();
  const providerMedia = adapter.lowerMedia?.({ part, media, request });
  if (providerMedia) return providerMedia;
  const rawDetail = part.providerMetadata?.[metadataKey(request.model)]?.detail;
  const detail = rawDetail === void 0 ? void 0 : yield* decodeImageDetail(rawDetail);
  const mime = part.media.mediaType.toLowerCase();
  const url = mediaUrl(part.media);
  const location = url ?? (yield* requireInlineMedia(adapter.name, part.media)).dataUrl;
  if (part.media.kind !== "image") {
    if (part.media.kind === "video") return { type: "input_video", video_url: location };
    if (url) return { type: "input_file", file_url: url, detail };
    return {
      type: "input_file",
      filename: part.filename ?? (mime === "application/pdf" ? "document.pdf" : "file"),
      detail,
      file_data: location
    };
  }
  return {
    type: "input_image",
    image_url: location,
    detail
  };
});
const lowerUserContent = fnUntraced(function* (part, request, adapter) {
  if (part.type === "text") return { type: "input_text", text: part.text };
  return yield* lowerMedia(part, request, adapter);
});
const lowerToolResultContentItem = fnUntraced(function* (item, request, adapter) {
  if (item.type === "text") return { type: "input_text", text: item.text };
  return yield* lowerMedia(toolFileMedia(item), request, adapter);
});
const lowerToolResultOutput = fnUntraced(function* (part, request, adapter) {
  if (part.result.type !== "content") return toolResultText(part);
  const content = part.result.value;
  return yield* forEach(content, (item) => lowerToolResultContentItem(item, request, adapter));
});
const DEFAULT_EFFORT = "medium";
const rejectsPendingCommentary = (request) => request.model.provider === "meta" || /(?:^|\/)muse-/i.test(request.model.id);
const lowerMessages = fnUntraced(function* (request, adapter) {
  const input = [];
  const providerMetadataKey = metadataKey(request.model);
  const custom = tools(request);
  const pendingCommentaryRejected = rejectsPendingCommentary(request);
  const customTool = (part) => part.namespace === void 0 ? custom.get(part.name) : void 0;
  for (const message of request.messages) {
    const rawMetadata = message.role === "user" || message.role === "assistant" ? message.providerMetadata?.[providerMetadataKey] : void 0;
    const metadata = rawMetadata === void 0 ? void 0 : yield* decodeMessageMetadata(rawMetadata);
    if (message.role === "system") {
      const update = effortUpdate(message);
      if (update) {
        const last = input.at(-1);
        if (last !== void 0 && "type" in last && last.type === "configuration_update") input.pop();
        input.push({ type: "configuration_update", reasoning: { effort: update.effort ?? DEFAULT_EFFORT } });
        continue;
      }
      const tools = toolsUpdate(message);
      if (tools && adapter.lowerToolChanges) {
        input.push(...yield* adapter.lowerToolChanges(tools));
        if (message.content.length === 0) continue;
      }
      input.push({
        type: "message",
        role: "developer",
        content: joinText(yield* systemUpdateText(adapter.name, message))
      });
      continue;
    }
    if (message.role === "user") {
      const content = yield* forEach(message.content, (part) => lowerUserContent(part, request, adapter));
      if (content.length > 0)
        input.push({ type: "message", role: "user", content, id: metadata?.itemId, status: metadata?.status });
      continue;
    }
    if (message.role === "assistant") {
      const content = [];
      const reasoningItems = {};
      const hostedToolItems = /* @__PURE__ */ new Set();
      let calledTool = false;
      const flushText = () => {
        if (content.length === 0) return;
        const groups = content.reduce((groups2, part) => {
          const partMetadata = part.providerMetadata?.[providerMetadataKey];
          const id = itemID(part.providerMetadata, providerMetadataKey) ?? metadata?.itemId;
          const partPhase = messagePhase(partMetadata?.phase);
          const declared = partPhase === void 0 ? metadata?.phase : partPhase;
          const phase = calledTool && declared === "commentary" && pendingCommentaryRejected ? void 0 : declared;
          const group = groups2.at(-1);
          if (group && group.id === id && group.phase === phase) group.parts.push(part);
          else groups2.push({ id, phase, parts: [part] });
          return groups2;
        }, []);
        input.push(
          ...groups.map((group) => ({
            type: "message",
            ...group.id === void 0 ? {} : { id: group.id },
            role: "assistant",
            // Replayed text is a finished input item, even if generation was cut short.
            status: "completed",
            content: group.parts.map((part) => ({ type: "output_text", text: part.text })),
            ...group.phase === void 0 ? {} : { phase: group.phase }
          }))
        );
        content.splice(0, content.length);
      };
      for (const part of message.content) {
        if (part.type === "compaction") {
          flushText();
          if (part.provider !== request.model.provider || part.encrypted === void 0)
            return yield* invalidRequest(
              "Compaction state must be replayed to its originating provider and API"
            );
          input.push({ type: "compaction", id: part.id, encrypted_content: part.encrypted });
          continue;
        }
        if (part.type === "text") {
          content.push(part);
          continue;
        }
        if (part.type === "reasoning") {
          flushText();
          const reasoning = lowerReasoning(part, providerMetadataKey);
          if (!reasoning) continue;
          const existing = reasoning.id === void 0 ? void 0 : reasoningItems[reasoning.id];
          if (existing) {
            existing.summary.push(...reasoning.summary);
            if (typeof reasoning.encrypted_content === "string")
              existing.encrypted_content = reasoning.encrypted_content;
            continue;
          }
          if (reasoning.id !== void 0) reasoningItems[reasoning.id] = reasoning;
          input.push(reasoning);
          continue;
        }
        if (part.type === "tool-call") {
          flushText();
          if (part.providerExecuted === true) continue;
          input.push(lowerToolCall(part, providerMetadataKey, customTool(part)));
          calledTool = true;
          continue;
        }
        if (part.type === "tool-result" && part.providerExecuted === true) {
          flushText();
          const id = itemID(part.providerMetadata, providerMetadataKey);
          const hosted = part.result.type !== "json" ? void 0 : is(HostedToolItem)(part.result.value) ? part.result.value : adapter.restoreHostedToolItem?.(part.result.value);
          if (id !== void 0 && hosted?.id === id) {
            if (!hostedToolItems.has(id)) {
              input.push(hosted);
              hostedToolItems.add(id);
            }
            continue;
          }
          const content2 = part.result.type === "content" ? part.result.value : [{ type: "text", text: toolResultText(part) }];
          input.push({
            type: "message",
            role: "user",
            content: yield* forEach(content2, (item) => lowerToolResultContentItem(item, request, adapter))
          });
          continue;
        }
        if (part.type === "media") {
          flushText();
          input.push({
            type: "message",
            role: "user",
            content: [yield* lowerMedia(part, request, adapter)]
          });
          continue;
        }
        return yield* unsupportedContent(adapter.name, "assistant", [
          "text",
          "reasoning",
          "tool-call",
          "tool-result",
          "media"
        ]);
      }
      flushText();
      continue;
    }
    for (const part of message.content) {
      input.push({
        type: customTool(part) ? "custom_tool_call_output" : "function_call_output",
        call_id: part.id,
        output: yield* lowerToolResultOutput(part, request, adapter)
      });
    }
  }
  return input;
});
const lowerConversation = fnUntraced(function* (request, adapter) {
  const system = joinText(request.system);
  return {
    model: request.model.id,
    input: [
      ...system ? [{ type: "message", role: "developer", content: system }] : [],
      ...yield* lowerMessages(request, adapter)
    ]
  };
});
const lowerGeneration = (request, options = resolve(request)) => {
  const cacheKey = promptCacheKey(request);
  const parallelToolCalls = resolveParallelToolCalls(request, options);
  return {
    stream: true,
    max_output_tokens: request.maxTokens,
    temperature: request.temperature,
    top_p: request.topP,
    presence_penalty: request.presencePenalty,
    frequency_penalty: request.frequencyPenalty,
    ...options.store !== void 0 ? { store: options.store } : {},
    ...options.metadata ? { metadata: options.metadata } : {},
    ...options.safetyIdentifier ? { safety_identifier: options.safetyIdentifier } : {},
    ...options.streamOptions?.includeObfuscation !== void 0 ? { stream_options: { include_obfuscation: options.streamOptions.includeObfuscation } } : {},
    ...options.topLogprobs !== void 0 ? { top_logprobs: options.topLogprobs } : {},
    ...cacheKey ? { prompt_cache_key: cacheKey } : {},
    ...options.include ? { include: options.include } : {},
    ...options.reasoningEffort || options.reasoningSummary ? { reasoning: { effort: options.reasoningEffort, summary: options.reasoningSummary } } : {},
    ...options.textVerbosity ? { text: { verbosity: options.textVerbosity } } : {},
    ...options.serviceTier ? { service_tier: options.serviceTier } : {},
    ...options.maxToolCalls !== void 0 ? { max_tool_calls: options.maxToolCalls } : {},
    ...parallelToolCalls !== void 0 ? { parallel_tool_calls: parallelToolCalls } : {},
    ...options.truncation ? { truncation: options.truncation } : {}
  };
};
const resolveParallelToolCalls = (request, options = resolve(request)) => {
  const configured = options.parallelToolCalls;
  if (configured !== void 0) return configured;
  const disabled = request.toolChoice?.disableParallelToolUse;
  return disabled === void 0 ? void 0 : !disabled;
};
const allowedToolChoice = (options, custom) => {
  const allowed = options.allowedTools;
  if (!allowed) return void 0;
  return {
    type: "allowed_tools",
    mode: allowed.mode,
    tools: allowed.toolNames.map((name) => namedTool(name, custom))
  };
};
const fromRequestWithAdapter = fn("OpenResponses.fromRequestWithAdapter")(function* (request, adapter) {
  const definitions = flattenTools(request.tools);
  const options = resolve(request);
  const custom = tools(request);
  const updates = resolveEffortUpdates(request, options.reasoningEffort);
  return {
    ...yield* lowerConversation(updates.request, adapter),
    ...lowerGeneration(request, { ...options, reasoningEffort: updates.effort }),
    tools: definitions.length === 0 ? void 0 : yield* lowerTools(definitions, adapter, custom),
    tool_choice: allowedToolChoice(options, custom) ?? (request.toolChoice ? yield* lowerToolChoice(adapter.name, request.toolChoice, custom) : void 0)
  };
});
const fromRequest = (request) => fromRequestWithAdapter(request, BASE_ADAPTER);
const mapUsage = (usage, providerMetadataKey, ...frames) => {
  if (!usage) return void 0;
  const cached = usage.input_tokens_details?.cached_tokens;
  const cacheWrite = usage.input_tokens_details?.cache_write_tokens;
  const reasoning = usage.output_tokens_details?.reasoning_tokens;
  const nonCached = subtractTokens(usage.input_tokens, sumTokens(cached, cacheWrite));
  return new Usage({
    inputTokens: usage.input_tokens,
    outputTokens: usage.output_tokens,
    nonCachedInputTokens: nonCached,
    cacheReadInputTokens: cached,
    cacheWriteInputTokens: cacheWrite,
    reasoningTokens: reasoning,
    totalTokens: totalTokens(usage.input_tokens, usage.output_tokens, usage.total_tokens),
    ...reportedBilling(usage, ...frames),
    providerMetadata: { [providerMetadataKey]: usage }
  });
};
const decodeContentFilters = decodeUnknownOption(
  ArraySchema(
    Struct({
      source_type: optional(String$1),
      blocked: optional(Boolean),
      content_filter_raw: optional(
        ArraySchema(
          Struct({
            action: optional(String$1),
            label: optional(String$1),
            result: optional(Unknown)
          })
        )
      ),
      content_filter_results: optional(Unknown)
    })
  )
);
const contentFilterCategory = (raw) => {
  const blocked = getOrElse(decodeContentFilters(raw), () => []).filter((filter2) => filter2.blocked);
  const filter = blocked.find((item) => item.source_type === "completion") ?? blocked[0];
  if (!filter) return void 0;
  return filter.content_filter_raw?.find((rule) => rule.action === "BLOCK" && rule.result === true)?.label ?? contentFilterCategory$1(filter.content_filter_results);
};
const mapFinishReason = (event, hasFunctionCall) => {
  const reason = event.response?.incomplete_details?.reason;
  if (reason === void 0) {
    if (hasFunctionCall) return "tool-calls";
    if (event.type === "response.incomplete") return "unknown";
    return "stop";
  }
  if (reason === "max_output_tokens") return "length";
  if (reason === "content_filter") return "content-filter";
  return hasFunctionCall ? "tool-calls" : "unknown";
};
const metadataKey = (model) => model.route.providerMetadataKey ?? "openresponses";
const providerMetadata = (state, metadata) => ({
  [state.providerMetadataKey]: metadata
});
const NO_EVENTS = [];
const TERMINAL_TYPES = /* @__PURE__ */ new Set(["error", "response.completed", "response.incomplete", "response.failed"]);
const terminal = (event) => TERMINAL_TYPES.has(event.type);
const onOutputTextDelta = (state, event, id) => {
  if (!event.delta || state.message?.id !== id) return [state, NO_EVENTS];
  const events = [];
  const phase = state.message.phase;
  const metadata = providerMetadata(state, { itemId: id, ...phase === void 0 ? {} : { phase } });
  const lifecycle = textStart(state.lifecycle, events, id, metadata);
  return [{ ...state, lifecycle: textDelta(lifecycle, events, id, event.delta) }, events];
};
const onOutputTextDone = (state, event, id) => {
  if (state.message?.id === id) {
    if (state.lifecycle.text.has(id) || event.text === void 0) return [state, NO_EVENTS];
    return onOutputTextDelta(state, { ...event, delta: event.text }, id);
  }
  const events = [];
  return [{ ...state, lifecycle: textEnd(state.lifecycle, events, id) }, events];
};
const decodeMessagePart = decodeUnknownOption(
  Union([OpenResponsesOutputText, Struct({ type: tag("refusal"), refusal: String$1 })])
);
const decodeSummaryPart = decodeUnknownOption(OpenResponsesReasoningSummaryText);
const decodeReasoningPart = decodeUnknownOption(
  Struct({ type: tag("reasoning_text"), text: String$1 })
);
const joinReasoningText = (parts) => {
  if (!parts.some((part) => part !== void 0 && part.length > 0)) return void 0;
  return parts.filter((part) => part !== void 0).join("\n\n");
};
const outputItemID = (state, event) => event.output_index === void 0 ? event.item_id : state.outputItems[event.output_index] ?? event.item_id;
const ITEM_ID_PREFIX = {
  message: "msg",
  reasoning: "rs",
  function_call: "fc",
  custom_tool_call: "ctc",
  compaction: "cmp"
};
const resolveItem = (state, item, index) => ({
  ...item,
  id: (index === void 0 ? void 0 : state.outputItems[index]) ?? item.id ?? `${ITEM_ID_PREFIX[item.type] ?? "item"}_${crypto.randomUUID().replaceAll("-", "")}`
});
const normalize = (state, input) => ({
  ...input,
  item_id: input.item_id === void 0 ? void 0 : outputItemID(state, input),
  item: input.item ? resolveItem(state, input.item, input.output_index) : input.item
});
const startReasoningSummaryPart = (state, itemID2, index) => {
  const item = state.reasoningItems[itemID2];
  if (!item || index === 0 || item.summaryParts[index] !== void 0) return [state, NO_EVENTS];
  const events = [];
  const lifecycle = Object.entries(item.summaryParts).filter((entry) => entry[1] !== "concluded").reduce(
    (lifecycle2, entry) => reasoningEnd(lifecycle2, events, `${itemID2}:${entry[0]}`, providerMetadata(state, { itemId: itemID2 })),
    state.lifecycle
  );
  return [
    {
      ...state,
      lifecycle: reasoningStart(
        lifecycle,
        events,
        `${itemID2}:${index}`,
        providerMetadata(state, { itemId: itemID2, reasoningEncryptedContent: item.encryptedContent ?? null })
      ),
      reasoningItems: {
        ...state.reasoningItems,
        [itemID2]: {
          ...item,
          summaryParts: {
            ...Object.fromEntries(
              Object.entries(item.summaryParts).map(
                (entry) => entry[1] === "concluded" ? entry : [entry[0], "concluded"]
              )
            ),
            [index]: "active"
          }
        }
      }
    },
    events
  ];
};
const onReasoningDelta = (state, event, itemID2) => {
  const item = state.reasoningItems[itemID2];
  if (!event.delta || !item) return [state, NO_EVENTS];
  const index = event.summary_index ?? 0;
  if (item.summaryParts[index] === "concluded") return [state, NO_EVENTS];
  const [started, emitted] = startReasoningSummaryPart(state, itemID2, index);
  const current = started.reasoningItems[itemID2];
  if (!current) return [started, emitted];
  const events = [...emitted];
  return [
    {
      ...started,
      lifecycle: reasoningDelta(started.lifecycle, events, `${itemID2}:${index}`, event.delta),
      reasoningItems: {
        ...started.reasoningItems,
        [itemID2]: { ...current, deltaIndexes: /* @__PURE__ */ new Set([...current.deltaIndexes, index]) }
      }
    },
    events
  ];
};
const onReasoningDone = (state, event, itemID2) => {
  const item = state.reasoningItems[itemID2];
  if (!item || event.text === void 0) return [state, NO_EVENTS];
  const index = event.summary_index ?? 0;
  if (item.deltaIndexes.has(index)) return [state, NO_EVENTS];
  return onReasoningDelta(state, { ...event, delta: event.text }, itemID2);
};
const reasoningMetadata = (state, item) => providerMetadata(state, { itemId: item.id, reasoningEncryptedContent: item.encrypted_content ?? null });
const onOutputItemAdded = (state, event) => {
  const item = event.item;
  if (!item) return [state, NO_EVENTS];
  if (item.type === "message") {
    const phase = messagePhase(item.phase);
    const events2 = [];
    const lifecycle2 = [...state.lifecycle.text].filter((id) => id !== item.id).reduce((lifecycle3, id) => {
      const openPhase = state.message?.id === id ? state.message.phase : void 0;
      return textEnd(
        lifecycle3,
        events2,
        id,
        providerMetadata(state, { itemId: id, ...openPhase === void 0 ? {} : { phase: openPhase } })
      );
    }, state.lifecycle);
    return [
      {
        ...state,
        lifecycle: lifecycle2,
        message: {
          id: item.id,
          phase: phase === void 0 && state.message?.id === item.id ? state.message.phase : phase
        }
      },
      events2
    ];
  }
  if (item.type === "reasoning") {
    if (state.reasoningItems[item.id] !== void 0) return [state, NO_EVENTS];
    const events2 = [];
    return [
      {
        ...state,
        lifecycle: reasoningStart(state.lifecycle, events2, `${item.id}:0`, reasoningMetadata(state, item)),
        reasoningItems: {
          ...state.reasoningItems,
          [item.id]: {
            encryptedContent: item.encrypted_content,
            summaryParts: { 0: "active" },
            deltaIndexes: /* @__PURE__ */ new Set()
          }
        }
      },
      events2
    ];
  }
  if (item.type !== "function_call" && item.type !== "custom_tool_call" || !item.call_id) return [state, NO_EVENTS];
  if (state.tools[item.id] !== void 0) return [state, NO_EVENTS];
  const custom = item.type === "custom_tool_call";
  const metadata$1 = providerMetadata(state, metadata(item.id, custom));
  const events = [];
  const lifecycle = start(state.lifecycle);
  const tools = start$1(state.tools, item.id, {
    id: item.call_id,
    name: item.name ?? "",
    namespace: item.namespace,
    input: custom ? "" : item.arguments ?? "",
    providerMetadata: metadata$1
  });
  const opened = custom ? append(tools, item.id, streamStart(state.custom.get(item.name ?? ""), rawInput(item))) : void 0;
  return [
    { ...state, lifecycle, tools: opened?.tools ?? tools },
    [
      ...events,
      LLMEvent.toolInputStart({
        id: item.call_id,
        name: item.name ?? "",
        namespace: item.namespace,
        providerMetadata: metadata$1
      }),
      ...opened?.events ?? []
    ]
  ];
};
const rawInput = (item) => typeof item.input === "string" ? item.input : "";
const onReasoningSummaryPartAdded = (state, event) => {
  if (event.item_id === void 0 || event.summary_index === void 0) return [state, NO_EVENTS];
  return startReasoningSummaryPart(state, event.item_id, event.summary_index);
};
const onReasoningSummaryPartDone = (state, event) => {
  if (event.item_id === void 0 || event.summary_index === void 0) return [state, NO_EVENTS];
  const item = state.reasoningItems[event.item_id];
  if (!item) return [state, NO_EVENTS];
  if (item.summaryParts[event.summary_index] !== "active") return [state, NO_EVENTS];
  return [
    {
      ...state,
      reasoningItems: {
        ...state.reasoningItems,
        [event.item_id]: {
          ...item,
          summaryParts: {
            ...item.summaryParts,
            [event.summary_index]: "can-conclude"
          }
        }
      }
    },
    NO_EVENTS
  ];
};
const onFunctionCallArgumentsDelta = fnUntraced(function* (state, event) {
  if (event.item_id === void 0) return [state, NO_EVENTS];
  const tool = state.tools[event.item_id];
  if (!tool) return [state, NO_EVENTS];
  const final = event.type === "response.function_call_arguments.done" ? event.arguments : void 0;
  if (event.type === "response.function_call_arguments.done" && final === void 0)
    return [state, NO_EVENTS];
  if (final !== void 0 && !final.startsWith(tool.input))
    return [
      { ...state, tools: start$1(state.tools, event.item_id, { ...tool, input: final }) },
      NO_EVENTS
    ];
  const delta = final === void 0 ? event.delta : final.slice(tool.input.length);
  if (!delta) return [state, NO_EVENTS];
  const result = appendExisting(
    state.id,
    state.tools,
    event.item_id,
    delta,
    `${state.name} tool argument delta is missing its tool call`
  );
  if (isError(result)) return yield* result;
  const events = [];
  const lifecycle = result.events.length ? start(state.lifecycle) : state.lifecycle;
  events.push(...result.events);
  return [{ ...state, lifecycle, tools: result.tools }, events];
});
const onOutputItemDone = fnUntraced(function* (state, item) {
  if (!item) return [state, NO_EVENTS];
  if (item.type === "compaction") {
    if (typeof item.encrypted_content !== "string")
      return yield* eventError(state.id, "Compaction output is missing its encrypted content");
    if (state.completedCompactions.has(item.id)) return [state, NO_EVENTS];
    const events = [];
    const lifecycle = start(state.lifecycle);
    events.push(
      LLMEvent.compaction({
        provider: state.provider,
        id: item.id,
        encrypted: item.encrypted_content
      })
    );
    return [
      { ...state, lifecycle, completedCompactions: /* @__PURE__ */ new Set([...state.completedCompactions, item.id]) },
      events
    ];
  }
  if (item.type === "message") {
    const active = state.message?.id === item.id;
    const itemPhase = messagePhase(item.phase);
    const phase = itemPhase === void 0 && active ? state.message?.phase : itemPhase;
    const parts = Array.isArray(item.content) ? item.content : [];
    const content = [];
    for (const part of parts) {
      const decoded = getOrUndefined(decodeMessagePart(part));
      if (!decoded) continue;
      content.push(decoded.type === "output_text" ? decoded.text : decoded.refusal);
    }
    const text = content.length > 0 ? content.join("") : void 0;
    const metadata = providerMetadata(state, { itemId: item.id, ...phase === void 0 ? {} : { phase } });
    const events = [];
    const lifecycle = text ? textStart(state.lifecycle, events, item.id, metadata) : state.lifecycle;
    return [
      {
        ...state,
        lifecycle: textEnd(lifecycle, events, item.id, metadata, text),
        message: active ? void 0 : state.message
      },
      events
    ];
  }
  if (item.type === "function_call" || item.type === "custom_tool_call") {
    if (!item.call_id || !item.name) return [state, NO_EVENTS];
    const custom = item.type === "custom_tool_call";
    const metadata$1 = providerMetadata(state, metadata(item.id, custom));
    const registered = state.tools[item.id] !== void 0;
    const started = registered ? state.tools : start$1(state.tools, item.id, {
      id: item.call_id,
      name: item.name,
      namespace: item.namespace,
      providerMetadata: metadata$1
    });
    const closed = custom ? close(started, [item.id], state.custom, state.providerMetadataKey, rawInput(item)) : void 0;
    const result = yield* finish(
      state.id,
      closed?.tools ?? started,
      item.id,
      custom ? void 0 : item.arguments
    );
    const events = [];
    const finished = [...closed?.events ?? [], ...result.events ?? []];
    const resultEvents = registered || finished.length === 0 ? finished : [
      LLMEvent.toolInputStart({
        id: item.call_id,
        name: item.name,
        namespace: item.namespace,
        providerMetadata: metadata$1
      }),
      ...finished
    ];
    const lifecycle = resultEvents.length ? start(state.lifecycle) : state.lifecycle;
    events.push(...resultEvents);
    return [
      {
        ...state,
        lifecycle,
        hasFunctionCall: resultEvents.some((event) => LLMEvent.is.toolCall(event) || LLMEvent.is.toolInputError(event)) || state.hasFunctionCall,
        tools: result.tools
      },
      events
    ];
  }
  if (item.type === "reasoning") {
    const metadata = reasoningMetadata(state, item);
    const summaryParts = Array.isArray(item.summary) ? item.summary : [];
    const summary = [];
    for (const part of summaryParts) {
      const decoded = getOrUndefined(decodeSummaryPart(part));
      summary.push(decoded?.text);
    }
    const reasoningParts = Array.isArray(item.content) ? item.content : [];
    const content = [];
    for (const part of reasoningParts) {
      const decoded = getOrUndefined(decodeReasoningPart(part));
      if (decoded) content.push(decoded.text);
    }
    const itemText = joinReasoningText(summary) ?? joinReasoningText(content);
    const events = [];
    const reasoningItem = state.reasoningItems[item.id];
    if (reasoningItem) {
      const fragments = Object.entries(reasoningItem.summaryParts);
      let lifecycle2 = state.lifecycle;
      for (const [index, status] of fragments) {
        if (status === "concluded") continue;
        const finalText = fragments.length === 1 ? itemText : summary[Number(index)];
        lifecycle2 = reasoningEnd(lifecycle2, events, `${item.id}:${index}`, metadata, finalText || void 0);
      }
      const reasoningItems = { ...state.reasoningItems };
      delete reasoningItems[item.id];
      return [{ ...state, lifecycle: lifecycle2, reasoningItems }, events];
    }
    const lifecycle = start(state.lifecycle);
    events.push(LLMEvent.reasoningStart({ id: item.id, providerMetadata: metadata }));
    events.push(LLMEvent.reasoningEnd({ id: item.id, providerMetadata: metadata, text: itemText }));
    return [{ ...state, lifecycle }, events];
  }
  return [state, NO_EVENTS];
});
const onResponseFinish = fnUntraced(function* (state, event) {
  let current = state;
  const events = [];
  if (event.type === "response.completed") {
    for (const item of (event.response?.output ?? []).map((item2, index) => resolveItem(state, item2, index))) {
      if (item.type === "compaction" && state.lifecycle.started && !state.completedCompactions.has(item.id))
        return yield* eventError(
          state.id,
          "Cannot recover a compaction checkpoint after output has been emitted"
        );
      const recoverable = item.type === "compaction" || (item.type === "function_call" || item.type === "custom_tool_call") && current.tools[item.id] !== void 0;
      if (!recoverable) continue;
      const [next, emitted] = yield* onOutputItemDone(current, item);
      current = next;
      events.push(...emitted);
    }
    const open = close(
      current.tools,
      Object.keys(current.tools).filter(
        (key) => current.tools[key]?.providerMetadata?.[current.providerMetadataKey]?.custom === true
      ),
      current.custom,
      current.providerMetadataKey
    );
    events.push(...open.events);
    const pending = yield* finishAll(current.id, open.tools);
    current = {
      ...current,
      tools: pending.tools,
      hasFunctionCall: current.hasFunctionCall || pending.events.some((event2) => LLMEvent.is.toolCall(event2) || LLMEvent.is.toolInputError(event2))
    };
    events.push(...pending.events);
  }
  const reason = mapFinishReason(event, current.hasFunctionCall);
  const lifecycle = finish$1(current.lifecycle, events, {
    reason,
    raw: event.response?.incomplete_details?.reason,
    ...reason === "content-filter" ? { detail: contentFilterCategory(event.response?.content_filters) } : {},
    // Copilot reports its billing on the terminal event, beside `response`.
    usage: mapUsage(event.response?.usage, current.providerMetadataKey, event, event.response),
    providerMetadata: event.response?.id || event.response?.service_tier ? providerMetadata(current, {
      responseId: event.response.id,
      serviceTier: event.response.service_tier
    }) : void 0
  });
  return [{ ...current, lifecycle }, events];
});
const errorDetail = (event) => {
  const raw = event.error ?? event.response?.error;
  const nested = typeof raw === "string" ? { message: raw } : isRecord(raw) ? raw : void 0;
  return {
    message: asText(event.message) ?? asText(nested?.message),
    code: asText(event.code) ?? asText(nested?.code)
  };
};
const providerFailure = (event, fallback, body = encodeJson(event)) => {
  const detail = errorDetail(event);
  const summary = detail.message && detail.code ? `${detail.code}: ${detail.message}` : detail.message ?? detail.code;
  const message = summary ?? (body === "{}" ? fallback : body);
  const status = typeof event.status === "number" ? event.status : typeof event.status_code === "number" ? event.status_code : void 0;
  const reason = event.type === "error" && event.error === void 0 && event.response === void 0 && summary === void 0 && status === void 0 ? new ProviderInternalError({ message, body }) : classifyProviderFailure({ message, status, rawBody: body });
  return new AIError({ reason });
};
const step = (state, event) => {
  if (event.type === "response.output_text.delta" || event.type === "response.output_text.done") {
    if (event.item_id === void 0) return eventError(state.id, `${event.type} is missing item_id`);
    return succeed(
      event.type === "response.output_text.delta" ? onOutputTextDelta(state, event, event.item_id) : onOutputTextDone(state, event, event.item_id)
    );
  }
  if (event.type === "response.refusal.delta" || event.type === "response.refusal.done") {
    const value = event.type === "response.refusal.delta" ? event.delta : event.refusal;
    if (event.item_id === void 0 || typeof value !== "string")
      return eventError(state.id, `${event.type} is malformed`);
    return succeed(
      event.type === "response.refusal.delta" ? onOutputTextDelta(state, event, event.item_id) : onOutputTextDone(state, { ...event, text: value }, event.item_id)
    );
  }
  if (event.type === "response.reasoning.delta" || event.type === "response.reasoning_summary_text.delta") {
    if (event.item_id === void 0) return eventError(state.id, `${event.type} is missing item_id`);
    return succeed(onReasoningDelta(state, event, event.item_id));
  }
  if (event.type === "response.reasoning.done" || event.type === "response.reasoning_summary_text.done" || event.type === "response.reasoning_text.done") {
    if (event.item_id === void 0) return eventError(state.id, `${event.type} is missing item_id`);
    return succeed(onReasoningDone(state, event, event.item_id));
  }
  if (event.type === "response.reasoning_summary_part.added")
    return event.item_id !== void 0 ? succeed(onReasoningSummaryPartAdded(state, event)) : eventError(state.id, `${event.type} is missing item_id`);
  if (event.type === "response.reasoning_summary_part.done")
    return event.item_id !== void 0 ? succeed(onReasoningSummaryPartDone(state, event)) : eventError(state.id, `${event.type} is missing item_id`);
  if (event.type === "response.output_item.added") {
    if (event.item?.type === "reasoning" && state.reasoningItems[event.item.id] === void 0 && state.lifecycle.reasoning.size > 0)
      return eventError(state.id, `${event.type} started reasoning before the previous item ended`);
    return succeed(
      onOutputItemAdded(
        event.output_index !== void 0 && event.item ? { ...state, outputItems: { ...state.outputItems, [event.output_index]: event.item.id } } : state,
        event
      )
    );
  }
  if (event.type === "response.function_call_arguments.delta" || event.type === "response.function_call_arguments.done")
    return event.item_id !== void 0 ? onFunctionCallArgumentsDelta(state, event) : eventError(state.id, `${event.type} is missing item_id`);
  if (event.type === "response.custom_tool_call_input.delta")
    return event.item_id !== void 0 ? onFunctionCallArgumentsDelta(state, {
      ...event,
      type: "response.function_call_arguments.delta",
      delta: streamDelta(event.delta ?? "")
    }) : eventError(state.id, `${event.type} is missing item_id`);
  if (event.type === "response.output_item.done") return onOutputItemDone(state, event.item);
  if (event.type === "response.completed" || event.type === "response.incomplete") return onResponseFinish(state, event);
  if (event.type === "response.failed") return providerFailure(event, `${state.name} response failed`);
  if (event.type === "error") return providerFailure(event, `${state.name} stream error`);
  return succeed([state, NO_EVENTS]);
};
const initial = (request, adapter = BASE_ADAPTER) => ({
  provider: request.model.provider,
  completedCompactions: /* @__PURE__ */ new Set(),
  id: adapter.id,
  name: adapter.name,
  providerMetadataKey: metadataKey(request.model),
  hasFunctionCall: false,
  tools: empty(),
  custom: tools(request),
  lifecycle: initial$1(),
  outputItems: {},
  message: void 0,
  reasoningItems: {}
});
const protocol = make({
  id: ADAPTER,
  body: {
    schema: OpenResponsesBody,
    from: fromRequest
  },
  stream: {
    event: jsonEvent(Event),
    initial,
    step: (state, event) => step(state, normalize(state, event)),
    terminal
  },
  // Not every Open Responses server accepts `configuration_update`, so only models that opt in get it.
  supportsEffortUpdates: (request) => request.model.capabilities?.reasoning?.updates === true
});
const httpTransport = sseJson.with();

export { AdditionalTools, CompactionItem, ConfigurationUpdate, CustomTool, Event, HostedTool, HostedToolItem, HostedToolReplay, InputItem, MessageMetadata, MessagePhase, OpenResponsesBody, OpenResponsesInputFile, OpenResponsesInputImage, OpenResponsesInputText, OpenResponsesOutputText, OpenResponsesReasoningItem, OpenResponsesUsage, PATH, StreamItem, Tool, ToolChoice, allowedToolChoice, coreFields, decodeChannelEvent, errorDetail, fromRequest, fromRequestWithAdapter, httpTransport, initial, lowerConversation, lowerCustomTool, lowerGeneration, lowerMessages, lowerTool, lowerToolChoice, lowerTools, mapUsage, metadataKey, namedTool, normalize, onReasoningDelta, onReasoningDone, protocol, providerFailure, providerMetadata, resolveParallelToolCalls, step, terminal };
