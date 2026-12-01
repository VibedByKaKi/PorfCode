import * as GoogleInteractions from "./google-interactions.mjs";
import { Route } from '../route/client.mjs';
import { none } from '../route/auth.mjs';
import { path } from '../route/endpoint.mjs';
import { make, jsonEvent } from '../route/protocol.mjs';
import { sseJson } from '../route/transport/http.mjs';
import '../route/transport/websocket.mjs';
import { ProviderID } from '../schema/ids.mjs';
import '../schema/options.mjs';
import '../schema/messages.mjs';
import { Usage, LLMEvent } from '../schema/events.mjs';
import { AIError, InvalidProviderOutputError, ContentPolicyError } from '../schema/errors.mjs';
import '../media.mjs';
import { providerErrorMessage, classifyProviderFailure } from '../provider-error.mjs';
import { decodeJson, encodeJson } from '../utils/json.mjs';
import { eventError, flattenTools, invalidRequest, matchToolChoice, joinText, JsonObject, optionalNull, sumTokens, totalTokens, subtractTokens, lenient, validateWith, wrappedSystemUpdate, unsupportedContent, knownString, toolResultText, requireInlineMedia } from './shared.mjs';
import { initial, reasoningEnd, textEnd, finish, textDelta, reasoningDelta, start, reasoningStart, textStart } from './utils/lifecycle.mjs';
import { refID } from './utils/media-input.mjs';
import { contentFiltered, SafetySetting, toolMedia } from './utils/gemini-generate-content.mjs';
import { empty as empty$1, finishAll, finish as finish$1, appendExisting, isError, start as start$1 } from './utils/tool-stream.mjs';
import { gen, mapError, map, flatMap, fnUntraced, fn, forEach, succeed as succeed$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { suspend, mapEffect, takeUntil, catchIf, empty, concat, fail, succeed, unwrap } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { Union, instanceOf, toType, decodeUnknownEffect, decodeUnknownOption, Struct, Boolean, String as String$1, optional, Array as ArraySchema, Number as Number$1, Literal, optionalKey, Unknown, StructWithRest, Record, Literals, makeFilter, decodeTo } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { getOrUndefined } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { forbidden, transform } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/SchemaGetter.mjs';
import { isRecord } from '../utils/record.mjs';

const ADAPTER = "google-interactions";
const CONTINUATION = "requires_continuation";
const MAX_STREAM_RECONNECTS_WITHOUT_PROGRESS = 3;
const SKIP_THOUGHT_SIGNATURE_VALIDATOR = "skip_thought_signature_validator";
const DEFAULT_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";
const ThinkingLevel = knownString();
const Options = Struct({
  previousInteractionId: lenient(String$1),
  store: lenient(Boolean),
  thinkingLevel: lenient(ThinkingLevel),
  thinkingSummaries: lenient(knownString()),
  serviceTier: lenient(knownString()),
  safetySettings: lenient(ArraySchema(SafetySetting))
});
const decodeOptions = validateWith(decodeUnknownEffect(Options));
const Text = Struct({ type: Literal("text"), text: String$1 });
const MediaContent = Struct({
  type: Literals(["image", "audio", "video", "document"]),
  data: optional(String$1),
  uri: optional(String$1),
  mime_type: String$1
});
const Content = Union([Text, MediaContent]);
const InputStep = Union([
  Struct({ type: Literals(["user_input", "model_output"]), content: ArraySchema(Content) }),
  Struct({
    type: Literal("thought"),
    signature: optional(String$1),
    summary: optional(ArraySchema(Text))
  }),
  Struct({
    type: Literal("function_call"),
    id: String$1,
    name: String$1,
    arguments: Unknown,
    signature: optional(String$1)
  }),
  Struct({
    type: Literal("function_result"),
    call_id: String$1,
    name: String$1,
    result: Unknown,
    is_error: optional(Boolean)
  })
]);
const ToolChoice = Union([
  Literals(["auto", "any", "none"]),
  Struct({ allowed_tools: Struct({ mode: Literal("any"), tools: ArraySchema(String$1) }) })
]);
const Body = Struct({
  model: String$1,
  input: optional(ArraySchema(InputStep)),
  stream: Literal(true),
  store: Boolean,
  previous_interaction_id: optional(String$1),
  continuation_token: optional(String$1),
  system_instruction: optional(String$1),
  service_tier: optional(String$1),
  safety_settings: optional(ArraySchema(Struct({ type: String$1, threshold: String$1 }))),
  tools: optional(
    ArraySchema(
      Struct({
        type: Literal("function"),
        name: String$1,
        description: String$1,
        parameters: JsonObject
      })
    )
  ),
  generation_config: Struct({
    max_output_tokens: optional(Number$1),
    temperature: optional(Number$1),
    top_p: optional(Number$1),
    seed: optional(Number$1),
    stop_sequences: optional(ArraySchema(String$1)),
    thinking_level: optional(ThinkingLevel),
    thinking_summaries: optional(String$1),
    tool_choice: optional(ToolChoice)
  })
});
const RawUsage = StructWithRest(
  Struct({
    total_input_tokens: optionalNull(Number$1),
    total_cached_tokens: optionalNull(Number$1),
    total_output_tokens: optionalNull(Number$1),
    total_thought_tokens: optionalNull(Number$1),
    total_tokens: optionalNull(Number$1),
    raw_prompt_token: optionalNull(Number$1)
  }),
  [Record(String$1, Unknown)]
);
const OutputStep = Struct({
  type: String$1,
  id: optional(String$1),
  name: optional(String$1),
  arguments: optional(JsonObject),
  signature: optional(String$1),
  summary: optional(ArraySchema(Text)),
  content: optional(ArraySchema(Struct({ type: String$1, text: optional(String$1) })))
});
const KNOWN_DELTA_TYPES = /* @__PURE__ */ new Set([
  "text",
  "text_annotation_delta",
  "arguments_delta",
  "thought_signature",
  "thought_summary"
]);
const UnknownDelta = Struct({
  type: String$1.check(makeFilter((type) => !KNOWN_DELTA_TYPES.has(type)))
}).pipe(
  decodeTo(Struct({ type: Literal("unknown"), rawType: String$1 }), {
    decode: transform((delta) => ({ type: "unknown", rawType: delta.type })),
    encode: forbidden(() => "Unknown Google Interactions deltas are decode-only")
  })
);
const Delta = Union([
  Struct({ type: Literal("text"), text: String$1 }),
  // Citation/annotation metadata is outside this basic text surface.
  Struct({ type: Literal("text_annotation_delta") }),
  Struct({ type: Literal("arguments_delta"), arguments: String$1 }),
  Struct({ type: Literal("thought_signature"), signature: String$1 }),
  Struct({ type: Literal("thought_summary"), content: Text }),
  // Unknown output modalities must fail explicitly rather than disappearing from a successful response.
  UnknownDelta
]);
const Interaction = StructWithRest(
  Struct({
    id: optional(String$1),
    status: String$1,
    continuation_token: optionalNull(String$1),
    usage: optional(RawUsage),
    errors: optional(
      ArraySchema(Struct({ code: optional(String$1), message: optional(String$1) }))
    )
  }),
  [Record(String$1, Unknown)]
);
const KNOWN_EVENT_TYPES = /* @__PURE__ */ new Set([
  "step.start",
  "step.delta",
  "step.stop",
  "interaction.created",
  "interaction.status_update",
  "interaction.completed",
  "error"
]);
const UnknownEvent = Struct({
  event_type: String$1.check(makeFilter((type) => !KNOWN_EVENT_TYPES.has(type)))
}).pipe(
  decodeTo(Struct({ event_type: Literal("unknown") }), {
    decode: transform(() => ({ event_type: "unknown" })),
    encode: forbidden(() => "Unknown Google Interactions stream events are decode-only")
  })
);
const ErrorDetail = StructWithRest(
  Struct({
    code: lenient(String$1),
    error_type: lenient(String$1),
    message: lenient(String$1)
  }),
  [Record(String$1, Unknown)]
);
const Event = Union([
  Struct({ event_type: Literal("step.start"), index: Number$1, step: OutputStep }),
  Struct({ event_type: Literal("step.delta"), index: Number$1, delta: Delta }),
  Struct({ event_type: Literal("step.stop"), index: Number$1 }),
  Struct({
    event_type: Literal("interaction.created"),
    interaction: Struct({ id: optional(String$1) })
  }),
  Struct({
    event_type: Literal("interaction.status_update"),
    interaction_id: optional(String$1),
    status: String$1,
    continuation_token: optionalNull(String$1),
    usage: optional(RawUsage)
  }),
  Struct({ event_type: Literal("interaction.completed"), interaction: Interaction }),
  Struct({ event_type: Literal("error"), error: optionalKey(Unknown) }),
  UnknownEvent
]);
const OFFICE_DOCUMENT_MIME_TYPES = /* @__PURE__ */ new Set([
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.template",
  "application/vnd.oasis.opendocument.text",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.oasis.opendocument.presentation",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.oasis.opendocument.spreadsheet"
]);
const mediaContent = fnUntraced(function* (asset) {
  if (asset.kind !== "image" && asset.kind !== "audio" && asset.kind !== "video" && asset.mediaType !== "application/pdf" && asset.mediaType !== "text/csv" && !OFFICE_DOCUMENT_MIME_TYPES.has(asset.mediaType))
    return yield* invalidRequest(
      `Google Interactions does not support ${asset.mediaType} document input`
    );
  const type = asset.kind === "image" || asset.kind === "audio" || asset.kind === "video" ? asset.kind : "document";
  const uri = asset.kind === "video" && asset.source.type === "url" && /^https?:\/\//i.test(asset.source.url) ? asset.source.url : refID(asset, ProviderID.make("google"));
  if (uri !== void 0) return { type, uri, mime_type: asset.mediaType };
  const inline = yield* requireInlineMedia("Google Interactions", asset);
  return { type, data: inline.base64, mime_type: inline.mime };
});
const signature = (metadata2, key) => {
  const value = metadata2?.[key];
  return typeof value?.interactionSignature === "string" ? value.interactionSignature : void 0;
};
const lowerMessages = fnUntraced(function* (request) {
  const steps = [];
  const key = request.model.route.providerMetadataKey ?? request.model.provider;
  for (const message of request.messages) {
    if (message.role === "system") {
      const part = yield* wrappedSystemUpdate("Google Interactions", message);
      steps.push({ type: "user_input", content: [{ type: "text", text: part.text }] });
      continue;
    }
    const start = steps.length;
    const append = (content) => {
      const type = message.role === "assistant" ? "model_output" : "user_input";
      const last = steps.at(-1);
      if (steps.length > start && last?.type === type)
        steps[steps.length - 1] = { type, content: [...last.content, content] };
      else steps.push({ type, content: [content] });
    };
    let hasSignedStep = false;
    for (const part of message.content) {
      if (message.role === "tool") {
        if (part.type !== "tool-result")
          return yield* unsupportedContent(ADAPTER, "tool", ["tool-result"]);
        steps.push({
          type: "function_result",
          call_id: part.id,
          name: part.name,
          result: yield* lowerToolResult(part),
          is_error: part.result.type === "error" || void 0
        });
        continue;
      }
      if (part.type === "text") {
        append({ type: "text", text: part.text });
        continue;
      }
      if (part.type === "media") {
        append(yield* mediaContent(part.media));
        continue;
      }
      if (message.role === "assistant" && part.type === "reasoning") {
        const thoughtSignature = signature(part.providerMetadata, key);
        steps.push({
          type: "thought",
          signature: thoughtSignature,
          summary: part.text ? [{ type: "text", text: part.text }] : void 0
        });
        if (thoughtSignature !== void 0) hasSignedStep = true;
        continue;
      }
      if (message.role === "assistant" && part.type === "tool-call") {
        const toolSignature = signature(part.providerMetadata, key);
        steps.push({
          type: "function_call",
          id: part.id,
          name: part.name,
          arguments: part.input,
          signature: toolSignature ?? (!hasSignedStep ? SKIP_THOUGHT_SIGNATURE_VALIDATOR : void 0)
        });
        if (toolSignature !== void 0) hasSignedStep = true;
        continue;
      }
      return yield* unsupportedContent(
        ADAPTER,
        message.role,
        message.role === "user" ? ["text", "media"] : ["text", "media", "reasoning", "tool-call"]
      );
    }
  }
  return steps;
});
const lowerToolResult = fnUntraced(function* (part) {
  if (part.result.type === "json" && isRecord(part.result.value)) return part.result.value;
  if (part.result.type !== "content") return toolResultText(part);
  return yield* forEach(part.result.value, (item) => {
    if (item.type === "text") return succeed$1({ type: "text", text: item.text });
    return mediaContent(toolMedia(item));
  });
});
const fromRequest = fn("GoogleInteractions.fromRequest")(function* (request) {
  const options = yield* decodeOptions(request.providerOptions ?? {});
  const definitions = flattenTools(request.tools);
  if (definitions.some((tool) => tool.native !== void 0))
    return yield* invalidRequest("Google Interactions hosted tools are not supported");
  if (request.topK !== void 0 || request.frequencyPenalty !== void 0 || request.presencePenalty !== void 0)
    return yield* invalidRequest(
      "Google Interactions does not support topK, frequencyPenalty, or presencePenalty"
    );
  const choice = request.toolChoice === void 0 ? void 0 : yield* matchToolChoice(ADAPTER, request.toolChoice, {
    auto: () => "auto",
    none: () => "none",
    required: () => "any",
    tool: (name) => ({ allowed_tools: { mode: "any", tools: [name] } })
  });
  return {
    model: request.model.id,
    input: yield* lowerMessages(request),
    stream: true,
    // Full-history replay need not create retained provider resources. Continuation callers opt in to storage.
    store: options.store ?? false,
    previous_interaction_id: options.previousInteractionId,
    system_instruction: request.system.length ? joinText(request.system) : void 0,
    service_tier: options.serviceTier,
    safety_settings: options.safetySettings?.map((setting) => ({
      type: setting.category.replace(/^HARM_CATEGORY_/, "").toLowerCase(),
      threshold: setting.threshold.toLowerCase()
    })),
    tools: definitions.length ? definitions.map((tool) => ({
      type: "function",
      name: tool.name,
      description: tool.description,
      parameters: tool.inputSchema
    })) : void 0,
    generation_config: {
      max_output_tokens: request.maxTokens,
      temperature: request.temperature,
      top_p: request.topP,
      seed: request.seed,
      stop_sequences: request.stop,
      thinking_level: options.thinkingLevel,
      thinking_summaries: options.thinkingSummaries,
      tool_choice: choice
    }
  };
});
const metadata = (state, step2) => ({
  [state.metadataKey]: { interactionSignature: step2.signature }
});
const mapUsage = (usage, key, continued) => {
  if (!usage && continued.every((hop) => !hop)) return void 0;
  const first = continued.length ? continued[0] : usage;
  const hops = [...continued, usage];
  const sum = (field) => sumTokens(...hops.map((hop) => hop ? field(hop) ?? void 0 : void 0));
  const input = first?.total_input_tokens ?? void 0;
  const cached = first?.total_cached_tokens ?? void 0;
  const reasoning = sum((hop) => hop.total_thought_tokens);
  const text = sum((hop) => hop.total_output_tokens);
  const output = continued.length ? sumTokens(text, reasoning) : text === void 0 ? void 0 : text + (reasoning ?? 0);
  return new Usage({
    contextTokens: first?.raw_prompt_token ?? input,
    inputTokens: input,
    outputTokens: output,
    nonCachedInputTokens: subtractTokens(input, cached),
    cacheReadInputTokens: cached,
    reasoningTokens: reasoning,
    totalTokens: continued.length ? totalTokens(input, output, void 0) : usage?.total_tokens ?? void 0,
    // Keep re-billed input in provider metadata, separate from the logical call's input.
    providerMetadata: {
      [key]: continued.length ? {
        total_input_tokens: sum((hop) => hop.total_input_tokens),
        total_cached_tokens: sum((hop) => hop.total_cached_tokens),
        total_output_tokens: text,
        total_thought_tokens: reasoning,
        total_tokens: sum((hop) => hop.total_tokens),
        requests: hops.length
      } : usage ?? {}
    }
  });
};
const blockID = (state, index) => state.hop === 0 ? String(index) : `${state.hop}:${index}`;
const onStart = fnUntraced(function* (state, index, step2) {
  const events = [];
  let lifecycle = start(state.lifecycle);
  let tools = state.tools;
  const id = blockID(state, index);
  if (step2.type === "thought") {
    lifecycle = reasoningStart(lifecycle, events, id, metadata(state, step2));
    for (const part of step2.summary ?? []) lifecycle = reasoningDelta(lifecycle, events, id, part.text);
  } else if (step2.type === "model_output") {
    lifecycle = textStart(lifecycle, events, id);
    for (const part of step2.content ?? []) {
      if (part.type !== "text")
        return yield* eventError(
          ADAPTER,
          `Unsupported Interactions output: ${part.type}`,
          encodeJson(step2)
        );
      if (part.text) lifecycle = textDelta(lifecycle, events, id, part.text);
    }
  } else if (step2.type === "function_call") {
    if (!step2.id || !step2.name)
      return yield* eventError(ADAPTER, "Interactions function call lacks id or name", encodeJson(step2));
    tools = start$1(tools, index, {
      id: step2.id,
      name: step2.name,
      providerMetadata: metadata(state, step2),
      input: step2.arguments && Object.keys(step2.arguments).length ? encodeJson(step2.arguments) : ""
    });
    events.push(LLMEvent.toolInputStart({ id: step2.id, name: step2.name, providerMetadata: metadata(state, step2) }));
  } else
    return yield* eventError(ADAPTER, `Unsupported Interactions step: ${step2.type}`, encodeJson(step2));
  return [
    {
      ...state,
      lifecycle,
      tools,
      hasToolCalls: state.hasToolCalls || step2.type === "function_call",
      steps: { ...state.steps, [index]: step2 }
    },
    events
  ];
});
const onDelta = fnUntraced(function* (state, index, delta) {
  const step2 = state.steps[index];
  if (!step2)
    return yield* eventError(ADAPTER, "Interactions delta without step.start", encodeJson(delta));
  const events = [];
  if (delta.type === "text" && step2.type === "model_output")
    return [
      { ...state, lifecycle: textDelta(state.lifecycle, events, blockID(state, index), delta.text) },
      events
    ];
  if (delta.type === "text_annotation_delta" && step2.type === "model_output")
    return [state, events];
  if (delta.type === "thought_summary" && step2.type === "thought")
    return [
      {
        ...state,
        lifecycle: reasoningDelta(state.lifecycle, events, blockID(state, index), delta.content.text)
      },
      events
    ];
  if (delta.type === "thought_signature") {
    const next = { ...step2, signature: delta.signature };
    const tool = state.tools[index];
    return [
      {
        ...state,
        steps: { ...state.steps, [index]: next },
        tools: tool ? { ...state.tools, [index]: { ...tool, providerMetadata: metadata(state, next) } } : state.tools
      },
      events
    ];
  }
  if (delta.type === "arguments_delta" && step2.type === "function_call") {
    const result = appendExisting(
      ADAPTER,
      state.tools,
      index,
      delta.arguments,
      "Interactions arguments without function call"
    );
    if (isError(result)) return yield* result;
    return [{ ...state, tools: result.tools }, result.events];
  }
  return yield* eventError(
    ADAPTER,
    `Unsupported Interactions delta: ${delta.type === "unknown" ? delta.rawType : delta.type}`,
    encodeJson(delta)
  );
});
const onStop = fnUntraced(function* (state, index) {
  const step2 = state.steps[index];
  if (!step2) return yield* eventError(ADAPTER, "Interactions step.stop without step.start");
  const events = [];
  if (step2.type === "thought")
    return [
      {
        ...state,
        lifecycle: reasoningEnd(state.lifecycle, events, blockID(state, index), metadata(state, step2))
      },
      events
    ];
  if (step2.type === "model_output")
    return [
      { ...state, lifecycle: textEnd(state.lifecycle, events, blockID(state, index)) },
      events
    ];
  const result = yield* finish$1(ADAPTER, state.tools, index);
  return [{ ...state, tools: result.tools }, result.events ?? []];
});
const RECOVERABLE_CODES = /* @__PURE__ */ new Set([
  "MALFORMED_FUNCTION_CALL",
  "MALFORMED_TOOL_CALL",
  "UNEXPECTED_TOOL_CALL",
  "MALFORMED_RESPONSE"
]);
const INVALID_OUTPUT_CODES = /* @__PURE__ */ new Set(["MISSING_THOUGHT_SIGNATURE", "TOO_MANY_TOOL_CALLS", "NO_IMAGE"]);
const failureReason = (route2, code, message, data, rawBody) => {
  const normalized = code?.trim().toUpperCase().replaceAll("-", "_");
  if (normalized && RECOVERABLE_CODES.has(normalized))
    return new InvalidProviderOutputError({ route: route2, message, body: rawBody, classification: "incomplete-stream" });
  if (normalized && INVALID_OUTPUT_CODES.has(normalized))
    return new InvalidProviderOutputError({ route: route2, message, body: rawBody });
  if (normalized && (normalized === "CONTENT_BLOCKED" || contentFiltered(normalized)))
    return new ContentPolicyError({ message, body: rawBody });
  return classifyProviderFailure({ message, data, rawBody });
};
class NextRequest {
}
const step = fnUntraced(function* (state, event) {
  if (event instanceof NextRequest) {
    const pending = yield* finishAll(ADAPTER, state.tools);
    const events = [...pending.events];
    let lifecycle = state.lifecycle;
    for (const [index, step2] of Object.entries(state.steps)) {
      const id = blockID(state, Number(index));
      if (step2?.type === "thought") lifecycle = reasoningEnd(lifecycle, events, id, metadata(state, step2));
      if (step2?.type === "model_output") lifecycle = textEnd(lifecycle, events, id);
    }
    return [
      {
        ...state,
        hop: state.hop + 1,
        lifecycle,
        steps: {},
        tools: empty$1(),
        usage: void 0,
        continuedUsage: [...state.continuedUsage, state.usage]
      },
      events
    ];
  }
  switch (event.event_type) {
    case "step.start":
      return yield* onStart(state, event.index, event.step);
    case "step.delta":
      return yield* onDelta(state, event.index, event.delta);
    case "step.stop":
      return yield* onStop(state, event.index);
    case "interaction.status_update":
      return [{ ...state, usage: event.usage ?? state.usage }, []];
    case "interaction.created":
    case "unknown":
      return [state, []];
    case "error": {
      const rawBody = encodeJson(event);
      const detail = getOrUndefined(decodeUnknownOption(ErrorDetail)(event.error));
      return yield* new AIError({
        reason: failureReason(
          state.route,
          detail?.code ?? detail?.error_type,
          detail?.message?.trim() || providerErrorMessage(rawBody) || "Google Interactions stream error",
          event.error,
          rawBody
        )
      });
    }
    case "interaction.completed": {
      const interaction = event.interaction;
      if (interaction.status === CONTINUATION)
        return [{ ...state, usage: interaction.usage ?? state.usage }, []];
      if (interaction.status === "failed" || interaction.status === "cancelled") {
        const messages = (interaction.errors ?? []).flatMap((error) => error.message?.trim() ? [error.message] : []);
        const coded = interaction.errors?.find((error) => error.code);
        return yield* new AIError({
          reason: failureReason(
            state.route,
            coded?.code,
            messages.length > 0 ? messages.join("\n") : `Google Interactions ${interaction.status}`,
            // The first coded error decides the classification; every message stays visible.
            coded ?? interaction,
            encodeJson(event)
          )
        });
      }
      if (!["completed", "requires_action", "incomplete"].includes(interaction.status))
        return yield* eventError(
          ADAPTER,
          `Unexpected terminal Interactions status: ${interaction.status}`,
          encodeJson(event)
        );
      const pending = yield* finishAll(ADAPTER, state.tools);
      const events = [...pending.events];
      const lifecycle = finish(state.lifecycle, events, {
        reason: interaction.status === "requires_action" || interaction.status === "completed" && state.hasToolCalls ? "tool-calls" : interaction.status === "incomplete" ? "length" : "stop",
        raw: interaction.status,
        usage: mapUsage(interaction.usage ?? state.usage, state.metadataKey, state.continuedUsage),
        providerMetadata: { [state.metadataKey]: { interactionId: interaction.id } }
      });
      return [{ ...state, lifecycle, tools: pending.tools }, events];
    }
  }
});
const sse = sseJson.with();
const WireEvent = jsonEvent(Event);
const decodeEvent = decodeUnknownEffect(WireEvent);
const transport = {
  id: sse.id,
  prepare: (input) => sse.prepare(input).pipe(map((http) => ({ http, input }))),
  execute: (prepared, request, runtime) => gen(function* () {
    const label = `${request.model.provider}/${request.model.route.id}`;
    const raw = /* @__PURE__ */ new WeakMap();
    const respond = (execution, resume) => suspend(() => {
      let token = resume?.token;
      let owner;
      let status;
      let contentSinceToken = false;
      let terminal = false;
      let dropped;
      const pendingTools = /* @__PURE__ */ new Set();
      return execution.frames.pipe(
        mapEffect(
          (frame) => decodeEvent(frame).pipe(
            mapError(
              (cause) => eventError(ADAPTER, `Invalid ${label} stream event`, frame, cause)
            ),
            map((event) => {
              raw.set(event, frame);
              switch (event.event_type) {
                case "interaction.created":
                  owner = event.interaction.id;
                  break;
                case "interaction.status_update":
                  status = event.status;
                  owner = event.interaction_id ?? owner;
                  if (event.continuation_token && event.continuation_token !== token) {
                    token = event.continuation_token;
                    contentSinceToken = false;
                  }
                  break;
                case "interaction.completed":
                  terminal = true;
                  status = event.interaction.status;
                  owner = event.interaction.id ?? owner;
                  if (event.interaction.continuation_token) {
                    token = event.interaction.continuation_token;
                    contentSinceToken = false;
                  }
                  break;
                case "step.start":
                  if (event.step.type === "function_call") pendingTools.add(event.index);
                  if (pendingTools.has(event.index) || event.step.content?.length || event.step.summary?.length || event.step.signature)
                    contentSinceToken = true;
                  break;
                case "step.delta":
                  contentSinceToken = true;
                  break;
                case "step.stop":
                  if (pendingTools.delete(event.index)) contentSinceToken = true;
                  break;
              }
              return event;
            })
          )
        ),
        takeUntil((event) => event.event_type === "interaction.completed"),
        catchIf(
          (error) => error.reason._tag === "Transport" && error.reason.code !== "Timeout",
          (error) => {
            dropped = error;
            return empty;
          }
        ),
        concat(
          suspend(() => {
            const needsContinuation = status === CONTINUATION;
            const resumable = needsContinuation || !terminal && (status === void 0 || status === "in_progress");
            const newToken = token !== resume?.token;
            if (token && resumable && !contentSinceToken && (terminal || pendingTools.size === 0) && (!needsContinuation || newToken)) {
              const reconnectsWithoutProgress = newToken ? 0 : (resume?.reconnectsWithoutProgress ?? 0) + 1;
              const lastError = dropped ?? (newToken ? void 0 : resume?.lastError);
              if (reconnectsWithoutProgress > MAX_STREAM_RECONNECTS_WITHOUT_PROGRESS) {
                if (!lastError) return empty;
                return fail(
                  new AIError({
                    reason: new InvalidProviderOutputError({
                      route: label,
                      message: lastError.reason.message,
                      classification: "incomplete-stream",
                      cause: lastError,
                      http: lastError.reason.http
                    })
                  })
                );
              }
              return concat(
                succeed(new NextRequest()),
                next({ token, owner: newToken ? owner : resume?.owner, reconnectsWithoutProgress, lastError })
              );
            }
            if (dropped) return fail(dropped);
            if (terminal && needsContinuation && !token)
              return fail(eventError(label, "Google Interactions continued without a token"));
            return empty;
          })
        )
      );
    });
    const next = (resume) => {
      const body = prepared.input.body;
      return unwrap(
        sse.prepare({
          ...prepared.input,
          body: {
            ...body,
            continuation_token: resume.token,
            ...body.store && resume.owner ? { input: void 0, previous_interaction_id: resume.owner } : {}
          }
        }).pipe(
          flatMap((continued) => sse.execute(continued, request, runtime)),
          map((execution) => respond(execution, resume))
        )
      );
    };
    const first = yield* sse.execute(prepared.http, request, runtime);
    return {
      frames: respond(first),
      http: first.http,
      body: (frame) => raw.get(frame),
      raw: (frame) => {
        const body = raw.get(frame);
        return body === void 0 ? void 0 : decodeJson(body);
      }
    };
  })
};
const protocol = make({
  id: ADAPTER,
  sanitizer: "gemini",
  body: { schema: Body, from: fromRequest },
  stream: {
    event: Union([instanceOf(NextRequest), toType(Event), WireEvent]),
    initial: (request) => ({
      route: `${request.model.provider}/${request.model.route.id}`,
      metadataKey: request.model.route.providerMetadataKey ?? request.model.provider,
      lifecycle: initial(),
      hop: 0,
      hasToolCalls: false,
      continuedUsage: [],
      steps: {},
      tools: empty$1()
    }),
    step,
    terminal: (event) => !(event instanceof NextRequest) && event.event_type === "interaction.completed" && event.interaction.status !== CONTINUATION
  }
});
const route = Route.make({
  id: ADAPTER,
  provider: "google",
  providerMetadataKey: "google",
  protocol,
  endpoint: path("/interactions", { baseURL: DEFAULT_BASE_URL }),
  auth: none,
  transport
});

export { DEFAULT_BASE_URL, mediaContent, protocol, route, transport };
