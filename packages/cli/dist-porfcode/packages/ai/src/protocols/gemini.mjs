import * as Gemini from "./gemini.mjs";
import '../../../schema/src/tool.mjs';
import { Route } from '../route/client.mjs';
import { none } from '../route/auth.mjs';
import { path } from '../route/endpoint.mjs';
import { make } from '../route/protocol.mjs';
import { sseJson } from '../route/transport/http.mjs';
import '../route/transport/websocket.mjs';
import '../schema/ids.mjs';
import '../schema/options.mjs';
import '../schema/messages.mjs';
import { LLMEvent, Usage } from '../schema/events.mjs';
import { AIError, InvalidProviderOutputError } from '../schema/errors.mjs';
import { classifyProviderFailure } from '../provider-error.mjs';
import { base64 } from '../media.mjs';
import { parseJson, eventError, flattenTools, fitThinkingBudget, optionalNull, validateWith, matchToolChoice, wrappedSystemUpdate, supportsContent, unsupportedContent, toolResultText, optionalArray, sumTokens, totalTokens, ReportedBilling, lenient, knownString, subtractTokens, JsonObject } from './shared.mjs';
import { contentFiltered, mediaPart, toolMedia, SafetySetting } from './utils/gemini-generate-content.mjs';
import { initial, start, reasoningDelta, textDelta, reasoningEnd, textEnd, finish as finish$1 } from './utils/lifecycle.mjs';
import { gen, map, flatMap, succeed as succeed$1, fail as fail$1, fn, fnUntraced } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { suspend, mapEffect, catchIf, empty, concat, succeed, fail, unwrap } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { getOrUndefined, isNone } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { Union, instanceOf, decodeUnknownOption, Struct, Array as ArraySchema, optional, String, decodeUnknownEffect, Record, Number as Number$1, StructWithRest, Unknown, Literals, Boolean } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { encodeJson } from '../utils/json.mjs';
import { isRecord } from '../utils/record.mjs';

