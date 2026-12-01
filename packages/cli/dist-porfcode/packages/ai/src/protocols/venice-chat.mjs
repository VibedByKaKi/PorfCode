import * as VeniceChat from "./venice-chat.mjs";
import { make, jsonEvent } from '../route/protocol.mjs';
import '../schema/ids.mjs';
import { ReasoningEffort } from '../schema/options.mjs';
import '../schema/messages.mjs';
import { LLMEvent } from '../schema/events.mjs';
import { AIError } from '../schema/errors.mjs';
import { classifyProviderFailure } from '../provider-error.mjs';
import { protocol as protocol$1, finishEvents, fromRequest as fromRequest$1, bodyFields, OpenAIChatMessage, OpenAIChatAssistantCustomToolCall, OpenAIChatAssistantToolCall, OpenAIChatToolCallDelta, OpenAIChatDelta, OpenAIChatChoice, OpenAIChatUsage, OpenAIChatEvent } from './openai-chat.mjs';
import { validateWith, JsonObject, knownString, optionalArray, optionalNull } from './shared.mjs';
import { cacheControl } from './utils/cache.mjs';
import './utils/open-responses-options.mjs';
import { succeed, fn } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Union, Literal, decodeUnknownEffect, Struct, optional, Number, Record, String, Boolean, Array as ArraySchema, StructWithRest } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { encodeJson } from '../utils/json.mjs';

