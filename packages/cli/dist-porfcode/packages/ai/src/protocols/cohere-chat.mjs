import * as CohereChat from "./cohere-chat.mjs";
import { Route } from '../route/client.mjs';
import { path } from '../route/endpoint.mjs';
import { sse } from '../route/framing.mjs';
import { make, jsonEvent } from '../route/protocol.mjs';
import '../schema/ids.mjs';
import '../schema/options.mjs';
import '../schema/messages.mjs';
import { Usage } from '../schema/events.mjs';
import '../schema/errors.mjs';
import { JsonObject, validateWith, flattenTools, wrappedSystemUpdate, unsupportedContent, invalidRequest, toolResultText, mediaUrl, requireInlineMedia, fitThinkingBudget, totalTokens, subtractTokens } from './shared.mjs';
import { finish, reasoningDelta, textEnd, reasoningEnd, textDelta, start, initial } from './utils/lifecycle.mjs';
import { finishAll, finish as finish$1, appendOrStart, isError, empty } from './utils/tool-stream.mjs';
import { Struct, optional, Int, isGreaterThan, Literals, Union, String as String$1, Literal, Array as ArraySchema, Number, makeFilter, decodeTo, decodeUnknownEffect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { forbidden, transform } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/SchemaGetter.mjs';
import { fn, fnUntraced } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { encodeJson } from '../utils/json.mjs';

const ADAPTER = "cohere-chat";
const DEFAULT_BASE_URL = "https://api.cohere.com/v2";
const Options = Struct({
  thinking: optional(
    Struct({
      type: optional(Literals(["enabled", "disabled"])),
      tokenBudget: optional(Int.check(isGreaterThan(0)))
    })
  )
});
const Content = Union([
  Struct({ type: Literal("text"), text: String$1 }),
  Struct({ type: Literal("thinking"), thinking: String$1 }),
  Struct({ type: Literal("image_url"), image_url: Struct({ url: String$1 }) })
]);
const ToolCall = Struct({
  id: String$1,
  type: Literal("function"),
  function: Struct({ name: String$1, arguments: String$1 })
});
const Message = Struct({
  role: Literals(["system", "user", "assistant", "tool"]),
  content: optional(Union([String$1, ArraySchema(Content)])),
  tool_calls: optional(ArraySchema(ToolCall)),
  tool_call_id: optional(String$1),
  tool_plan: optional(String$1)
});
const Body = Struct({
  model: String$1,
  messages: ArraySchema(Message),
  stream: Literal(true),
  tools: optional(
    ArraySchema(
      Struct({
        type: Literal("function"),
        function: Struct({
          name: String$1,
          description: optional(String$1),
          parameters: JsonObject
        })
      })
    )
  ),
  tool_choice: optional(Literals(["NONE", "REQUIRED"])),
  thinking: optional(Struct({ type: String$1, token_budget: optional(Number) })),
  max_tokens: optional(Number),
  temperature: optional(Number),
  p: optional(Number),
  k: optional(Number),
  seed: optional(Number),
  stop_sequences: optional(ArraySchema(String$1)),
  frequency_penalty: optional(Number),
  presence_penalty: optional(Number)
});
const TokenCounts = Struct({
  input_tokens: optional(Number),
  output_tokens: optional(Number),
  reasoning_tokens: optional(Number)
});
const NativeUsage = Struct({
  tokens: optional(TokenCounts),
  billed_units: optional(TokenCounts),
  cached_tokens: optional(Number)
});
const KNOWN_EVENT_TYPES = /* @__PURE__ */ new Set([
  "message-start",
  "content-start",
  "content-delta",
  "content-end",
  "tool-plan-delta",
  "tool-call-start",
  "tool-call-delta",
  "tool-call-end",
  "message-end",
  "citation-start",
  "citation-end"
]);
const UnknownEvent = Struct({
  type: String$1.check(makeFilter((type) => !KNOWN_EVENT_TYPES.has(type)))
}).pipe(
  decodeTo(Struct({ type: Literal("unknown") }), {
    decode: transform(() => ({ type: "unknown" })),
    encode: forbidden(() => "Unknown Cohere stream events are decode-only")
  })
);
const Event = Union([
  Struct({ type: Literal("message-start") }),
  Struct({
    type: Literals(["content-start", "content-delta"]),
    index: Number,
    delta: Struct({
      message: Struct({
        content: Struct({ text: optional(String$1), thinking: optional(String$1) })
      })
    })
  }),
  Struct({ type: Literal("content-end"), index: Number }),
  Struct({
    type: Literal("tool-plan-delta"),
    delta: Struct({ message: Struct({ tool_plan: String$1 }) })
  }),
  Struct({
    type: Literals(["tool-call-start", "tool-call-delta"]),
    index: Number,
    delta: Struct({
      message: Struct({
        tool_calls: Struct({
          id: optional(String$1),
          function: Struct({ name: optional(String$1), arguments: optional(String$1) })
        })
      })
    })
  }),
  Struct({ type: Literal("tool-call-end"), index: Number }),
  Struct({
    type: Literal("message-end"),
    delta: Struct({ finish_reason: String$1, usage: optional(NativeUsage) })
  }),
  // Citation output is outside this basic chat surface.
  Struct({ type: Literals(["citation-start", "citation-end"]) }),
  UnknownEvent
]);
const TOOL_CHOICE = { auto: void 0, none: "NONE", required: "REQUIRED", tool: "REQUIRED" };
const fromRequest = fn("CohereChat.fromRequest")(function* (request) {
  const options = yield* validateWith(decodeUnknownEffect(Options))(request.providerOptions ?? {});
  const definitions = flattenTools(request.tools);
  const messages = request.system.length ? [
    {
      role: "system",
      content: request.system.length === 1 ? request.system[0].text : request.system.map((part) => ({ type: "text", text: part.text }))
    }
  ] : [];
  for (const message of request.messages) {
    if (message.role === "system") {
      messages.push({ role: "user", content: (yield* wrappedSystemUpdate("Cohere Chat", message)).text });
      continue;
    }
    if (message.role === "tool") {
      for (const part of message.content) {
        if (part.type !== "tool-result")
          return yield* unsupportedContent("Cohere Chat", "tool", ["tool-result"]);
        if (part.result.type === "content" && part.result.value.some((item) => item.type === "file"))
          return yield* invalidRequest("Cohere Chat does not support file content in tool results");
        messages.push({ role: "tool", tool_call_id: part.id, content: toolResultText(part) });
      }
      continue;
    }
    const content = [];
    const calls = [];
    const plans = [];
    for (const part of message.content) {
      if (part.type === "text") {
        content.push({ type: "text", text: part.text });
        continue;
      }
      if (message.role === "assistant" && part.type === "reasoning") {
        if (part.providerMetadata?.cohere?.toolPlan === true) plans.push(part.text);
        else content.push({ type: "thinking", thinking: part.text });
        continue;
      }
      if (message.role === "assistant" && part.type === "tool-call") {
        const args = encodeJson(part.input);
        calls.push({ id: part.id, type: "function", function: { name: part.name, arguments: args } });
        continue;
      }
      if (message.role === "user" && part.type === "media" && part.media.mediaType.startsWith("image/")) {
        const url = mediaUrl(part.media) ?? (yield* requireInlineMedia("Cohere Chat", part.media)).dataUrl;
        content.push({ type: "image_url", image_url: { url } });
        continue;
      }
      return yield* unsupportedContent(
        "Cohere Chat",
        message.role,
        message.role === "user" ? ["text", "media"] : ["text", "reasoning", "tool-call"]
      );
    }
    messages.push({
      role: message.role,
      content: content.length ? content : void 0,
      tool_calls: calls.length ? calls : void 0,
      tool_plan: plans.length ? plans.join("") : void 0
    });
  }
  const selected = request.toolChoice?.type === "tool" ? request.toolChoice.name : void 0;
  const tools = selected === void 0 ? definitions : definitions.filter((tool) => tool.name === selected);
  if (selected !== void 0 && tools.length === 0)
    return yield* invalidRequest("Cohere Chat tool choice must name an available tool");
  if (tools.some((tool) => tool.native !== void 0))
    return yield* invalidRequest("Cohere Chat does not support provider-defined tools");
  return {
    model: request.model.id,
    messages,
    stream: true,
    tools: tools.length ? tools.map((tool) => ({
      type: "function",
      function: { name: tool.name, description: tool.description, parameters: tool.inputSchema }
    })) : void 0,
    tool_choice: TOOL_CHOICE[request.toolChoice?.type ?? "auto"],
    thinking: options.thinking && {
      type: options.thinking.type ?? "enabled",
      // Cohere rejects budgets above max_tokens; fitting also leaves room for the answer.
      token_budget: options.thinking.tokenBudget === void 0 ? void 0 : fitThinkingBudget(options.thinking.tokenBudget, request.maxTokens)
    },
    max_tokens: request.maxTokens,
    temperature: request.temperature,
    p: request.topP,
    k: request.topK,
    seed: request.seed,
    stop_sequences: request.stop,
    frequency_penalty: request.frequencyPenalty,
    presence_penalty: request.presencePenalty
  };
});
const finishDetails = (raw) => {
  switch (raw) {
    case "COMPLETE":
    case "STOP_SEQUENCE":
      return { reason: "stop", raw };
    case "MAX_TOKENS":
      return { reason: "length", raw };
    case "TOOL_CALL":
      return { reason: "tool-calls", raw };
    case "ERROR":
    case "TIMEOUT":
      return { reason: "error", raw };
    default:
      return { reason: "unknown", raw };
  }
};
const mapUsage = (usage) => new Usage({
  inputTokens: usage.tokens?.input_tokens,
  outputTokens: usage.tokens?.output_tokens,
  nonCachedInputTokens: subtractTokens(usage.tokens?.input_tokens, usage.cached_tokens),
  cacheReadInputTokens: usage.cached_tokens,
  reasoningTokens: usage.tokens?.reasoning_tokens,
  totalTokens: totalTokens(usage.tokens?.input_tokens, usage.tokens?.output_tokens, void 0),
  providerMetadata: { cohere: usage }
});
const step = fnUntraced(function* (state, event) {
  const events = [];
  switch (event.type) {
    case "message-start":
      return [{ ...state, lifecycle: start(state.lifecycle) }, events];
    case "content-delta": {
      const id = String(event.index);
      const content = event.delta.message.content;
      const lifecycle = content.thinking !== void 0 ? reasoningDelta(state.lifecycle, events, id, content.thinking) : textDelta(state.lifecycle, events, id, content.text ?? "");
      return [{ ...state, lifecycle }, events];
    }
    case "content-end": {
      const id = String(event.index);
      const lifecycle = textEnd(reasoningEnd(state.lifecycle, events, id), events, id);
      return [{ ...state, lifecycle }, events];
    }
    case "tool-plan-delta": {
      const plan = event.delta.message.tool_plan;
      const lifecycle = reasoningDelta(state.lifecycle, events, "tool-plan", plan, {
        cohere: { toolPlan: true }
      });
      return [{ ...state, lifecycle }, events];
    }
    case "tool-call-start":
    case "tool-call-delta": {
      const call = event.delta.message.tool_calls;
      const result = appendOrStart(
        ADAPTER,
        state.tools,
        event.index,
        { id: call.id, name: call.function.name, text: call.function.arguments ?? "" },
        "Cohere tool call is missing id or name"
      );
      if (isError(result)) return yield* result;
      return [{ ...state, tools: result.tools }, result.events];
    }
    case "tool-call-end": {
      const result = yield* finish$1(ADAPTER, state.tools, event.index);
      return [{ ...state, tools: result.tools }, result.events ?? []];
    }
    case "message-end": {
      const pending = yield* finishAll(ADAPTER, state.tools);
      events.push(...pending.events);
      const lifecycle = finish(state.lifecycle, events, {
        ...finishDetails(event.delta.finish_reason),
        usage: event.delta.usage && mapUsage(event.delta.usage)
      });
      return [{ tools: pending.tools, lifecycle, finished: true }, events];
    }
    default:
      return [state, events];
  }
});
const protocol = make({
  id: ADAPTER,
  body: { schema: Body, from: fromRequest },
  stream: {
    event: jsonEvent(Event),
    initial: () => ({ lifecycle: initial(), tools: empty(), finished: false }),
    step,
    terminal: (event) => event.type === "message-end"
  }
});
const route = Route.make({
  id: ADAPTER,
  provider: "cohere",
  providerMetadataKey: "cohere",
  protocol,
  endpoint: path("/chat", { baseURL: DEFAULT_BASE_URL }),
  framing: sse
});

export { DEFAULT_BASE_URL, protocol, route };