const ADAPTER = "gemini";
const CONTINUATION = "CONTINUATION";
const SKIP_THOUGHT_SIGNATURE_VALIDATOR = "skip_thought_signature_validator";
const MIN_THINKING_BUDGET = 512;
const DEFAULT_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";
const routesLegacyToolMedia = (modelID) => /gemini-2[.-]5(?:[.-]|$)/i.test(modelID);
const omitsFunctionCallIds = (modelID) => {
  const match = /^gemini(?:-live)?-(\d+)/i.exec(modelID);
  return match !== null && Number(match[1]) < 3;
};
const GeminiTextPart = Struct({
  text: String,
  thought: optionalNull(Boolean),
  thoughtSignature: optionalNull(String)
});
const GeminiInlineDataPart = Struct({
  inlineData: Struct({
    mimeType: String,
    data: String
  }),
  thoughtSignature: optionalNull(String)
});
const GeminiFileDataPart = Struct({
  fileData: Struct({
    mimeType: String,
    fileUri: String
  })
});
const GeminiFunctionCallPart = Struct({
  functionCall: Struct({
    id: optionalNull(String),
    name: String,
    args: optional(Unknown)
  }),
  thoughtSignature: optionalNull(String)
});
const GeminiFunctionResponsePart = Struct({
  functionResponse: Struct({
    id: optional(String),
    name: String,
    response: Unknown,
    parts: optional(ArraySchema(GeminiInlineDataPart))
  })
});
const GeminiContentPart = Union([
  GeminiTextPart,
  GeminiInlineDataPart,
  GeminiFileDataPart,
  GeminiFunctionCallPart,
  GeminiFunctionResponsePart
]);
const decodeGeminiContentPart = decodeUnknownOption(GeminiContentPart);
const GeminiContent = Struct({
  role: optionalNull(Literals(["user", "model"])),
  parts: optionalNull(ArraySchema(GeminiContentPart))
});
const GeminiResponseContent = Struct({
  role: optionalNull(Literals(["user", "model"])),
  parts: optionalNull(ArraySchema(Unknown))
});
const GeminiSystemInstruction = Struct({
  parts: ArraySchema(Struct({ text: String }))
});
const GeminiFunctionDeclaration = Struct({
  name: String,
  description: String,
  parametersJsonSchema: JsonObject
});
const GeminiTool = Struct({
  functionDeclarations: ArraySchema(GeminiFunctionDeclaration)
});
const GeminiToolConfig = Struct({
  functionCallingConfig: Struct({
    mode: Literals(["AUTO", "NONE", "ANY"]),
    allowedFunctionNames: optionalArray(String)
  })
});
const GeminiThinkingLevel = knownString();
const GeminiThinkingConfig = Struct({
  thinkingBudget: optional(Number$1),
  includeThoughts: optional(Boolean),
  thinkingLevel: optional(GeminiThinkingLevel)
});
const GeminiThinkingConfigInput = Struct({
  thinkingBudget: lenient(Number$1),
  includeThoughts: lenient(Boolean),
  thinkingLevel: lenient(GeminiThinkingLevel)
});
const Options = Struct({
  cachedContent: lenient(String),
  safetySettings: lenient(ArraySchema(SafetySetting)),
  serviceTier: lenient(knownString()),
  thinkingConfig: lenient(GeminiThinkingConfigInput)
});
const decodeOptions = validateWith(decodeUnknownEffect(Options));
const GeminiGenerationConfig = Struct({
  maxOutputTokens: optional(Number$1),
  temperature: optional(Number$1),
  topP: optional(Number$1),
  topK: optional(Number$1),
  frequencyPenalty: optional(Number$1),
  presencePenalty: optional(Number$1),
  seed: optional(Number$1),
  stopSequences: optionalArray(String),
  thinkingConfig: optional(GeminiThinkingConfig)
});
const GeminiBodyFields = {
  cachedContent: optional(String),
  contents: ArraySchema(GeminiContent),
  labels: optional(Record(String, String)),
  safetySettings: optionalArray(SafetySetting),
  serviceTier: optional(String),
  systemInstruction: optional(GeminiSystemInstruction),
  tools: optionalArray(GeminiTool),
  toolConfig: optional(GeminiToolConfig),
  generationConfig: optional(GeminiGenerationConfig),
  continuationToken: optional(String)
};
const GeminiBody = Struct(GeminiBodyFields);
const GeminiUsage = Struct({
  cachedContentTokenCount: optionalNull(Number$1),
  thoughtsTokenCount: optionalNull(Number$1),
  promptTokenCount: optionalNull(Number$1),
  toolUsePromptTokenCount: optionalNull(Number$1),
  candidatesTokenCount: optionalNull(Number$1),
  totalTokenCount: optionalNull(Number$1),
  ...ReportedBilling.fields
});
const GeminiCandidate = Struct({
  content: optionalNull(GeminiResponseContent),
  finishReason: optionalNull(String)
});
const GeminiPromptFeedback = StructWithRest(
  Struct({
    blockReason: optionalNull(String),
    blockReasonMessage: optionalNull(String),
    safetyRatings: optionalNull(Unknown)
  }),
  [Record(String, Unknown)]
);
const GeminiError = StructWithRest(
  Struct({
    code: lenient(Number$1),
    message: lenient(String),
    status: lenient(String)
  }),
  [Record(String, Unknown)]
);
const GeminiEvent = Struct({
  error: optional(GeminiError),
  candidates: optionalNull(ArraySchema(GeminiCandidate)),
  promptFeedback: optionalNull(GeminiPromptFeedback),
  usageMetadata: optionalNull(GeminiUsage)
});
const lowerTool = (tool) => ({
  name: tool.name,
  description: tool.description,
  parametersJsonSchema: tool.inputSchema
});
const lowerToolConfig = (toolChoice) => matchToolChoice("Gemini", toolChoice, {
  auto: () => ({ functionCallingConfig: { mode: "AUTO" } }),
  none: () => ({ functionCallingConfig: { mode: "NONE" } }),
  required: () => ({ functionCallingConfig: { mode: "ANY" } }),
  tool: (name) => ({ functionCallingConfig: { mode: "ANY", allowedFunctionNames: [name] } })
});
const lowerContentPart = fnUntraced(function* (part) {
  if (part.type === "text") return { text: part.text };
  return yield* mediaPart("Gemini", part.media);
});
const providerMetadata = (key, metadata) => ({ [key]: metadata });
const signatureMetadata = (key, signature) => signature ? providerMetadata(key, { thoughtSignature: signature }) : void 0;
const thoughtSignature = (metadata, key) => {
  const value = metadata?.[key];
  return typeof value?.thoughtSignature === "string" ? value.thoughtSignature : void 0;
};
const lowerToolCall = (part, omitIds, metadataKey) => ({
  functionCall: { ...omitIds ? {} : { id: part.id }, name: part.name, args: part.input },
  thoughtSignature: thoughtSignature(part.providerMetadata, metadataKey)
});
const lowerMessages = fnUntraced(function* (request) {
  const contents = [];
  const metadataKey = request.model.route.providerMetadataKey ?? request.model.provider;
  const omitCallIds = omitsFunctionCallIds(request.model.id);
  const legacyToolMedia = routesLegacyToolMedia(request.model.id);
  let pendingMedia;
  const flushMedia = () => {
    if (!pendingMedia) return;
    contents.push({ role: "user", parts: [{ text: "Attached media from tool result:" }, ...pendingMedia] });
    pendingMedia = void 0;
  };
  for (const message of request.messages) {
    if (message.role !== "tool") flushMedia();
    if (message.role === "system") {
      const part = yield* wrappedSystemUpdate("Gemini", message);
      const previous2 = contents.at(-1);
      if (previous2?.role === "user" && !(previous2.parts ?? []).some((item) => "functionResponse" in item))
        contents[contents.length - 1] = { role: "user", parts: [...previous2.parts ?? [], { text: part.text }] };
      else contents.push({ role: "user", parts: [{ text: part.text }] });
      continue;
    }
    if (message.role === "user") {
      const parts2 = [];
      for (const part of message.content) {
        parts2.push(yield* lowerContentPart(part));
      }
      contents.push({ role: "user", parts: parts2 });
      continue;
    }
    if (message.role === "assistant") {
      const parts2 = [];
      let hasSignedToolCall = false;
      for (const part of message.content) {
        if (!supportsContent(part, ["text", "reasoning", "tool-call", "media"]))
          return yield* unsupportedContent("Gemini", "assistant", [
            "text",
            "reasoning",
            "tool-call",
            "media"
          ]);
        if (part.type === "text") {
          parts2.push({ text: part.text, thoughtSignature: thoughtSignature(part.providerMetadata, metadataKey) });
          continue;
        }
        if (part.type === "media") {
          const lowered = yield* lowerContentPart(part);
          parts2.push({ ...lowered, thoughtSignature: thoughtSignature(part.providerMetadata, metadataKey) });
          continue;
        }
        if (part.type === "reasoning") {
          parts2.push({
            text: part.text,
            thought: true,
            thoughtSignature: thoughtSignature(part.providerMetadata, metadataKey)
          });
          continue;
        }
        if (part.type === "tool-call") {
          const lowered = lowerToolCall(part, omitCallIds, metadataKey);
          const signature = lowered.thoughtSignature;
          parts2.push({
            ...lowered,
            thoughtSignature: signature ?? (!hasSignedToolCall ? SKIP_THOUGHT_SIGNATURE_VALIDATOR : void 0)
          });
          if (signature !== void 0) hasSignedToolCall = true;
          continue;
        }
      }
      contents.push({ role: "model", parts: parts2 });
      continue;
    }
    const parts = [];
    for (const part of message.content) {
      if (part.result.type !== "content") {
        parts.push({
          functionResponse: {
            ...omitCallIds ? {} : { id: part.id },
            name: part.name,
            response: {
              name: part.name,
              content: toolResultText(part)
            }
          }
        });
        continue;
      }
      const content = part.result.value;
      const text = content.filter((item) => item.type === "text").map((item) => item.text);
      const media = [];
      for (const item of content) {
        if (item.type === "text") continue;
        const value = yield* mediaPart("Gemini", toolMedia(item));
        if (legacyToolMedia || "fileData" in value) (pendingMedia ??= []).push(value);
        else media.push(value);
      }
      parts.push({
        functionResponse: {
          ...omitCallIds ? {} : { id: part.id },
          name: part.name,
          response: {
            name: part.name,
            content: text.join("\n")
          },
          parts: media.length === 0 ? void 0 : media
        }
      });
    }
    const previous = contents.at(-1);
    if (previous?.role === "user" && (previous.parts ?? []).some((item) => "functionResponse" in item))
      contents[contents.length - 1] = { role: "user", parts: [...previous.parts ?? [], ...parts] };
    else contents.push({ role: "user", parts });
  }
  flushMedia();
  return contents;
});
const fromRequest = fn("Gemini.fromRequest")(function* (request) {
  const definitions = flattenTools(request.tools);
  const hasTools = definitions.length > 0;
  const options = yield* decodeOptions(request.providerOptions ?? {});
  const generationConfig = {
    maxOutputTokens: request.maxTokens,
    temperature: request.temperature,
    topP: request.topP,
    topK: request.topK,
    frequencyPenalty: request.frequencyPenalty,
    presencePenalty: request.presencePenalty,
    seed: request.seed,
    stopSequences: request.stop,
    // Gemini accepts a budget above `maxOutputTokens`, but thinking then leaves the answer empty.
    thinkingConfig: options.thinkingConfig === void 0 ? void 0 : {
      ...options.thinkingConfig,
      includeThoughts: options.thinkingConfig.includeThoughts ?? true,
      thinkingBudget: options.thinkingConfig.thinkingBudget === void 0 ? void 0 : fitThinkingBudget(
        options.thinkingConfig.thinkingBudget,
        request.maxTokens,
        MIN_THINKING_BUDGET
      )
    }
  };
  return {
    cachedContent: options.cachedContent,
    contents: yield* lowerMessages(request),
    safetySettings: options.safetySettings,
    serviceTier: options.serviceTier,
    systemInstruction: request.system.length === 0 ? void 0 : { parts: request.system.map((part) => ({ text: part.text })) },
    tools: hasTools ? [
      {
        functionDeclarations: definitions.map(lowerTool)
      }
    ] : void 0,
    toolConfig: hasTools && request.toolChoice ? yield* lowerToolConfig(request.toolChoice) : void 0,
    generationConfig: Object.values(generationConfig).some((value) => value !== void 0) ? generationConfig : void 0
  };
});
const mapUsage = (usage, metadataKey, metadata = usage ?? {}) => {
  if (!usage) return void 0;
  const promptTokens = sumTokens(
    usage.promptTokenCount ?? void 0,
    usage.toolUsePromptTokenCount ?? void 0
  );
  const cached = usage.cachedContentTokenCount ?? void 0;
  const thoughts = usage.thoughtsTokenCount ?? void 0;
  const visible = usage.candidatesTokenCount ?? void 0;
  const nonCached = subtractTokens(promptTokens, cached);
  const outputTokens = visible !== void 0 ? visible + (thoughts ?? 0) : void 0;
  return new Usage({
    inputTokens: promptTokens,
    outputTokens,
    nonCachedInputTokens: nonCached,
    cacheReadInputTokens: cached,
    reasoningTokens: thoughts,
    totalTokens: totalTokens(promptTokens, outputTokens, usage.totalTokenCount ?? void 0),
    cost: usage.cost,
    providerMetadata: providerMetadata(metadataKey, metadata)
  });
};
const mapContinuedUsage = (requests, metadataKey) => {
  const sum = (field) => sumTokens(...requests.map((usage) => usage[field] ?? void 0));
  return mapUsage(
    {
      promptTokenCount: requests[0].promptTokenCount,
      toolUsePromptTokenCount: requests[0].toolUsePromptTokenCount,
      cachedContentTokenCount: requests[0].cachedContentTokenCount,
      candidatesTokenCount: sum("candidatesTokenCount"),
      thoughtsTokenCount: sum("thoughtsTokenCount"),
      // Every continued request is billed on its own.
      cost: sum("cost")
    },
    metadataKey,
    {
      promptTokenCount: sum("promptTokenCount"),
      toolUsePromptTokenCount: sum("toolUsePromptTokenCount"),
      cachedContentTokenCount: sum("cachedContentTokenCount"),
      candidatesTokenCount: sum("candidatesTokenCount"),
      thoughtsTokenCount: sum("thoughtsTokenCount"),
      totalTokenCount: sum("totalTokenCount"),
      requests: requests.length
    }
  );
};
const terminalFinishReason = (finishReason) => finishReason && finishReason !== "FINISH_REASON_UNSPECIFIED" ? finishReason : void 0;
const RECOVERABLE_FINISH_REASONS = /* @__PURE__ */ new Set(["MALFORMED_RESPONSE", "MALFORMED_FUNCTION_CALL", "UNEXPECTED_TOOL_CALL"]);
const mapFinishReason = (finishReason, hasToolCalls) => {
  if (finishReason === void 0) return hasToolCalls ? "tool-calls" : "unknown";
  if (finishReason === "STOP") return hasToolCalls ? "tool-calls" : "stop";
  if (finishReason === "MAX_TOKENS") return "length";
  if (contentFiltered(finishReason)) return "content-filter";
  if (finishReason === "MALFORMED_FUNCTION_CALL" || finishReason === "UNEXPECTED_TOOL_CALL" || finishReason === "NO_IMAGE" || finishReason === "TOO_MANY_TOOL_CALLS" || finishReason === "MISSING_THOUGHT_SIGNATURE" || finishReason === "MALFORMED_RESPONSE")
    return "error";
  return "unknown";
};
const finish = (state) => {
  const promptBlockReason = state.finishReason === void 0 ? state.promptFeedback?.blockReason ?? void 0 : void 0;
  const finishReason = state.finishReason ?? promptBlockReason;
  if (finishReason === void 0 && state.usage === void 0 && state.continuedUsage === void 0) return [];
  const events = [];
  let lifecycle = state.lifecycle;
  if (state.reasoningId !== void 0)
    lifecycle = reasoningEnd(
      lifecycle,
      events,
      state.reasoningId,
      signatureMetadata(state.providerMetadataKey, state.reasoningSignature)
    );
  if (state.textId !== void 0)
    lifecycle = textEnd(
      lifecycle,
      events,
      state.textId,
      signatureMetadata(state.providerMetadataKey, state.textSignature)
    );
  finish$1(lifecycle, events, {
    reason: promptBlockReason === void 0 ? mapFinishReason(finishReason, state.hasToolCalls) : "content-filter",
    raw: finishReason,
    usage: state.continuedUsage === void 0 ? mapUsage(state.usage, state.providerMetadataKey) : mapContinuedUsage([...state.continuedUsage, state.usage ?? {}], state.providerMetadataKey),
    providerMetadata: state.promptFeedback === void 0 ? void 0 : providerMetadata(state.providerMetadataKey, { promptFeedback: state.promptFeedback })
  });
  return events;
};
const step = (state, event) => {
  if (event instanceof NextRequest)
    return succeed$1([
      {
        ...state,
        finishReason: void 0,
        promptFeedback: void 0,
        usage: void 0,
        continuedUsage: [...state.continuedUsage ?? [], state.usage ?? {}]
      },
      []
    ]);
  if (event.error) {
    const body = encodeJson(event);
    return fail$1(
      new AIError({
        reason: classifyProviderFailure({
          message: event.error.message || event.error.status || "Gemini provider error",
          status: event.error.code,
          rawBody: body
        })
      })
    );
  }
  const candidate = event.candidates?.[0];
  const finishReason = terminalFinishReason(candidate?.finishReason);
  const nextState = {
    ...state,
    promptFeedback: event.promptFeedback ?? state.promptFeedback,
    usage: event.usageMetadata ?? state.usage,
    finishReason: finishReason ?? state.finishReason
  };
  if (finishReason && mapFinishReason(finishReason, state.hasToolCalls) === "error")
    return fail$1(
      new AIError({
        reason: new InvalidProviderOutputError({
          route: state.route,
          message: `Gemini stopped with ${finishReason}`,
          body: encodeJson(event),
          classification: RECOVERABLE_FINISH_REASONS.has(finishReason) ? "incomplete-stream" : void 0
        })
      })
    );
  if (!candidate?.content) return succeed$1([nextState, []]);
  const events = [];
  let hasToolCalls = nextState.hasToolCalls;
  let lifecycle = nextState.lifecycle;
  let reasoningSignature = nextState.reasoningSignature;
  let textSignature = nextState.textSignature;
  let reasoningId = nextState.reasoningId;
  let textId = nextState.textId;
  let nextReasoningId = nextState.nextReasoningId;
  let nextTextId = nextState.nextTextId;
  const seenCallIds = new Set(nextState.seenCallIds);
  const signed = (signature) => signatureMetadata(state.providerMetadataKey, signature);
  const endReasoning = () => {
    if (reasoningId === void 0) return;
    lifecycle = reasoningEnd(lifecycle, events, reasoningId, signed(reasoningSignature));
    reasoningId = void 0;
    reasoningSignature = void 0;
  };
  const endText = () => {
    if (textId === void 0) return;
    lifecycle = textEnd(lifecycle, events, textId, signed(textSignature));
    textId = void 0;
    textSignature = void 0;
  };
  for (const input of candidate.content.parts ?? []) {
    if (isRecord(input) && !("text" in input) && !("inlineData" in input) && !("functionCall" in input) && !("functionResponse" in input))
      continue;
    const decoded = decodeGeminiContentPart(input);
    if (isNone(decoded))
      return fail$1(
        eventError(ADAPTER, `Invalid ${state.route} stream event`, encodeJson(event))
      );
    const part = decoded.value;
    const signature = "thoughtSignature" in part && part.thoughtSignature ? part.thoughtSignature : void 0;
    if (signature !== void 0 && "thought" in part && part.thought) reasoningSignature = signature;
    else if (signature !== void 0 && "text" in part) textSignature = signature;
    if ("inlineData" in part) {
      lifecycle = start(lifecycle);
      events.push(
        LLMEvent.media({
          media: base64(part.inlineData.data, part.inlineData.mimeType),
          providerMetadata: signed(signature)
        })
      );
      continue;
    }
    if ("text" in part && part.text.length > 0) {
      if (part.thought) {
        endText();
        if (reasoningId === void 0) {
          reasoningId = `reasoning-${nextReasoningId}`;
          nextReasoningId += 1;
        }
        lifecycle = reasoningDelta(lifecycle, events, reasoningId, part.text, signed(signature));
        continue;
      }
      endReasoning();
      if (textId === void 0) {
        textId = `text-${nextTextId}`;
        nextTextId += 1;
      }
      lifecycle = textDelta(lifecycle, events, textId, part.text, signed(textSignature));
      textSignature = void 0;
      continue;
    }
    if ("functionCall" in part) {
      const input2 = part.functionCall.args === void 0 ? {} : part.functionCall.args;
      const supplied = part.functionCall.id ?? void 0;
      const duplicate = supplied !== void 0 && seenCallIds.has(supplied);
      if (supplied !== void 0) seenCallIds.add(supplied);
      const id = supplied !== void 0 && !duplicate ? supplied : `tool_${crypto.randomUUID().replaceAll("-", "")}`;
      endReasoning();
      endText();
      lifecycle = start(lifecycle);
      events.push(
        LLMEvent.toolCall({
          id,
          name: part.functionCall.name,
          input: input2,
          providerMetadata: signed(signature)
        })
      );
      hasToolCalls = true;
    }
  }
  return succeed$1([
    {
      ...nextState,
      hasToolCalls,
      lifecycle,
      reasoningSignature,
      textSignature,
      reasoningId,
      textId,
      nextReasoningId,
      nextTextId,
      seenCallIds
    },
    events
  ]);
};
const GeminiCheckpoint = Struct({
  candidates: optionalNull(
    ArraySchema(
      Struct({
        finishReason: optionalNull(String),
        continuationToken: optionalNull(String)
      })
    )
  )
});
const decodeCheckpoint = decodeUnknownOption(GeminiCheckpoint);
class NextRequest {
}
const sse = sseJson.with();
const transport = {
  id: sse.id,
  prepare: (input) => sse.prepare(input).pipe(map((http) => ({ http, input }))),
  execute: (prepared, request, runtime) => gen(function* () {
    const route2 = request.model.route.id;
    const label = `${request.model.provider}/${route2}`;
    const raw = /* @__PURE__ */ new WeakMap();
    const respond = (execution) => suspend(() => {
      let token;
      let finishReason;
      let dropped;
      return execution.frames.pipe(
        mapEffect(
          (frame) => parseJson(route2, frame, `Invalid ${label} stream event`).pipe(
            map((event) => {
              if (typeof event === "object" && event !== null) raw.set(event, frame);
              const candidate = getOrUndefined(decodeCheckpoint(event))?.candidates?.[0];
              const candidateFinishReason = terminalFinishReason(candidate?.finishReason);
              token = candidate?.continuationToken ?? (candidateFinishReason ? void 0 : token);
              finishReason = candidateFinishReason ?? finishReason;
              return event;
            })
          )
        ),
        catchIf(
          // A connection failure may resume; a timeout keeps its meaning and ends the response.
          (error) => error.reason._tag === "Transport" && error.reason.code !== "Timeout",
          (error) => {
            dropped = error;
            return empty;
          }
        ),
        concat(
          suspend(() => {
            if (token !== void 0 && (finishReason === void 0 || finishReason === CONTINUATION))
              return concat(succeed(new NextRequest()), next(token));
            if (dropped) return fail(dropped);
            if (finishReason === CONTINUATION)
              return fail(eventError(label, "Gemini continued the response without a token"));
            return empty;
          })
        )
      );
    });
    const next = (continuationToken) => unwrap(
      sse.prepare({ ...prepared.input, body: { ...prepared.input.body, continuationToken } }).pipe(
        flatMap((continued) => sse.execute(continued, request, runtime)),
        map(respond)
      )
    );
    const first = yield* sse.execute(prepared.http, request, runtime);
    return {
      frames: respond(first),
      http: first.http,
      body: (frame) => typeof frame === "object" && frame !== null ? raw.get(frame) : void 0
    };
  })
};
const protocol = make({
  id: ADAPTER,
  body: {
    schema: GeminiBody,
    from: fromRequest
  },
  // Gemini's schema rules are this API's default, including for tuned endpoints whose IDs do not name Gemini.
  sanitizer: "gemini",
  stream: {
    event: Union([instanceOf(NextRequest), GeminiEvent]),
    initial: (request) => ({
      route: `${request.model.provider}/${request.model.route.id}`,
      providerMetadataKey: request.model.route.providerMetadataKey ?? request.model.provider,
      hasToolCalls: false,
      lifecycle: initial(),
      nextReasoningId: 0,
      nextTextId: 0
    }),
    step,
    onHalt: (state) => succeed$1(finish(state))
  }
});
const route = Route.make({
  id: ADAPTER,
  provider: "google",
  providerMetadataKey: "google",
  protocol,
  // Gemini's path embeds the model id and pins SSE framing at the URL level.
  endpoint: path(({ request }) => `/models/${request.model.id}:streamGenerateContent?alt=sse`, {
    baseURL: DEFAULT_BASE_URL
  }),
  auth: none,
  transport
});

export { DEFAULT_BASE_URL, protocol, route, transport };