const Parameters = Struct({
  enableWebSearch: optional(knownString()),
  enableWebScraping: optional(Boolean),
  enableWebCitations: optional(Boolean),
  enableXSearch: optional(Boolean),
  stripThinkingResponse: optional(Boolean),
  disableThinking: optional(Boolean),
  includeVeniceSystemPrompt: optional(Boolean),
  characterSlug: optional(String),
  includeSearchResultsInStream: optional(Boolean),
  returnSearchResultsAsDocuments: optional(Boolean)
});
const Reasoning = Struct({
  effort: optional(ReasoningEffort),
  enabled: optional(Boolean),
  summary: optional(knownString())
});
const Options = Struct({
  reasoningEffort: optional(ReasoningEffort),
  reasoning: optional(Reasoning),
  veniceParameters: optional(Parameters),
  promptCacheKey: optional(String),
  promptCacheRetention: optional(knownString()),
  parallelToolCalls: optional(Boolean),
  maxCompletionTokens: optional(Number),
  maxTokens: optional(Number),
  minP: optional(Number),
  repetitionPenalty: optional(Number),
  stopTokenIds: optional(ArraySchema(Number)),
  logprobs: optional(Boolean),
  topLogprobs: optional(Number),
  maxTemp: optional(Number),
  minTemp: optional(Number),
  responseFormat: optional(JsonObject),
  user: optional(String)
});
const ToolCall = Struct({
  ...OpenAIChatAssistantToolCall.fields,
  thought_signature: optional(String)
});
const Assistant = StructWithRest(
  Struct({
    ...OpenAIChatMessage.cases.assistant.schema.fields,
    tool_calls: optionalArray(Union([ToolCall, OpenAIChatAssistantCustomToolCall])),
    thought_signature: optional(String)
  }),
  [JsonObject]
);
const Messages = ArraySchema(
  Union([
    OpenAIChatMessage.cases.system,
    OpenAIChatMessage.cases.user,
    Assistant,
    OpenAIChatMessage.cases.tool
  ])
);
const Body = Struct({
  ...bodyFields,
  messages: Messages,
  reasoning: optional(Reasoning),
  venice_parameters: Record(String, Union([String, Boolean])),
  prompt_cache_retention: Options.fields.promptCacheRetention,
  parallel_tool_calls: Options.fields.parallelToolCalls,
  min_p: Options.fields.minP,
  top_k: optional(Number),
  repetition_penalty: Options.fields.repetitionPenalty,
  stop_token_ids: Options.fields.stopTokenIds,
  logprobs: Options.fields.logprobs,
  top_logprobs: Options.fields.topLogprobs,
  max_temp: Options.fields.maxTemp,
  min_temp: Options.fields.minTemp,
  response_format: Options.fields.responseFormat,
  user: Options.fields.user
});
const ToolDelta = Struct({
  ...OpenAIChatToolCallDelta.fields,
  thought_signature: optionalNull(String)
});
const Delta = StructWithRest(
  Struct({
    ...OpenAIChatDelta.schema.fields,
    tool_calls: optionalNull(ArraySchema(ToolDelta)),
    thought_signature: optionalNull(String)
  }),
  [JsonObject]
);
const Choice = StructWithRest(
  Struct({ ...OpenAIChatChoice.schema.fields, delta: optionalNull(Delta) }),
  [JsonObject]
);
const Usage = StructWithRest(
  Struct({
    ...OpenAIChatUsage.schema.fields,
    prompt_tokens_details: optionalNull(
      StructWithRest(
        Struct({
          cached_tokens: optionalNull(Number),
          cache_write_tokens: optionalNull(Number),
          cache_creation_input_tokens: optionalNull(Number)
        }),
        [JsonObject]
      )
    )
  }),
  [JsonObject]
);
const Event = StructWithRest(
  Struct({
    ...OpenAIChatEvent.schema.fields,
    choices: optionalNull(ArraySchema(Choice)),
    usage: optionalNull(Usage),
    error: optionalNull(Union([String, OpenAIChatEvent.schema.fields.error.schema])),
    issues: optionalArray(
      Struct({
        message: String,
        path: optional(ArraySchema(Union([String, Number])))
      })
    )
  }),
  [JsonObject]
);
const MARKER = "__ENCRYPTED_REASONING__";
const fromRequest = fn("VeniceChat.fromRequest")(function* (request) {
  const options = yield* validateWith(decodeUnknownEffect(Options))(request.providerOptions ?? {});
  const body = yield* fromRequest$1(request, {
    cacheControl: cacheControl(),
    assistant: (source, message) => {
      if (message.role !== "assistant") return message;
      const parts = source.content.filter(
        (part) => part.type === "text" || part.type === "reasoning" || part.type === "tool-call"
      );
      const calls = source.content.filter((part) => part.type === "tool-call");
      const signature = parts.map((part) => part.providerMetadata?.venice?.messageThoughtSignature).find((value) => typeof value === "string");
      const raw = parts.map((part) => part.providerMetadata?.venice?.encryptedReasoningContent).find((value) => typeof value === "string");
      return {
        ...message,
        ...signature === void 0 ? {} : { thought_signature: signature },
        ...raw === void 0 ? {} : { reasoning_content: raw },
        tool_calls: message.tool_calls?.map((call, index) => {
          const signature2 = calls[index]?.providerMetadata?.venice?.thoughtSignature;
          return { ...call, ...typeof signature2 === "string" ? { thought_signature: signature2 } : {} };
        })
      };
    }
  });
  return {
    ...body,
    max_completion_tokens: options.maxCompletionTokens ?? options.maxTokens ?? request.maxTokens,
    reasoning_effort: void 0,
    reasoning: options.reasoningEffort === void 0 ? options.reasoning : { ...options.reasoning, effort: options.reasoningEffort },
    // Match the previous Venice SDK default, not the gateway's added prompt.
    venice_parameters: Object.fromEntries(
      Object.entries({
        ...options.veniceParameters,
        includeVeniceSystemPrompt: options.veniceParameters?.includeVeniceSystemPrompt ?? false
      }).filter(([, value]) => value !== void 0).map(([key, value]) => [key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`), value])
    ),
    prompt_cache_retention: options.promptCacheRetention ?? body.prompt_cache_retention,
    parallel_tool_calls: options.parallelToolCalls,
    min_p: options.minP,
    top_k: request.topK,
    repetition_penalty: options.repetitionPenalty,
    stop_token_ids: options.stopTokenIds,
    logprobs: options.logprobs,
    top_logprobs: options.topLogprobs,
    max_temp: options.maxTemp,
    min_temp: options.minTemp,
    response_format: options.responseFormat,
    user: options.user
  };
});
const step = fn("VeniceChat.step")(function* (state, event) {
  if (typeof event.error === "string")
    return yield* new AIError({
      reason: classifyProviderFailure({
        message: [
          event.error,
          ...(event.issues ?? []).map(
            (issue) => `${issue.path?.length ? `${issue.path.join(".")}: ` : ""}${issue.message}`
          )
        ].join("; "),
        rawBody: encodeJson(event)
      })
    });
  const delta = event.choices?.[0]?.delta;
  const scalar = delta?.reasoning_content ?? "";
  const text = state.pending + scalar;
  const marker = text.indexOf(MARKER);
  const pending = marker >= 0 || state.encrypted ? 0 : Array.from({ length: Math.min(text.length, MARKER.length - 1) }, (_, index) => index + 1).filter((length) => text.endsWith(MARKER.slice(0, length))).at(-1) ?? 0;
  const visible = state.encrypted ? "" : marker >= 0 ? text.slice(0, marker) : text.slice(0, text.length - pending);
  const result = yield* protocol$1.stream.step(state.shared, {
    ...event,
    error: event.error,
    usage: event.usage ? {
      ...event.usage,
      prompt_tokens_details: event.usage.prompt_tokens_details ? {
        ...event.usage.prompt_tokens_details,
        cache_write_tokens: event.usage.prompt_tokens_details.cache_write_tokens ?? event.usage.prompt_tokens_details.cache_creation_input_tokens
      } : event.usage.prompt_tokens_details
    } : event.usage,
    choices: event.choices?.map(
      (choice, index) => index === 0 && choice.delta ? {
        ...choice,
        delta: {
          ...choice.delta,
          reasoning_content: visible || void 0,
          // Opaque-only scalar reasoning still needs a canonical part for replay.
          reasoning_details: choice.delta.reasoning_details ?? (marker >= 0 ? [] : void 0)
        }
      } : choice
    )
  });
  const tools = { ...state.tools };
  for (const call of delta?.tool_calls ?? []) {
    if (!call.thought_signature) continue;
    const index = call.index ?? result[0].latestToolIndex;
    const id = call.id ?? (index === void 0 ? void 0 : result[0].tools[index]?.id ?? result[0].pendingTools[index]?.id);
    if (id) tools[id] = call.thought_signature;
  }
  return [
    {
      shared: result[0],
      pending: pending ? text.slice(-pending) : "",
      reasoning: state.reasoning + scalar,
      encrypted: state.encrypted || marker >= 0,
      signature: delta?.thought_signature ?? state.signature,
      tools
    },
    result[1]
  ];
});
const onHalt = fn("VeniceChat.onHalt")(function* (state) {
  const events = yield* finishEvents(state.shared);
  return events.flatMap((event) => {
    if (event.type !== "reasoning-end" && event.type !== "text-end" && event.type !== "tool-call" && event.type !== "tool-input-end")
      return [event];
    const signature = event.type === "tool-call" || event.type === "tool-input-end" ? state.tools[event.id] : void 0;
    const providerMetadata = {
      ...event.providerMetadata,
      venice: {
        ...event.providerMetadata?.venice,
        ...state.signature ? { messageThoughtSignature: state.signature } : {},
        ...signature ? { thoughtSignature: signature } : {},
        ...event.type === "reasoning-end" && state.encrypted ? { encryptedReasoningContent: state.reasoning } : {}
      }
    };
    if (event.type === "reasoning-end" && state.pending)
      return [LLMEvent.reasoningDelta({ id: event.id, text: state.pending }), { ...event, providerMetadata }];
    return [{ ...event, providerMetadata }];
  });
});
const compatibility = {
  maxTokensField: "max_completion_tokens"
};
const capabilities = { cache: { affinity: true } };
const protocol = make({
  id: "venice-chat",
  body: { schema: Body, from: fromRequest },
  stream: {
    event: Union([Literal("[DONE]"), jsonEvent(Event)]),
    initial: (request) => ({
      shared: protocol$1.stream.initial(request),
      pending: "",
      reasoning: "",
      encrypted: false,
      tools: {}
    }),
    step: (state, event) => event === "[DONE]" ? succeed([state, []]) : step(state, event),
    terminal: (event) => event === "[DONE]",
    onHalt
  }
});

export { capabilities, compatibility, protocol };
