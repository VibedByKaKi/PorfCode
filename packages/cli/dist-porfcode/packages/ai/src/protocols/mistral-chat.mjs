import * as MistralChat from "./mistral-chat.mjs";
import { none } from '../route/auth.mjs';
import { Route } from '../route/client.mjs';
import { path } from '../route/endpoint.mjs';
import { sseWithDone } from '../route/framing.mjs';
import { make, jsonEvent } from '../route/protocol.mjs';
import { sseJson } from '../route/transport/http.mjs';
import '../route/transport/websocket.mjs';
import '../schema/ids.mjs';
import '../schema/options.mjs';
import '../schema/messages.mjs';
import { LLMEvent, Usage } from '../schema/events.mjs';
import { AIError, InvalidProviderOutputError, ProviderInternalError, UnknownProviderError } from '../schema/errors.mjs';
import { classifyProviderFailure } from '../provider-error.mjs';
import { validateWith, invalidRequest, matchToolChoice, sendsPromptCacheKey, flattenTools, optionalArray, eventError, optionalNull, wrappedSystemUpdate, JsonObject, totalTokens, subtractTokens, knownString, unsupportedContent, toolResultText, toolFileMedia, mediaUrl, requireInlineMedia } from './shared.mjs';
import { initial, start, finish, textEnd, reasoningEnd, textDelta, reasoningDelta, reasoningStart } from './utils/lifecycle.mjs';
import { normalizer, valid, hash } from './utils/mistral-tool-id.mjs';
import { empty, finishAll, appendOrStart, isError } from './utils/tool-stream.mjs';
import { succeed, fnUntraced, fn } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Union, Literal, decodeUnknownEffect, Struct, String as String$1, optional, Boolean as Boolean$1, Number, Literals, Array as ArraySchema, StructWithRest, Record, Unknown, toTaggedUnion, is } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { encodeJson } from '../utils/json.mjs';

