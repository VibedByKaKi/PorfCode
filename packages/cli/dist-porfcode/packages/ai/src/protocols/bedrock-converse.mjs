import * as BedrockConverse from "./bedrock-converse.mjs";
import { Route } from '../route/client.mjs';
import { path } from '../route/endpoint.mjs';
import { make } from '../route/protocol.mjs';
import '../schema/ids.mjs';
import '../schema/options.mjs';
import '../schema/messages.mjs';
import { LLMEvent, Usage } from '../schema/events.mjs';
import { AIError } from '../schema/errors.mjs';
import { framing as framing$1, Frame } from './bedrock-event-stream.mjs';
import { classifyProviderFailure } from '../provider-error.mjs';
import { JsonObject, knownString, optionalArray, toolResultText, toolFileMedia, wrappedSystemUpdate, supportsContent, unsupportedContent, validateWith, flattenTools, fitThinkingBudget, matchToolChoice, eventError, sumTokens, totalTokens } from './shared.mjs';
import { auth } from './utils/bedrock-auth.mjs';
import { CachePointBlock, block, breakpoints, BEDROCK_BREAKPOINT_CAP } from './utils/bedrock-cache.mjs';
import { warnDropped } from './utils/cache.mjs';
import { ImageBlock, DocumentBlock, lower } from './utils/bedrock-media.mjs';
import { THINKING_BINDING_BETA, supportsThinkingBlockBinding, claudeVersion } from './utils/claude-model.mjs';
import { initial, start, textDelta, reasoningDelta, reasoningStart, reasoningEnd, textEnd, finish as finish$1 } from './utils/lifecycle.mjs';
import { normalizer } from './utils/mistral-tool-id.mjs';
import { empty, start as start$1, append, finish } from './utils/tool-stream.mjs';
import { concatBytes } from '../utils/bytes.mjs';
import { decodeTo, Struct, optional, String as String$1, Unknown, Number as Number$1, Union, Literals, Array as ArraySchema, Literal, toTaggedUnion, Record, is, decodeUnknownEffect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fnUntraced, fn, succeed, gen, fromResult, mapError } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { encodeJson } from '../utils/json.mjs';
import { decode, encode } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/encoding/Base64.mjs';
import { isRecord } from '../utils/record.mjs';

