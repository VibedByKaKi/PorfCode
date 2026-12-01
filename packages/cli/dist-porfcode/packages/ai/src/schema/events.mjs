import { FinishReason as FinishReason$1 } from '../../../schema/src/llm.mjs';
import { ToolCallID, ContentBlockID } from './ids.mjs';
import { CompactionPart, ToolOutput, AssistantMessage, ToolResultValue, Message, ToolResultPart, ToolCallPart } from './messages.mjs';
import { ProviderMetadata } from './options.mjs';
import { AssetSchema } from '../media.mjs';
import { Class, optional, Number, Union, toTaggedUnion, Struct, Unknown, tag, String, Boolean, isPattern, refine, Array as ArraySchema, Record, Literal } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const FinishReason = FinishReason$1;
class Usage extends Class("AI.Usage")({
  /** Effective input size of the final message iteration, when reported; not billed totals. */
  contextTokens: optional(Number),
  inputTokens: optional(Number),
  outputTokens: optional(Number),
  nonCachedInputTokens: optional(Number),
  cacheReadInputTokens: optional(Number),
  cacheWriteInputTokens: optional(Number),
  reasoningTokens: optional(Number),
  totalTokens: optional(Number),
  /**
   * USD the endpoint says it charged for this request, as OpenRouter, LiteLLM and OpenCode Zen report it in
   * `usage.cost`. `0` is authoritative: the request was free or a subscription covered it. Absent, callers price the
   * tokens themselves.
   */
  cost: optional(Number),
  providerMetadata: optional(ProviderMetadata)
}) {
  /**
   * Non-reasoning output tokens (including compaction summaries) — `outputTokens` minus `reasoningTokens`, clamped
   * to zero. The one place subtraction happens in this contract; the clamp
   * means a provider reporting `reasoningTokens > outputTokens` produces a
   * harmless zero rather than a negative that crashes downstream schemas.
   */
  static visibleOutputTokens(usage) {
    return Math.max(0, (usage.outputTokens ?? 0) - (usage.reasoningTokens ?? 0));
  }
  static from(input) {
    return input instanceof Usage ? input : new Usage(input);
  }
}
const MediaUsage = Union([
  Struct({
    type: Literal("tokens"),
    input: optional(Number),
    output: optional(Number),
    total: optional(Number),
    details: optional(Record(String, Unknown))
  }),
  Struct({ type: Literal("seconds"), seconds: Number }),
  Struct({ type: Literal("characters"), characters: Number }),
  Struct({ type: Literal("credits"), credits: Number }),
  Struct({ type: Literal("compute"), seconds: Number })
]).pipe(toTaggedUnion("type")).annotate({ identifier: "AI.MediaUsage" });
const tokenUsage = (counts) => counts.input === void 0 && counts.output === void 0 && counts.total === void 0 ? void 0 : { type: "tokens", ...counts };
class CompactionResponse extends Class("LLM.CompactionResponse")({
  replacement: ArraySchema(Message),
  usage: optional(Usage)
}) {
}
class CompactionCheckpointResponse extends Class(
  "LLM.CompactionCheckpointResponse"
)({
  checkpoint: CompactionPart.pipe(
    refine(
      (part) => part.encrypted !== void 0 && part.encrypted.length > 0,
      { message: "A checkpoint response requires encrypted compaction content" }
    )
  ),
  responseID: String.check(isPattern(/\S/)),
  usage: optional(Usage)
}) {
}
const StepStart = Struct({
  type: tag("step-start"),
  index: Number
}).annotate({ identifier: "LLM.Event.StepStart" });
const TextStart = Struct({
  type: tag("text-start"),
  id: ContentBlockID,
  providerMetadata: optional(ProviderMetadata)
}).annotate({ identifier: "LLM.Event.TextStart" });
const TextDelta = Struct({
  type: tag("text-delta"),
  id: ContentBlockID,
  text: String,
  providerMetadata: optional(ProviderMetadata)
}).annotate({ identifier: "LLM.Event.TextDelta" });
const TextEnd = Struct({
  type: tag("text-end"),
  id: ContentBlockID,
  /** Authoritative complete value; replaces accumulated deltas when present. */
  text: optional(String),
  providerMetadata: optional(ProviderMetadata)
}).annotate({ identifier: "LLM.Event.TextEnd" });
const ReasoningStart = Struct({
  type: tag("reasoning-start"),
  id: ContentBlockID,
  providerMetadata: optional(ProviderMetadata)
}).annotate({ identifier: "LLM.Event.ReasoningStart" });
const ReasoningDelta = Struct({
  type: tag("reasoning-delta"),
  id: ContentBlockID,
  text: String,
  providerMetadata: optional(ProviderMetadata)
}).annotate({ identifier: "LLM.Event.ReasoningDelta" });
const ReasoningEnd = Struct({
  type: tag("reasoning-end"),
  id: ContentBlockID,
  /** Authoritative complete value; replaces accumulated deltas when present. */
  text: optional(String),
  providerMetadata: optional(ProviderMetadata)
}).annotate({ identifier: "LLM.Event.ReasoningEnd" });
const ToolInputStart = Struct({
  type: tag("tool-input-start"),
  id: ToolCallID,
  name: String,
  namespace: optional(String),
  providerExecuted: optional(Boolean),
  providerMetadata: optional(ProviderMetadata)
}).annotate({ identifier: "LLM.Event.ToolInputStart" });
const ToolInputDelta = Struct({
  type: tag("tool-input-delta"),
  id: ToolCallID,
  name: String,
  namespace: optional(String),
  text: String,
  /** Best-effort parse of all input fragments received through this delta. */
  input: optional(Unknown)
}).annotate({ identifier: "LLM.Event.ToolInputDelta" });
const ToolInputEnd = Struct({
  type: tag("tool-input-end"),
  id: ToolCallID,
  name: String,
  namespace: optional(String),
  providerMetadata: optional(ProviderMetadata)
}).annotate({ identifier: "LLM.Event.ToolInputEnd" });
const ToolInputError = Struct({
  type: tag("tool-input-error"),
  id: ToolCallID,
  name: String,
  namespace: optional(String),
  raw: String
}).annotate({ identifier: "LLM.Event.ToolInputError" });
const ToolCall = Struct({
  type: tag("tool-call"),
  id: ToolCallID,
  name: String,
  namespace: optional(String),
  input: Unknown,
  providerExecuted: optional(Boolean),
  providerMetadata: optional(ProviderMetadata)
}).annotate({ identifier: "LLM.Event.ToolCall" });
const ToolResult = Struct({
  type: tag("tool-result"),
  id: ToolCallID,
  name: String,
  namespace: optional(String),
  result: ToolResultValue,
  output: optional(ToolOutput),
  providerExecuted: optional(Boolean),
  providerMetadata: optional(ProviderMetadata)
}).annotate({ identifier: "LLM.Event.ToolResult" });
const FinishDetails = Struct({
  reason: FinishReason,
  /** The provider's human-readable explanation, such as why a content filter stopped the response. */
  detail: optional(String),
  raw: optional(String)
}).annotate({ identifier: "LLM.FinishDetails" });
const StepFinish = Struct({
  type: tag("step-finish"),
  index: Number,
  ...FinishDetails.fields,
  usage: optional(Usage),
  providerMetadata: optional(ProviderMetadata)
}).annotate({ identifier: "LLM.Event.StepFinish" });
const Finish = Struct({
  type: tag("finish"),
  ...FinishDetails.fields,
  usage: optional(Usage),
  /** The final assistant message, set by `ai.stream` and `ai.loop`. */
  message: optional(AssistantMessage),
  providerMetadata: optional(ProviderMetadata)
}).annotate({ identifier: "LLM.Event.Finish" });
const MediaEvent = Struct({
  type: tag("media"),
  media: AssetSchema,
  providerMetadata: optional(ProviderMetadata)
}).annotate({ identifier: "LLM.Event.Media" });
const RawEvent = Struct({
  type: tag("raw"),
  data: Unknown
}).annotate({ identifier: "LLM.Event.Raw" });
const llmEventTagged = Union([
  CompactionPart,
  StepStart,
  TextStart,
  TextDelta,
  TextEnd,
  ReasoningStart,
  ReasoningDelta,
  ReasoningEnd,
  ToolInputStart,
  ToolInputDelta,
  ToolInputEnd,
  ToolInputError,
  ToolCall,
  ToolResult,
  MediaEvent,
  StepFinish,
  Finish,
  RawEvent
]).pipe(toTaggedUnion("type"));
const contentBlockID = (value) => ContentBlockID.make(value);
const toolCallID = (value) => ToolCallID.make(value);
const LLMEvent = Object.assign(llmEventTagged, {
  compaction: CompactionPart.make,
  stepStart: StepStart.make,
  textStart: (input) => TextStart.make({ ...input, id: contentBlockID(input.id) }),
  textDelta: (input) => TextDelta.make({ ...input, id: contentBlockID(input.id) }),
  textEnd: (input) => TextEnd.make({ ...input, id: contentBlockID(input.id) }),
  reasoningStart: (input) => ReasoningStart.make({ ...input, id: contentBlockID(input.id) }),
  reasoningDelta: (input) => ReasoningDelta.make({ ...input, id: contentBlockID(input.id) }),
  reasoningEnd: (input) => ReasoningEnd.make({ ...input, id: contentBlockID(input.id) }),
  toolInputStart: (input) => ToolInputStart.make({ ...input, id: toolCallID(input.id) }),
  toolInputDelta: (input) => ToolInputDelta.make({ ...input, id: toolCallID(input.id) }),
  toolInputEnd: (input) => ToolInputEnd.make({ ...input, id: toolCallID(input.id) }),
  toolInputError: (input) => ToolInputError.make({ ...input, id: toolCallID(input.id) }),
  toolCall: (input) => ToolCall.make({ ...input, id: toolCallID(input.id) }),
  toolResult: (input) => ToolResult.make({
    ...input,
    id: toolCallID(input.id),
    output: input.output === void 0 ? void 0 : ToolOutput.make(input.output.structured, input.output.content)
  }),
  media: MediaEvent.make,
  stepFinish: (input) => StepFinish.make({
    ...input,
    usage: input.usage === void 0 ? void 0 : Usage.from(input.usage)
  }),
  finish: (input) => Finish.make({
    ...input,
    usage: input.usage === void 0 ? void 0 : Usage.from(input.usage)
  }),
  raw: RawEvent.make,
  is: {
    compaction: llmEventTagged.guards.compaction,
    stepStart: llmEventTagged.guards["step-start"],
    textStart: llmEventTagged.guards["text-start"],
    textDelta: llmEventTagged.guards["text-delta"],
    textEnd: llmEventTagged.guards["text-end"],
    reasoningStart: llmEventTagged.guards["reasoning-start"],
    reasoningDelta: llmEventTagged.guards["reasoning-delta"],
    reasoningEnd: llmEventTagged.guards["reasoning-end"],
    toolInputStart: llmEventTagged.guards["tool-input-start"],
    toolInputDelta: llmEventTagged.guards["tool-input-delta"],
    toolInputEnd: llmEventTagged.guards["tool-input-end"],
    toolInputError: llmEventTagged.guards["tool-input-error"],
    toolCall: llmEventTagged.guards["tool-call"],
    toolResult: llmEventTagged.guards["tool-result"],
    media: llmEventTagged.guards.media,
    stepFinish: llmEventTagged.guards["step-finish"],
    finish: llmEventTagged.guards.finish,
    raw: llmEventTagged.guards.raw
  }
});
const joinFragments = (events, isDelta, isEnd) => {
  const order = [];
  const parts = /* @__PURE__ */ new Map();
  for (const event of events) {
    if (isDelta(event)) {
      if (!parts.has(event.id)) order.push(event.id);
      parts.set(event.id, (parts.get(event.id) ?? "") + event.text);
    }
    if (isEnd(event) && event.text !== void 0) {
      if (!parts.has(event.id)) order.push(event.id);
      parts.set(event.id, event.text);
    }
  }
  return order.map((id) => parts.get(id)).join("");
};
const responseText = (events) => joinFragments(events, LLMEvent.is.textDelta, LLMEvent.is.textEnd);
const responseReasoning = (events) => joinFragments(events, LLMEvent.is.reasoningDelta, LLMEvent.is.reasoningEnd);
const responseUsage = (events) => events.reduce(
  (usage, event) => "usage" in event && event.usage !== void 0 ? event.usage : usage,
  void 0
);
const emptyResponseState = () => ({
  events: [],
  message: Message.assistant([]),
  textParts: {},
  reasoningParts: {},
  toolInputs: {}
});
const finishDetails = (event) => ({
  reason: event.reason,
  ...event.detail === void 0 ? {} : { detail: event.detail },
  ...event.raw === void 0 ? {} : { raw: event.raw }
});
const appendEvent = (state, event) => {
  state.events.push(event);
  if (LLMEvent.is.finish(event)) {
    return {
      ...state,
      usage: event.usage ?? state.usage,
      finish: finishDetails(event)
    };
  }
  return {
    ...state,
    usage: "usage" in event && event.usage !== void 0 ? event.usage : state.usage
  };
};
const contentPart = (type, text, providerMetadata) => providerMetadata === void 0 ? { type, text } : { type, text, providerMetadata };
const contentWith = (state, content) => ({
  ...state,
  message: Message.assistant(content)
});
const appendContent = (state, part) => contentWith(state, [...state.message.content, part]);
const replaceContent = (state, index, part) => contentWith(
  state,
  state.message.content.map((item, itemIndex) => itemIndex === index ? part : item)
);
const contentParts = (state, type) => type === "text" ? state.textParts : state.reasoningParts;
const withContentParts = (state, type, parts) => type === "text" ? { ...state, textParts: parts } : { ...state, reasoningParts: parts };
const ensureContent = (state, type, id, providerMetadata) => {
  const parts = contentParts(state, type);
  if (parts[id]) return state;
  return withContentParts(appendContent(state, contentPart(type, "", providerMetadata)), type, {
    ...parts,
    [id]: { contentIndex: state.message.content.length, text: "", providerMetadata }
  });
};
const reduceContentDelta = (state, type, event) => {
  const started = ensureContent(state, type, event.id, event.providerMetadata);
  const parts = contentParts(started, type);
  const current = parts[event.id];
  if (!current) return started;
  const text = current.text + event.text;
  const providerMetadata = event.providerMetadata ?? current.providerMetadata;
  return withContentParts(
    replaceContent(started, current.contentIndex, contentPart(type, text, providerMetadata)),
    type,
    {
      ...parts,
      [event.id]: { ...current, text, providerMetadata }
    }
  );
};
const reduceContentEnd = (state, type, event) => {
  const started = event.text === void 0 ? state : ensureContent(state, type, event.id, event.providerMetadata);
  const parts = contentParts(started, type);
  const current = parts[event.id];
  if (!current) return started;
  const text = event.text ?? current.text;
  const providerMetadata = event.providerMetadata ?? current.providerMetadata;
  return withContentParts(
    replaceContent(started, current.contentIndex, contentPart(type, text, providerMetadata)),
    type,
    {
      ...parts,
      [event.id]: { ...current, text, providerMetadata }
    }
  );
};
const reduceToolInputStart = (state, event) => ({
  ...state,
  toolInputs: {
    ...state.toolInputs,
    [event.id]: {
      name: event.name,
      namespace: event.namespace,
      text: "",
      providerMetadata: event.providerMetadata
    }
  }
});
const reduceToolInputDelta = (state, event) => {
  const current = state.toolInputs[event.id] ?? { name: event.name, namespace: event.namespace, text: "" };
  return {
    ...state,
    toolInputs: { ...state.toolInputs, [event.id]: { ...current, text: current.text + event.text } }
  };
};
const reduceToolInputEnd = (state, event) => {
  const current = state.toolInputs[event.id] ?? { name: event.name, namespace: event.namespace, text: "" };
  return {
    ...state,
    toolInputs: {
      ...state.toolInputs,
      [event.id]: {
        ...current,
        name: event.name,
        namespace: event.namespace,
        providerMetadata: event.providerMetadata ?? current.providerMetadata
      }
    }
  };
};
const toolCallContent = (event) => ToolCallPart.make({
  id: event.id,
  name: event.name,
  namespace: event.namespace,
  input: event.input,
  ...event.providerExecuted === void 0 ? {} : { providerExecuted: event.providerExecuted },
  ...event.providerMetadata === void 0 ? {} : { providerMetadata: event.providerMetadata }
});
const toolResultContent = (event) => ToolResultPart.make({
  id: event.id,
  name: event.name,
  namespace: event.namespace,
  result: event.result,
  ...event.providerExecuted === void 0 ? {} : { providerExecuted: event.providerExecuted },
  ...event.providerMetadata === void 0 ? {} : { providerMetadata: event.providerMetadata }
});
const reduceToolCall = (state, event) => {
  const { [event.id]: _finished, ...toolInputs } = state.toolInputs;
  return { ...appendContent(state, toolCallContent(event)), toolInputs };
};
const reduceResponseState = (state, event) => {
  if (event.type === "raw") return state;
  const next = appendEvent(state, event);
  switch (event.type) {
    case "compaction":
      return appendContent(next, event);
    case "text-start":
      return ensureContent(next, "text", event.id, event.providerMetadata);
    case "text-delta":
      return reduceContentDelta(next, "text", event);
    case "text-end":
      return reduceContentEnd(next, "text", event);
    case "reasoning-start":
      return ensureContent(next, "reasoning", event.id, event.providerMetadata);
    case "reasoning-delta":
      return reduceContentDelta(next, "reasoning", event);
    case "reasoning-end":
      return reduceContentEnd(next, "reasoning", event);
    case "tool-input-start":
      return reduceToolInputStart(next, event);
    case "tool-input-delta":
      return reduceToolInputDelta(next, event);
    case "tool-input-end":
      return reduceToolInputEnd(next, event);
    case "tool-input-error": {
      const { [event.id]: _finished, ...toolInputs } = next.toolInputs;
      return { ...next, toolInputs };
    }
    case "tool-call":
      return reduceToolCall(next, event);
    case "tool-result":
      return appendContent(next, toolResultContent(event));
    case "media":
      return appendContent(
        next,
        event.providerMetadata === void 0 ? { type: "media", media: event.media } : { type: "media", media: event.media, providerMetadata: event.providerMetadata }
      );
    default:
      return next;
  }
};
class LLMResponse extends Class("LLM.Response")({
  message: AssistantMessage,
  events: ArraySchema(LLMEvent),
  usage: optional(Usage),
  finish: FinishDetails
}) {
  /** Concatenated assistant text; each fragment's `text-end` value replaces its accumulated deltas when present. */
  get text() {
    return responseText(this.events);
  }
  /** Concatenated reasoning text; each fragment's `reasoning-end` value replaces its accumulated deltas when present. */
  get reasoning() {
    return responseReasoning(this.events);
  }
  /** Completed tool calls emitted by the provider. */
  get toolCalls() {
    return this.events.filter(LLMEvent.is.toolCall);
  }
}
var ResponseFold;
((ResponseFold2) => {
  ResponseFold2.finish = finishDetails;
  ResponseFold2.empty = emptyResponseState;
  ResponseFold2.reduce = reduceResponseState;
  ResponseFold2.complete = (state) => state.finish === void 0 ? void 0 : new LLMResponse({
    message: state.message,
    events: [...state.events],
    usage: state.usage,
    finish: state.finish
  });
  ResponseFold2.result = (message, usage, finish2) => usage === void 0 ? { message, finish: finish2 } : { message, usage, finish: finish2 };
  ResponseFold2.partial = (state) => state.events.every(LLMEvent.is.stepStart) ? void 0 : (0, ResponseFold2.result)(state.message, state.usage, state.finish ?? { reason: "error" });
})(ResponseFold || (ResponseFold = {}));
((LLMResponse2) => {
  LLMResponse2.fromEvents = (events) => ResponseFold.complete(events.reduce(ResponseFold.reduce, ResponseFold.empty()));
  LLMResponse2.text = (response) => responseText(response.events);
  LLMResponse2.usage = (response) => response.usage ?? responseUsage(response.events);
  LLMResponse2.toolCalls = (response) => response.events.filter(LLMEvent.is.toolCall);
  LLMResponse2.reasoning = (response) => responseReasoning(response.events);
})(LLMResponse || (LLMResponse = {}));

export { CompactionCheckpointResponse, CompactionResponse, Finish, FinishDetails, FinishReason, LLMEvent, LLMResponse, MediaEvent, MediaUsage, RawEvent, ReasoningDelta, ReasoningEnd, ReasoningStart, ResponseFold, StepFinish, StepStart, TextDelta, TextEnd, TextStart, ToolCall, ToolInputDelta, ToolInputEnd, ToolInputError, ToolInputStart, ToolResult, Usage, tokenUsage };