const ADAPTER = "mistral-chat";
const DONE = "[DONE]";
const DEFAULT_BASE_URL = "https://api.mistral.ai/v1";
const PATH = "/chat/completions";
const MistralTextContent = Struct({
  type: Literal("text"),
  text: String$1
});
const MistralThinkingUnit = StructWithRest(
  Struct({
    type: optional(String$1),
    text: optional(String$1)
  }),
  [Record(String$1, Unknown)]
);
const MistralThinkingContent = StructWithRest(
  Struct({
    type: Literal("thinking"),
    thinking: ArraySchema(MistralThinkingUnit)
  }),
  [Record(String$1, Unknown)]
);
const isMistralThinkingContent = is(MistralThinkingContent);
const MistralUserContent = Union([
  MistralTextContent,
  Struct({ type: Literal("image_url"), image_url: String$1 }),
  Struct({ type: Literal("document_url"), document_url: String$1 })
]);
const MistralAssistantToolCall = Struct({
  id: String$1,
  type: Literal("function"),
  function: Struct({ name: String$1, arguments: String$1 })
});
const MistralMessage = Union([
  Struct({
    role: Literal("system"),
    content: Union([String$1, ArraySchema(MistralTextContent)])
  }),
  Struct({
    role: Literal("user"),
    content: Union([String$1, ArraySchema(MistralUserContent)])
  }),
  Struct({
    role: Literal("assistant"),
    content: Union([String$1, ArraySchema(Union([MistralTextContent, MistralThinkingContent]))]),
    tool_calls: optionalArray(MistralAssistantToolCall),
    prefix: optional(Literal(true))
  }),
  Struct({
    role: Literal("tool"),
    tool_call_id: String$1,
    name: String$1,
    content: Union([String$1, ArraySchema(MistralUserContent)])
  })
]).pipe(toTaggedUnion("role"));
const MistralTool = Struct({
  type: Literal("function"),
  function: Struct({
    name: String$1,
    description: String$1,
    parameters: JsonObject,
    strict: Literal(false)
  })
});
const ReasoningEffort = knownString();
const MistralOptions = Struct({
  safePrompt: optional(Boolean$1),
  documentImageLimit: optional(Number),
  documentPageLimit: optional(Number),
  parallelToolCalls: optional(Boolean$1),
  reasoningEffort: optional(ReasoningEffort),
  promptMode: optional(Literal("reasoning")),
  promptCacheKey: optional(String$1)
});
const MistralBody = Struct({
  model: String$1,
  messages: ArraySchema(MistralMessage),
  tools: optionalArray(MistralTool),
  tool_choice: optional(
    Union([
      Literals(["auto", "none", "any"]),
      Struct({ type: Literal("function"), function: Struct({ name: String$1 }) })
    ])
  ),
  stream: Literal(true),
  max_tokens: optional(Number),
  random_seed: optional(Number),
  temperature: optional(Number),
  top_p: optional(Number),
  frequency_penalty: optional(Number),
  presence_penalty: optional(Number),
  stop: optionalArray(String$1),
  prompt_cache_key: optional(String$1),
  safe_prompt: optional(Boolean$1),
  document_image_limit: optional(Number),
  document_page_limit: optional(Number),
  parallel_tool_calls: optional(Boolean$1),
  reasoning_effort: optional(String$1),
  prompt_mode: optional(Literal("reasoning"))
});
const MistralUsageDetails = StructWithRest(Struct({ cached_tokens: optionalNull(Number) }), [
  Record(String$1, Unknown)
]);
const MistralUsage = StructWithRest(
  Struct({
    prompt_tokens: optionalNull(Number),
    completion_tokens: optionalNull(Number),
    total_tokens: optionalNull(Number),
    num_cached_tokens: optionalNull(Number),
    prompt_token_details: optionalNull(MistralUsageDetails),
    prompt_tokens_details: optionalNull(MistralUsageDetails)
  }),
  [Record(String$1, Unknown)]
);
const MistralOutputContent = StructWithRest(
  Struct({
    type: String$1,
    text: optionalNull(String$1),
    thinking: optionalNull(Unknown)
  }),
  [Record(String$1, Unknown)]
);
const MistralToolDelta = Struct({
  index: optionalNull(Number),
  id: optionalNull(String$1),
  function: optionalNull(
    Struct({
      name: optionalNull(String$1),
      arguments: optionalNull(Union([String$1, JsonObject]))
    })
  )
});
const MistralChoice = StructWithRest(
  Struct({
    delta: optionalNull(
      StructWithRest(
        Struct({
          content: optionalNull(Union([String$1, ArraySchema(MistralOutputContent)])),
          tool_calls: optionalNull(ArraySchema(MistralToolDelta))
        }),
        [Record(String$1, Unknown)]
      )
    ),
    finish_reason: optionalNull(String$1)
  }),
  [Record(String$1, Unknown)]
);
const MistralError = StructWithRest(
  Struct({
    message: String$1,
    code: optionalNull(Union([String$1, Number]))
  }),
  [Record(String$1, Unknown)]
);
const MistralEvent = StructWithRest(
  Struct({
    choices: optionalNull(ArraySchema(MistralChoice)),
    usage: optionalNull(MistralUsage),
    error: optionalNull(MistralError)
  }),
  [Record(String$1, Unknown)]
);
const MistralStreamEvent = Union([Literal(DONE), jsonEvent(MistralEvent)]);
const lowerMedia = fnUntraced(function* (part) {
  const mime = part.media.mediaType.toLowerCase();
  const url = mediaUrl(part.media) ?? (yield* requireInlineMedia("Mistral Chat", part.media)).dataUrl;
  if (mime.startsWith("image/")) return { type: "image_url", image_url: url };
  if (mime === "application/pdf") return { type: "document_url", document_url: url };
  return yield* invalidRequest(`Mistral Chat does not support media type ${part.media.mediaType}`);
});
const lowerUser = fnUntraced(function* (message) {
  const content = [];
  for (const part of message.content) {
    if (part.type === "text") {
      content.push({ type: "text", text: part.text });
      continue;
    }
    if (part.type === "media") {
      content.push(yield* lowerMedia(part));
      continue;
    }
  }
  if (content.every((part) => part.type === "text"))
    return { role: "user", content: content.map((part) => part.text).join("") };
  return { role: "user", content };
});
const lowerToolCall = (part, normalizeID) => ({
  id: normalizeID(part.id),
  type: "function",
  function: { name: part.name, arguments: encodeJson(part.input) }
});
const lowerAssistant = fnUntraced(function* (message, normalizeID) {
  const structured = message.content.some(
    (part) => part.type === "reasoning" && isMistralThinkingContent(part.providerMetadata?.mistral?.thinking)
  );
  const content = [];
  const text = [];
  const toolCalls = [];
  for (const part of message.content) {
    if (part.type === "text") {
      if (structured) content.push({ type: "text", text: part.text });
      else text.push(part.text);
      continue;
    }
    if (part.type === "reasoning") {
      const native = part.providerMetadata?.mistral?.thinking;
      if (structured && isMistralThinkingContent(native)) content.push(native);
      continue;
    }
    if (part.type === "tool-call") {
      toolCalls.push(lowerToolCall(part, normalizeID));
      continue;
    }
    return yield* unsupportedContent("Mistral Chat", "assistant", ["text", "reasoning", "tool-call"]);
  }
  return {
    role: "assistant",
    content: structured ? content : text.join(""),
    ...toolCalls.length > 0 ? { tool_calls: toolCalls } : {}
  };
});
const lowerToolResults = fnUntraced(function* (message, normalizeID) {
  const output = [];
  for (const part of message.content) {
    if (part.result.type !== "content") {
      output.push({
        role: "tool",
        tool_call_id: normalizeID(part.id),
        name: part.name,
        content: toolResultText(part)
      });
      continue;
    }
    const content = [];
    for (const item of part.result.value) {
      if (item.type === "text") {
        content.push({ type: "text", text: item.text });
        continue;
      }
      content.push(yield* lowerMedia(toolFileMedia(item)));
    }
    output.push({
      role: "tool",
      tool_call_id: normalizeID(part.id),
      name: part.name,
      content: content.some((item) => item.type !== "text") ? content : content.map((item) => item.type === "text" ? item.text : "").join("")
    });
  }
  return output;
});
const lowerMessages = fnUntraced(function* (request) {
  const normalizeID = normalizer(request);
  const messages = request.system.length === 0 ? [] : [
    {
      role: "system",
      content: request.system.length === 1 ? request.system[0].text : request.system.map((part) => ({ type: "text", text: part.text }))
    }
  ];
  for (const message of request.messages) {
    if (message.role === "system") {
      const update = yield* wrappedSystemUpdate("Mistral Chat", message);
      messages.push({
        role: "user",
        content: update.text
      });
      continue;
    }
    if (message.role === "user") {
      messages.push(yield* lowerUser(message));
      continue;
    }
    if (message.role === "assistant") {
      const hasToolCalls = message.content.some((part) => part.type === "tool-call");
      const hasNativeThinking = message.content.some(
        (part) => part.type === "reasoning" && isMistralThinkingContent(part.providerMetadata?.mistral?.thinking)
      );
      const text = message.content.flatMap((part) => part.type === "text" ? [part.text] : []).join("");
      if (!hasToolCalls && !hasNativeThinking && text.trim() === "") continue;
      messages.push(yield* lowerAssistant(message, normalizeID));
      continue;
    }
    messages.push(...yield* lowerToolResults(message, normalizeID));
  }
  const trailing = messages.at(-1);
  if (trailing?.role === "assistant" && !trailing.tool_calls) {
    messages[messages.length - 1] = { ...trailing, prefix: true };
  }
  return messages;
});
const lowerTool = (tool) => ({
  type: "function",
  function: { name: tool.name, description: tool.description, parameters: tool.inputSchema, strict: false }
});
const fromRequest = fn("MistralChat.fromRequest")(function* (request) {
  const options = yield* validateWith(decodeUnknownEffect(MistralOptions))(
    request.providerOptions ?? {}
  );
  if (options.reasoningEffort !== void 0 && options.promptMode !== void 0)
    return yield* invalidRequest(
      "Mistral Chat reasoningEffort and promptMode provider options are mutually exclusive"
    );
  const toolChoice = request.toolChoice ? yield* matchToolChoice("Mistral Chat", request.toolChoice, {
    auto: () => "auto",
    none: () => "none",
    required: () => "any",
    tool: (name) => ({ type: "function", function: { name } })
  }) : void 0;
  return {
    model: request.model.id,
    messages: yield* lowerMessages(request),
    tools: request.tools.length > 0 ? flattenTools(request.tools).map(lowerTool) : void 0,
    tool_choice: toolChoice,
    stream: true,
    max_tokens: request.maxTokens,
    random_seed: request.seed,
    temperature: request.temperature,
    top_p: request.topP,
    frequency_penalty: request.frequencyPenalty,
    presence_penalty: request.presencePenalty,
    stop: request.stop,
    prompt_cache_key: sendsPromptCacheKey(request) ? options.promptCacheKey ?? request.affinity : void 0,
    safe_prompt: options.safePrompt,
    document_image_limit: options.documentImageLimit,
    document_page_limit: options.documentPageLimit,
    parallel_tool_calls: options.parallelToolCalls ?? (request.toolChoice?.disableParallelToolUse === true ? false : void 0),
    reasoning_effort: options.reasoningEffort,
    prompt_mode: options.promptMode
  };
});
const mapUsage = (usage) => {
  if (!usage) return void 0;
  const input = usage.prompt_tokens ?? void 0;
  const reported = usage.num_cached_tokens ?? usage.prompt_tokens_details?.cached_tokens ?? usage.prompt_token_details?.cached_tokens ?? void 0;
  const cached = input === void 0 || reported === void 0 ? void 0 : Math.max(0, Math.min(input, reported));
  const output = usage.completion_tokens ?? void 0;
  return new Usage({
    inputTokens: input,
    outputTokens: output,
    nonCachedInputTokens: subtractTokens(input, cached),
    cacheReadInputTokens: cached,
    totalTokens: totalTokens(input, output, usage.total_tokens ?? void 0),
    providerMetadata: { mistral: usage }
  });
};
const mapFinishReason = (reason) => {
  switch (reason) {
    case "stop":
      return "stop";
    case "length":
    case "model_length":
      return "length";
    case "tool_calls":
      return "tool-calls";
    case "content_filter":
      return "content-filter";
    case "error":
    case "network_error":
      return "error";
    default:
      return "unknown";
  }
};
const thinkingUnits = (value) => {
  if (typeof value === "string") return [{ type: "text", text: value }];
  if (!Array.isArray(value)) return [];
  return value.filter(is(MistralThinkingUnit));
};
const thinkingText = (thinking) => thinking.flatMap((unit) => unit.text !== void 0 ? [unit.text] : []).join("");
const thinkingMetadata = (thinking) => ({ mistral: { thinking } });
const closeActive = (state, events) => {
  if (!state.active) return state;
  const lifecycle = state.active.type === "text" ? textEnd(state.lifecycle, events, state.active.id) : reasoningEnd(
    state.lifecycle,
    events,
    state.active.id,
    thinkingMetadata({ ...state.active.thinking, type: "thinking", thinking: state.active.thinkingUnits ?? [] }),
    thinkingText(state.active.thinkingUnits ?? [])
  );
  return { ...state, lifecycle, active: void 0 };
};
const appendText = (state, events, text) => {
  if (text.length === 0) return state;
  const current = state.active?.type === "text" ? state : closeActive(state, events);
  const active = current.active ?? { type: "text", id: `text-${current.nextContent}` };
  return {
    ...current,
    lifecycle: textDelta(current.lifecycle, events, active.id, text),
    active,
    nextContent: current.active ? current.nextContent : current.nextContent + 1
  };
};
const appendThinking = (state, events, part) => {
  const current = state.active?.type === "reasoning" ? state : closeActive(state, events);
  const units = thinkingUnits(part.thinking);
  const active = current.active ?? { type: "reasoning", id: `reasoning-${current.nextContent}` };
  const accumulated = active.thinkingUnits ?? [];
  accumulated.push(...units);
  const thinking = {
    ...active.thinking,
    ...part,
    type: "thinking",
    thinking: []
  };
  const text = thinkingText(units);
  return {
    ...current,
    lifecycle: text.length > 0 ? reasoningDelta(current.lifecycle, events, active.id, text) : reasoningStart(current.lifecycle, events, active.id),
    active: { ...active, thinking, thinkingUnits: accumulated },
    nextContent: current.active ? current.nextContent : current.nextContent + 1
  };
};
const appendContent = (state, events, content) => {
  if (typeof content === "string") return appendText(state, events, content);
  return content.reduce((current, part) => {
    if (part.type === "text") return appendText(current, events, part.text ?? "");
    if (part.type === "thinking") return appendThinking(current, events, part);
    return closeActive(current, events);
  }, state);
};
const normalizeStreamToolID = (state, source) => {
  if (valid.test(source))
    return { id: source, state: { ...state, usedToolIDs: /* @__PURE__ */ new Set([...state.usedToolIDs, source]) } };
  const previous = state.toolIDs.get(source);
  if (previous) return { id: previous, state };
  let attempt = 0;
  let id = hash(source);
  while (state.usedToolIDs.has(id)) id = hash(`${source}:${++attempt}`);
  return {
    id,
    state: {
      ...state,
      toolIDs: new Map([...state.toolIDs, [source, id]]),
      usedToolIDs: /* @__PURE__ */ new Set([...state.usedToolIDs, id])
    }
  };
};
const toolText = (tool) => {
  const value = tool.function?.arguments;
  if (typeof value === "string") return value;
  return value === null || value === void 0 ? "" : encodeJson(value);
};
const appendTools = fnUntraced(function* (initial, events, deltas) {
  if (deltas.length === 0) return initial;
  let state = closeActive(initial, events);
  for (const [position, delta] of deltas.entries()) {
    const wireID = delta.id?.trim() || void 0;
    const providedID = wireID === "null" ? void 0 : wireID;
    const key = delta.index ?? (providedID ? `id:${providedID}` : deltas.length > 1 ? `position:${position}` : state.latestToolKey ?? `missing:${state.generatedTools}`);
    const existing = state.tools[key];
    const pending = state.pendingTools[key];
    const source = providedID ?? `generated:${String(key)}`;
    const normalized = existing || pending ? { id: existing?.id ?? pending?.id ?? "", state } : normalizeStreamToolID(state, source);
    state = normalized.state;
    const name = existing?.name ?? pending?.name ?? (delta.function?.name?.trim() || void 0);
    const text = `${pending?.input ?? ""}${toolText(delta)}`;
    if (!name) {
      state = {
        ...state,
        pendingTools: { ...state.pendingTools, [key]: { id: normalized.id, input: text } },
        latestToolKey: key,
        generatedTools: state.generatedTools + (!providedID && !pending ? 1 : 0)
      };
      continue;
    }
    const result = appendOrStart(
      ADAPTER,
      state.tools,
      key,
      { id: normalized.id, name, text },
      "Mistral Chat tool call delta is missing a name"
    );
    if (isError(result)) return yield* result;
    if (result.events.length > 0) state = { ...state, lifecycle: start(state.lifecycle) };
    events.push(...result.events);
    const pendingTools = { ...state.pendingTools };
    delete pendingTools[key];
    state = {
      ...state,
      tools: result.tools,
      pendingTools,
      latestToolKey: key,
      generatedTools: state.generatedTools + (!providedID && !existing && !pending ? 1 : 0)
    };
  }
  return state;
});
const hasLateContent = (event) => {
  const delta = event.choices?.[0]?.delta;
  if (typeof delta?.content === "string" && delta.content.length > 0) return true;
  if (Array.isArray(delta?.content) && delta.content.length > 0) return true;
  return (delta?.tool_calls ?? []).some(
    (tool) => Boolean(tool.id) || Boolean(tool.function?.name) || tool.function?.arguments !== void 0
  );
};
const step = fnUntraced(function* (state, event) {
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
  const usage = mapUsage(event.usage) ?? state.usage;
  if (state.finish) {
    if (hasLateContent(event))
      return yield* eventError(
        ADAPTER,
        "Mistral Chat received content after the finish reason",
        encodeJson(event)
      );
    return [{ ...state, usage }, events];
  }
  const choice = event.choices?.[0];
  const withContent = choice?.delta?.content == null ? state : appendContent(state, events, choice.delta.content);
  const withTools = yield* appendTools(withContent, events, choice?.delta?.tool_calls ?? []);
  if (!choice?.finish_reason) return [{ ...withTools, usage }, events];
  const finish = {
    reason: mapFinishReason(choice.finish_reason),
    raw: choice.finish_reason
  };
  if (finish.reason === "error") {
    const details = {
      message: `Mistral Chat stopped with ${finish.raw}`,
      body: encodeJson(event)
    };
    return yield* new AIError({
      reason: finish.raw === "network_error" ? new ProviderInternalError(details) : new UnknownProviderError(details)
    });
  }
  const incomplete = finish.reason === "length" || finish.reason === "content-filter";
  if (!incomplete && Object.keys(withTools.pendingTools).length > 0)
    return yield* eventError(
      ADAPTER,
      "Mistral Chat tool call delta is missing a name",
      encodeJson(event)
    );
  const finished = !incomplete && Object.keys(withTools.tools).length > 0 ? yield* finishAll(ADAPTER, withTools.tools) : void 0;
  return [
    {
      ...withTools,
      tools: finished?.tools ?? withTools.tools,
      completedTools: finished?.events ?? withTools.completedTools,
      usage,
      finish
    },
    events
  ];
});
const finishEvents = fnUntraced(function* (state) {
  if (!state.finish)
    return yield* new AIError({
      reason: new InvalidProviderOutputError({
        message: "Mistral Chat stream ended without finish_reason",
        classification: "incomplete-stream",
        route: ADAPTER
      })
    });
  const events = [];
  const closed = closeActive(state, events);
  const lifecycle = closed.completedTools.length > 0 ? start(closed.lifecycle) : closed.lifecycle;
  events.push(...closed.completedTools);
  const reason = state.finish.reason === "stop" && closed.completedTools.some(LLMEvent.is.toolCall) ? "tool-calls" : state.finish.reason;
  finish(lifecycle, events, { ...state.finish, reason, usage: closed.usage });
  return events;
});
const protocol = make({
  id: ADAPTER,
  body: { schema: MistralBody, from: fromRequest },
  stream: {
    event: MistralStreamEvent,
    initial: () => ({
      tools: empty(),
      pendingTools: {},
      toolIDs: /* @__PURE__ */ new Map(),
      usedToolIDs: /* @__PURE__ */ new Set(),
      completedTools: [],
      generatedTools: 0,
      lifecycle: initial(),
      nextContent: 0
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
  provider: "mistral",
  providerMetadataKey: "mistral",
  protocol,
  endpoint: path(PATH, { baseURL: DEFAULT_BASE_URL }),
  auth: none,
  transport: httpTransport
});

export { DEFAULT_BASE_URL, MistralBody, PATH, framing, fromRequest, httpTransport, protocol, route };