const ADAPTER = "bedrock-converse";
const BedrockTextBlock = Struct({
  text: String$1
});
const BedrockToolUseBlock = Struct({
  toolUse: Struct({
    toolUseId: String$1,
    name: String$1,
    input: Unknown
  })
});
const BedrockToolResultContentItem = Union([
  Struct({ text: String$1 }),
  Struct({ json: Unknown }),
  ImageBlock,
  DocumentBlock
]);
const BedrockToolResultBlock = Struct({
  toolResult: Struct({
    toolUseId: String$1,
    content: ArraySchema(BedrockToolResultContentItem),
    status: optional(Literals(["success", "error"]))
  })
});
const BedrockReasoningBlock = Struct({
  reasoningContent: Union([
    Struct({
      reasoningText: Struct({
        text: String$1,
        signature: optional(String$1)
      })
    }),
    Struct({ redactedContent: String$1 })
  ])
});
const BedrockUserBlock = Union([
  BedrockTextBlock,
  ImageBlock,
  DocumentBlock,
  BedrockToolResultBlock,
  CachePointBlock
]);
const BedrockAssistantBlock = Union([
  BedrockTextBlock,
  BedrockReasoningBlock,
  BedrockToolUseBlock,
  CachePointBlock
]);
const BedrockMessage = Union([
  Struct({ role: Literal("user"), content: ArraySchema(BedrockUserBlock) }),
  Struct({ role: Literal("assistant"), content: ArraySchema(BedrockAssistantBlock) })
]).pipe(toTaggedUnion("role"));
const BedrockSystemBlock = Union([BedrockTextBlock, CachePointBlock]);
const BedrockToolSpec = Struct({
  toolSpec: Struct({
    name: String$1,
    description: optional(String$1),
    inputSchema: Struct({
      json: JsonObject
    })
  })
});
const BedrockTool = Union([BedrockToolSpec, CachePointBlock]);
const BedrockToolChoice = Union([
  Struct({ auto: Struct({}) }),
  Struct({ any: Struct({}) }),
  Struct({ tool: Struct({ name: String$1 }) })
]);
const ServiceTierType = knownString();
const GuardrailTrace = knownString();
const GuardrailStreamProcessingMode = knownString();
const TextFormatType = knownString();
const BedrockBodyFields = {
  modelId: String$1,
  messages: ArraySchema(BedrockMessage),
  system: optionalArray(BedrockSystemBlock),
  inferenceConfig: optional(
    Struct({
      maxTokens: optional(Number$1),
      temperature: optional(Number$1),
      topP: optional(Number$1),
      stopSequences: optionalArray(String$1)
    })
  ),
  toolConfig: optional(
    Struct({
      tools: ArraySchema(BedrockTool),
      toolChoice: optional(BedrockToolChoice)
    })
  ),
  additionalModelRequestFields: optional(JsonObject),
  serviceTier: optional(Struct({ type: ServiceTierType })),
  guardrailConfig: optional(
    Struct({
      guardrailIdentifier: String$1,
      guardrailVersion: String$1,
      trace: optional(GuardrailTrace),
      streamProcessingMode: optional(GuardrailStreamProcessingMode)
    })
  ),
  outputConfig: optional(
    Struct({
      textFormat: Struct({
        type: TextFormatType,
        structure: Struct({
          jsonSchema: Struct({
            schema: String$1,
            name: optional(String$1),
            description: optional(String$1)
          })
        })
      })
    })
  ),
  requestMetadata: optional(Record(String$1, String$1))
};
const BedrockConverseBody = Struct(BedrockBodyFields);
const BedrockUsageSchema = Struct({
  inputTokens: optional(Number$1),
  outputTokens: optional(Number$1),
  totalTokens: optional(Number$1),
  cacheReadInputTokens: optional(Number$1),
  cacheWriteInputTokens: optional(Number$1)
});
const BedrockStreamException = Struct({
  message: optional(String$1),
  originalMessage: optional(String$1),
  originalStatusCode: optional(Number$1)
});
const BedrockEvent = Struct({
  messageStart: optional(Struct({ role: String$1 })),
  contentBlockStart: optional(
    Struct({
      contentBlockIndex: Number$1,
      start: optional(
        Struct({
          toolUse: optional(Struct({ toolUseId: String$1, name: String$1 }))
        })
      )
    })
  ),
  contentBlockDelta: optional(
    Struct({
      contentBlockIndex: Number$1,
      delta: optional(
        Struct({
          text: optional(String$1),
          toolUse: optional(Struct({ input: String$1 })),
          reasoningContent: optional(
            Struct({
              text: optional(String$1),
              signature: optional(String$1),
              // Blob fields in Bedrock's JSON event stream are base64 strings.
              redactedContent: optional(String$1),
              // Vercel's Bedrock provider exposes the same delta under
              // Anthropic's shorter `data` spelling.
              data: optional(String$1)
            })
          )
        })
      )
    })
  ),
  contentBlockStop: optional(Struct({ contentBlockIndex: Number$1 })),
  messageStop: optional(
    Struct({
      stopReason: String$1,
      additionalModelResponseFields: optional(Unknown)
    })
  ),
  metadata: optional(
    Struct({
      usage: optional(BedrockUsageSchema),
      metrics: optional(Unknown)
    })
  ),
  exception: optional(Struct({ type: String$1, details: BedrockStreamException }))
});
const lowerToolSpec = (tool) => ({
  toolSpec: {
    name: tool.name,
    ...tool.description.trim().length > 0 ? { description: tool.description } : {},
    inputSchema: { json: tool.inputSchema }
  }
});
const lowerTools = (breakpoints, tools) => {
  const result = [];
  for (const tool of tools) {
    result.push(lowerToolSpec(tool));
    const cachePoint = block(breakpoints, tool.cache);
    if (cachePoint) result.push(cachePoint);
  }
  return result;
};
const textWithCache = (breakpoints, text, cache) => {
  const cachePoint = block(breakpoints, cache);
  return cachePoint ? [{ text }, cachePoint] : [{ text }];
};
const lowerToolChoice = (toolChoice) => matchToolChoice("Bedrock Converse", toolChoice, {
  auto: () => ({ auto: {} }),
  none: () => void 0,
  required: () => ({ any: {} }),
  tool: (name) => ({ tool: { name } })
});
const providerMetadata = (key, metadata) => ({ [key]: metadata });
const reasoningSignature = (part, providerMetadataKey) => {
  const metadata = part.providerMetadata?.[providerMetadataKey];
  if (part.encrypted !== void 0) return part.encrypted;
  if (typeof metadata?.signature === "string") return metadata.signature;
};
const reasoningRedactedData = (part, providerMetadataKey) => {
  const metadata = part.providerMetadata?.[providerMetadataKey];
  if (typeof metadata?.redactedData === "string") return metadata.redactedData;
};
const removeEmptyToolInputKeys = (input) => {
  if (Array.isArray(input)) return input.map(removeEmptyToolInputKeys);
  if (!isRecord(input)) return input;
  return Object.fromEntries(
    Object.entries(input).flatMap(([key, value]) => key === "" ? [] : [[key, removeEmptyToolInputKeys(value)]])
  );
};
const lowerToolCall = (part, normalizeID) => ({
  toolUse: {
    toolUseId: normalizeID(part.id),
    // Converse rejects replayed names over 64 characters; flattenRequest already fixed invalid characters.
    name: part.name.slice(0, 64),
    input: removeEmptyToolInputKeys(part.input)
  }
});
const lowerToolResultContent = fnUntraced(function* (part, documentNames) {
  if (part.result.type === "text" || part.result.type === "error")
    return [{ text: toolResultText(part) }];
  if (part.result.type === "json") return [{ json: part.result.value }];
  const content = [];
  for (const item of part.result.value) {
    if (item.type === "text") {
      content.push({ text: item.text });
      continue;
    }
    const media = yield* lower(toolFileMedia(item), documentNames);
    content.push(...media);
  }
  return content;
});
const lowerToolResult = fnUntraced(function* (part, documentNames, normalizeID) {
  return {
    toolResult: {
      toolUseId: normalizeID(part.id),
      content: yield* lowerToolResultContent(part, documentNames),
      status: part.result.type === "error" ? "error" : "success"
    }
  };
});
const keepToolImagesInline = (id) => id.includes("anthropic.claude-") || id.includes("amazon.nova-");
const lowerMessages = fnUntraced(function* (request, breakpoints) {
  const messages = [];
  const documentNames = /* @__PURE__ */ new Set();
  const normalizeID = request.model.id.includes("mistral.") ? normalizer(request) : (id) => id;
  const providerMetadataKey = request.model.route.providerMetadataKey ?? request.model.provider;
  const hoistImages = !keepToolImagesInline(request.model.id);
  const pendingImages = [];
  const flushImages = () => {
    if (pendingImages.length === 0) return;
    const previous = messages.at(-1);
    if (previous?.role === "user")
      messages[messages.length - 1] = { role: "user", content: [...previous.content, ...pendingImages] };
    pendingImages.length = 0;
  };
  for (const message of request.messages) {
    if (message.role !== "tool") flushImages();
    if (message.role === "system") {
      const part = yield* wrappedSystemUpdate("Bedrock Converse", message);
      const content2 = textWithCache(breakpoints, part.text, part.cache);
      const previous2 = messages.at(-1);
      if (previous2?.role === "user")
        messages[messages.length - 1] = { role: "user", content: [...previous2.content, ...content2] };
      else messages.push({ role: "user", content: content2 });
      continue;
    }
    if (message.role === "user") {
      const content2 = [];
      for (const part of message.content) {
        if (part.type === "text") {
          content2.push(...textWithCache(breakpoints, part.text, part.cache));
          continue;
        }
        if (part.type === "media") {
          content2.push(...yield* lower(part, documentNames));
          continue;
        }
      }
      const previous2 = messages.at(-1);
      if (previous2?.role === "user")
        messages[messages.length - 1] = { role: "user", content: [...previous2.content, ...content2] };
      else messages.push({ role: "user", content: content2 });
      continue;
    }
    if (message.role === "assistant") {
      const content2 = [];
      for (const part of message.content) {
        if (!supportsContent(part, ["text", "reasoning", "tool-call"]))
          return yield* unsupportedContent("Bedrock Converse", "assistant", [
            "text",
            "reasoning",
            "tool-call"
          ]);
        if (part.type === "text") {
          content2.push(...textWithCache(breakpoints, part.text, part.cache));
          continue;
        }
        if (part.type === "reasoning") {
          const signature = reasoningSignature(part, providerMetadataKey);
          const redactedData = reasoningRedactedData(part, providerMetadataKey);
          if (signature === void 0 && redactedData !== void 0) {
            content2.push({ reasoningContent: { redactedContent: redactedData } });
            continue;
          }
          if (signature === void 0 || signature.trim().length === 0) continue;
          content2.push({ reasoningContent: { reasoningText: { text: part.text, signature } } });
          continue;
        }
        if (part.type === "tool-call") {
          content2.push(lowerToolCall(part, normalizeID));
          continue;
        }
      }
      if (content2.length > 0) messages.push({ role: "assistant", content: content2 });
      continue;
    }
    const content = [];
    for (const part of message.content) {
      const result = yield* lowerToolResult(part, documentNames, normalizeID);
      const images = hoistImages ? result.toolResult.content.filter((item) => "image" in item) : [];
      const nonImageContent = result.toolResult.content.filter((item) => !("image" in item));
      content.push(
        images.length === 0 ? result : {
          toolResult: {
            ...result.toolResult,
            content: nonImageContent.length > 0 ? nonImageContent : [{ text: "See attached image." }]
          }
        }
      );
      pendingImages.push(...images);
      const cachePoint = block(breakpoints, part.cache);
      if (cachePoint) content.push(cachePoint);
    }
    const previous = messages.at(-1);
    if (previous?.role === "user")
      messages[messages.length - 1] = { role: "user", content: [...previous.content, ...content] };
    else messages.push({ role: "user", content });
  }
  flushImages();
  return messages;
});
const lowerSystem = (breakpoints, system) => {
  const content = system.filter((part) => part.text.length > 0).flatMap((part) => textWithCache(breakpoints, part.text, part.cache));
  return content.length === 0 ? void 0 : content;
};
const isNova2 = (model) => /\bamazon\.nova-2-/.test(model.id);
const isHighReasoningEffort = is(
  Struct({
    additionalModelRequestFields: Struct({
      reasoningConfig: Struct({ maxReasoningEffort: Literal("high") })
    })
  })
);
const supportsAdaptiveThinking = (model) => {
  const version = claudeVersion(model.id);
  return version !== void 0 && (version.major > 4 || version.major === 4 && version.minor >= 6);
};
const effortFields = (model, effort) => {
  if (model.id.includes("anthropic")) return { output_config: { effort } };
  if (model.id.includes("openai.gpt-oss")) return { reasoning_effort: effort };
  if (model.id.includes("openai.") || model.id.includes("xai.")) return { reasoning: { effort } };
  return { reasoningConfig: { type: "enabled", maxReasoningEffort: effort } };
};
const Options = Struct({
  /** Claude thinking. `adaptive` and `disabled` apply to Claude models only. */
  thinking: optional(
    Union([
      Struct({ type: Literal("enabled"), budgetTokens: Number$1 }),
      Struct({
        type: Literal("adaptive"),
        display: optional(knownString())
      }),
      Struct({ type: Literal("disabled") })
    ])
  ),
  /** Reasoning effort, sent in the field each model family reads. */
  effort: optional(knownString()),
  serviceTier: optional(ServiceTierType),
  /** Constrains the response text to a JSON schema. */
  outputFormat: optional(
    Struct({
      type: TextFormatType,
      schema: JsonObject,
      name: optional(String$1),
      description: optional(String$1)
    })
  ),
  guardrail: optional(
    Struct({
      identifier: String$1,
      version: String$1,
      trace: optional(GuardrailTrace),
      streamProcessingMode: optional(GuardrailStreamProcessingMode)
    })
  ),
  /** Key-value pairs for filtering invocation logs. */
  requestMetadata: optional(Record(String$1, String$1))
});
const decodeOptions = validateWith(decodeUnknownEffect(Options));
const MIN_THINKING_BUDGET = 1024;
const isThinkingDisabled = is(
  Struct({
    additionalModelRequestFields: Struct({
      thinking: Struct({ type: Literals(["disabled", "between_tools"]) })
    })
  })
);
const applyThinkingBindingDefault = (request, thinking) => {
  if (thinking?.type === "disabled" || isThinkingDisabled(request.http?.body)) return thinking;
  if (!supportsThinkingBlockBinding(request.model)) return thinking;
  return {
    ...thinking ?? { type: "adaptive" },
    block_binding: { prefix_mismatch_behavior: "drop_block" }
  };
};
const fromRequest = fn("BedrockConverse.fromRequest")(function* (request) {
  const toolChoice = request.toolChoice ? yield* lowerToolChoice(request.toolChoice) : void 0;
  const definitions = flattenTools(request.tools);
  const options = yield* decodeOptions(request.providerOptions ?? {});
  const maxTokens = isNova2(request.model) && (options.effort === "high" || isHighReasoningEffort(request.http?.body)) ? void 0 : request.maxTokens;
  const thinking = applyThinkingBindingDefault(
    request,
    (() => {
      if (options.thinking?.type === "enabled")
        return {
          type: "enabled",
          budget_tokens: fitThinkingBudget(
            options.thinking.budgetTokens,
            maxTokens,
            MIN_THINKING_BUDGET
          )
        };
      if (options.thinking !== void 0) return options.thinking;
      if (options.effort !== void 0 && supportsAdaptiveThinking(request.model)) return { type: "adaptive" };
    })()
  );
  const additionalModelRequestFields = {
    ...request.topK === void 0 ? {} : { top_k: request.topK },
    ...thinking === void 0 ? {} : { thinking },
    ...options.effort === void 0 ? {} : effortFields(request.model, options.effort),
    // Converse takes Anthropic betas in the body, and Bedrock rejects `block_binding` without this one.
    ...thinking?.block_binding === void 0 ? {} : { anthropic_beta: [THINKING_BINDING_BETA] }
  };
  const breakpoints$1 = breakpoints(request.model);
  const toolConfig = (() => {
    if (definitions.length === 0) return void 0;
    return {
      tools: lowerTools(breakpoints$1, definitions),
      // Converse has no native "none". Keep definitions stable for prompt
      // caching and omit only the unsupported choice.
      toolChoice
    };
  })();
  const system = lowerSystem(breakpoints$1, request.system);
  const messages = yield* lowerMessages(request, breakpoints$1);
  yield* warnDropped(breakpoints$1, "Bedrock Converse", BEDROCK_BREAKPOINT_CAP);
  const inferenceConfig = (() => {
    if (maxTokens === void 0 && request.temperature === void 0 && request.topP === void 0 && (request.stop === void 0 || request.stop.length === 0))
      return void 0;
    return {
      maxTokens,
      temperature: request.temperature,
      topP: request.topP,
      stopSequences: request.stop
    };
  })();
  return {
    modelId: request.model.id,
    messages,
    system,
    inferenceConfig,
    toolConfig,
    // Converse's base inferenceConfig has no topK, thinking or effort; models accept them
    // as model-specific fields, so they go through additionalModelRequestFields.
    additionalModelRequestFields: Object.keys(additionalModelRequestFields).length === 0 ? void 0 : additionalModelRequestFields,
    serviceTier: options.serviceTier === void 0 ? void 0 : { type: options.serviceTier },
    guardrailConfig: options.guardrail === void 0 ? void 0 : {
      guardrailIdentifier: options.guardrail.identifier,
      guardrailVersion: options.guardrail.version,
      trace: options.guardrail.trace,
      streamProcessingMode: options.guardrail.streamProcessingMode
    },
    outputConfig: options.outputFormat === void 0 ? void 0 : {
      textFormat: {
        type: options.outputFormat.type,
        structure: {
          jsonSchema: {
            schema: encodeJson(options.outputFormat.schema),
            name: options.outputFormat.name,
            description: options.outputFormat.description
          }
        }
      }
    },
    requestMetadata: options.requestMetadata
  };
});
const mapFinishReason = (reason) => {
  if (reason === "end_turn" || reason === "stop_sequence") return "stop";
  if (reason === "max_tokens" || reason === "model_context_window_exceeded") return "length";
  if (reason === "tool_use") return "tool-calls";
  if (reason === "content_filtered" || reason === "guardrail_intervened") return "content-filter";
  return "unknown";
};
const mapUsage = (usage, providerMetadataKey) => {
  if (!usage) return void 0;
  const inputTokens = sumTokens(
    usage.inputTokens,
    usage.cacheReadInputTokens,
    usage.cacheWriteInputTokens
  );
  return new Usage({
    inputTokens,
    outputTokens: usage.outputTokens,
    nonCachedInputTokens: usage.inputTokens,
    cacheReadInputTokens: usage.cacheReadInputTokens,
    cacheWriteInputTokens: usage.cacheWriteInputTokens,
    totalTokens: totalTokens(inputTokens, usage.outputTokens, usage.totalTokens),
    providerMetadata: { [providerMetadataKey]: usage }
  });
};
const encodeRedactedContent = (chunks) => encode(concatBytes(chunks));
const step = (state, event) => gen(function* () {
  if (event.contentBlockStart?.start?.toolUse) {
    const index = event.contentBlockStart.contentBlockIndex;
    const events = [];
    const lifecycle = start(state.lifecycle);
    return [
      {
        ...state,
        lifecycle,
        tools: start$1(state.tools, index, {
          id: event.contentBlockStart.start.toolUse.toolUseId,
          name: event.contentBlockStart.start.toolUse.name
        })
      },
      [
        ...events,
        LLMEvent.toolInputStart({
          id: event.contentBlockStart.start.toolUse.toolUseId,
          name: event.contentBlockStart.start.toolUse.name
        })
      ]
    ];
  }
  if (event.contentBlockDelta?.delta?.text) {
    const events = [];
    return [
      {
        ...state,
        lifecycle: textDelta(
          state.lifecycle,
          events,
          `text-${event.contentBlockDelta.contentBlockIndex}`,
          event.contentBlockDelta.delta.text
        )
      },
      events
    ];
  }
  if (event.contentBlockDelta?.delta?.reasoningContent) {
    const index = event.contentBlockDelta.contentBlockIndex;
    const reasoning = event.contentBlockDelta.delta.reasoningContent;
    const events = [];
    const redactedChunk = yield* (() => {
      if (reasoning.redactedContent === void 0) return succeed(void 0);
      return fromResult(decode(reasoning.redactedContent)).pipe(
        mapError(
          (cause) => eventError(
            ADAPTER,
            "Bedrock Converse reasoningContent.redactedContent contains invalid base64 data",
            void 0,
            cause
          )
        )
      );
    })();
    const redactedChunks = state.reasoningRedactedContent[index] ?? [];
    if (redactedChunk !== void 0) redactedChunks.push(redactedChunk);
    const metadata = (() => {
      if (reasoning.signature) return providerMetadata(state.providerMetadataKey, { signature: reasoning.signature });
      if (redactedChunk === void 0 && reasoning.data !== void 0)
        return providerMetadata(state.providerMetadataKey, { redactedData: reasoning.data });
    })();
    const lifecycle = (() => {
      if (reasoning.text !== void 0 || metadata !== void 0)
        return reasoningDelta(state.lifecycle, events, `reasoning-${index}`, reasoning.text ?? "", metadata);
      if (redactedChunk !== void 0) return reasoningStart(state.lifecycle, events, `reasoning-${index}`);
      return state.lifecycle;
    })();
    const reasoningRedactedContent = (() => {
      if (redactedChunk !== void 0) return { ...state.reasoningRedactedContent, [index]: redactedChunks };
      if (reasoning.data === void 0) return state.reasoningRedactedContent;
      return Object.fromEntries(
        Object.entries(state.reasoningRedactedContent).filter(([key]) => key !== String(index))
      );
    })();
    const reasoningSignatures = (() => {
      if (!reasoning.signature) return state.reasoningSignatures;
      return { ...state.reasoningSignatures, [index]: reasoning.signature };
    })();
    return [
      {
        ...state,
        lifecycle,
        reasoningSignatures,
        reasoningRedactedContent
      },
      events
    ];
  }
  if (event.contentBlockDelta?.delta?.toolUse) {
    const result = append(
      state.tools,
      event.contentBlockDelta.contentBlockIndex,
      event.contentBlockDelta.delta.toolUse.input
    );
    if (!result) return [state, []];
    const events = [];
    const lifecycle = result.events.length ? start(state.lifecycle) : state.lifecycle;
    events.push(...result.events);
    return [{ ...state, lifecycle, tools: result.tools }, events];
  }
  if (event.contentBlockStop) {
    const index = event.contentBlockStop.contentBlockIndex;
    const result = yield* finish(ADAPTER, state.tools, index);
    const events = [];
    const resultEvents = result.events ?? [];
    const lifecycle = (() => {
      if (resultEvents.length) return start(state.lifecycle);
      const metadata = (() => {
        const signature = state.reasoningSignatures[index];
        if (signature) return providerMetadata(state.providerMetadataKey, { signature });
        const redactedContent = state.reasoningRedactedContent[index];
        if (redactedContent)
          return providerMetadata(state.providerMetadataKey, {
            redactedData: encodeRedactedContent(redactedContent)
          });
      })();
      return reasoningEnd(
        textEnd(state.lifecycle, events, `text-${index}`),
        events,
        `reasoning-${index}`,
        metadata
      );
    })();
    events.push(...resultEvents);
    return [
      {
        ...state,
        hasToolCalls: resultEvents.some((event2) => LLMEvent.is.toolCall(event2) || LLMEvent.is.toolInputError(event2)) || state.hasToolCalls,
        lifecycle,
        tools: result.tools,
        reasoningSignatures: Object.fromEntries(
          Object.entries(state.reasoningSignatures).filter(([key]) => key !== String(index))
        ),
        reasoningRedactedContent: Object.fromEntries(
          Object.entries(state.reasoningRedactedContent).filter(([key]) => key !== String(index))
        )
      },
      events
    ];
  }
  if (event.messageStop) {
    if (event.messageStop.stopReason === "malformed_model_output" || event.messageStop.stopReason === "malformed_tool_use")
      return yield* eventError(
        ADAPTER,
        `Bedrock Converse stopped with ${event.messageStop.stopReason}`,
        encodeJson(event)
      );
    return [
      {
        ...state,
        finish: {
          reason: mapFinishReason(event.messageStop.stopReason),
          raw: event.messageStop.stopReason
        }
      },
      []
    ];
  }
  if (event.metadata) {
    const usage = mapUsage(event.metadata.usage, state.providerMetadataKey) ?? state.usage;
    return [
      {
        ...state,
        usage
      },
      []
    ];
  }
  if (event.exception) {
    const message = event.exception.details.message ?? event.exception.details.originalMessage ?? "Bedrock Converse stream error";
    const body = encodeJson(event);
    return yield* new AIError({
      reason: classifyProviderFailure({
        message,
        status: event.exception.details.originalStatusCode,
        rawBody: body
      })
    });
  }
  return [state, []];
});
const framing = framing$1(ADAPTER);
const onHalt = (state) => {
  if (!state.finish) return [];
  const reason = state.finish.reason === "stop" && state.hasToolCalls ? "tool-calls" : state.finish.reason;
  const events = [];
  const lifecycle = Object.entries(state.reasoningRedactedContent).reduce((current, [index, chunks]) => {
    const signature = state.reasoningSignatures[Number(index)];
    return reasoningEnd(
      current,
      events,
      `reasoning-${index}`,
      providerMetadata(
        state.providerMetadataKey,
        signature ? { signature } : { redactedData: encodeRedactedContent(chunks) }
      )
    );
  }, state.lifecycle);
  finish$1(lifecycle, events, {
    ...state.finish,
    reason,
    usage: state.usage
  });
  return events;
};
const protocol = make({
  id: ADAPTER,
  body: {
    schema: BedrockConverseBody,
    from: fromRequest
  },
  stream: {
    event: Frame.pipe(decodeTo(BedrockEvent)),
    initial: (request) => ({
      providerMetadataKey: request.model.route.providerMetadataKey ?? request.model.provider,
      tools: empty(),
      finish: void 0,
      usage: void 0,
      hasToolCalls: false,
      lifecycle: initial(),
      reasoningSignatures: {},
      reasoningRedactedContent: {}
    }),
    step,
    onHalt: (state) => succeed(onHalt(state))
  }
});
const route = Route.make({
  id: ADAPTER,
  provider: "bedrock",
  providerMetadataKey: "bedrock",
  protocol,
  // Bedrock's URL embeds the region in the route endpoint host and the
  // validated modelId in the path. We read the validated body so the URL
  // matches the body that gets signed.
  endpoint: path(
    ({ body }) => `/model/${encodeURIComponent(body.modelId)}/converse-stream`
  ),
  auth: auth,
  framing
});

export { protocol, route };
