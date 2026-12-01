import * as MetaResponses from "./meta-responses.mjs";
import { make } from '../route/protocol.mjs';
import '../schema/ids.mjs';
import '../schema/options.mjs';
import { AssistantMessage, ToolResultPart } from '../schema/messages.mjs';
import { LLMEvent } from '../schema/events.mjs';
import '../schema/errors.mjs';
import { httpTransport as httpTransport$1, protocol as protocol$1, terminal, OpenResponsesBody, initial, normalize, fromRequestWithAdapter, step as step$1 } from './open-responses.mjs';
import { validateWith, eventError, optionalNull, optionalArray, JsonObject } from './shared.mjs';
import { isItem, common, onDone } from './utils/responses-hosted-tools.mjs';
import { detectMediaType } from '../utils/media-type.mjs';
import { fnUntraced, fn, mapError, fromResult } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { is, decodeUnknownEffect, Struct, String as String$1, optional, Unknown, Literal, Union, Array as ArraySchema, Boolean } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { encodeJson } from '../utils/json.mjs';
import { decode } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/encoding/Base64.mjs';

const ADAPTER = "meta-responses";
const NAME = "Meta Responses";
const WebSearch = Struct({
  type: Literal("web_search"),
  search_context_size: optional(String$1),
  user_location: optional(
    Struct({
      type: Literal("approximate"),
      city: optional(String$1),
      region: optional(String$1),
      country: optional(String$1),
      timezone: optional(String$1)
    })
  )
});
const ImageGeneration = Struct({
  type: Literal("image_generation"),
  size: optional(String$1),
  output_format: optional(String$1),
  reasoning_strength: optional(String$1),
  enable_image_search: optional(Boolean),
  enable_web_search: optional(Boolean),
  enable_shell: optional(Boolean)
});
const NativeTool = Union([WebSearch, ImageGeneration]);
const ImageItem = Struct({
  type: Literal("image_generation_call"),
  id: String$1,
  status: optional(String$1),
  result: optionalNull(String$1),
  output_format: optional(String$1),
  error: optional(Unknown)
});
const MessageAnnotations = Struct({
  content: ArraySchema(Struct({ annotations: optionalArray(JsonObject) }))
});
const adapter = {
  id: ADAPTER,
  name: NAME,
  nativeTool: (native) => validateWith(decodeUnknownEffect(NativeTool))(native.meta),
  restoreHostedToolItem: (item) => is(ImageItem)(item) ? item : void 0
};
const fromRequest = fn("MetaResponses.fromRequest")(function* (request) {
  const key = request.model.route.providerMetadataKey ?? String(request.model.provider);
  const body = yield* fromRequestWithAdapter(
    {
      ...request,
      messages: request.messages.map(
        (message) => message.role !== "assistant" ? message : new AssistantMessage({
          ...message,
          content: message.content.map((part) => {
            if (part.type !== "tool-result" || !part.providerExecuted || part.name !== "image_generation" || part.result.type !== "content" || part.providerMetadata?.[key]?.itemId !== part.id)
              return part;
            return ToolResultPart.make({
              ...part,
              result: {
                type: "json",
                value: { type: "image_generation_call", id: part.id, status: "completed", result: null }
              }
            });
          })
        })
      )
    },
    adapter
  );
  const input = [];
  const videos = [];
  const flushVideos = () => {
    if (videos.length > 0) input.push({ type: "message", role: "user", content: videos.splice(0) });
  };
  for (const item of body.input) {
    if (!isFunctionCallOutput(item)) {
      flushVideos();
      input.push(item);
      continue;
    }
    if (typeof item.output === "string") {
      input.push(item);
      continue;
    }
    const content = item.output.filter((part) => part.type !== "input_video");
    videos.push(...item.output.filter((part) => part.type === "input_video"));
    input.push({
      ...item,
      output: content.length === 0 && item.output.length > 0 ? "Video attached in the following user message." : content
    });
  }
  flushVideos();
  return { ...body, input };
});
const isFunctionCallOutput = (item) => item.type === "function_call_output" || item.type === "custom_tool_call_output";
const HOSTED_TOOLS = {
  web_search_call: common.web_search_call,
  image_generation_call: {
    name: "image_generation",
    input: () => ({}),
    result: fnUntraced(function* (raw) {
      const item = yield* decodeUnknownEffect(ImageItem)(raw).pipe(
        mapError(
          (cause) => eventError(
            ADAPTER,
            "Meta returned an invalid image item",
            encodeJson(raw),
            cause
          )
        )
      );
      if (item.error !== void 0 && item.error !== null) return { type: "error", value: item.error };
      if (!item.result)
        return yield* eventError(
          ADAPTER,
          "Meta returned an image without data",
          encodeJson(raw)
        );
      const data = yield* fromResult(decode(item.result)).pipe(
        mapError(
          (cause) => eventError(
            ADAPTER,
            "Meta returned invalid image base64",
            encodeJson(raw),
            cause
          )
        )
      );
      const mime = item.output_format === void 0 ? detectMediaType(data) ?? "application/octet-stream" : `image/${item.output_format}`;
      return {
        type: "content",
        value: [{ type: "file", uri: `data:${mime};base64,${item.result}`, mime }]
      };
    })
  }
};
const onEvent = fnUntraced(function* (state, input) {
  const event = normalize(state, input);
  if (event.type === "response.output_item.done" && event.item && isItem(event.item, HOSTED_TOOLS))
    return yield* onDone(state, event.item, HOSTED_TOOLS);
  const result = yield* step$1(state, event);
  if (event.type !== "response.output_item.done" || event.item?.type !== "message") return result;
  const message = yield* decodeUnknownEffect(MessageAnnotations)(event.item).pipe(
    mapError(
      (cause) => eventError(
        ADAPTER,
        "Meta returned invalid message annotations",
        encodeJson(event),
        cause
      )
    )
  );
  const annotations = message.content.flatMap((part) => part.annotations ?? []);
  if (annotations.length === 0) return result;
  return [
    result[0],
    result[1].map(
      (item) => LLMEvent.is.textEnd(item) ? LLMEvent.textEnd({
        ...item,
        providerMetadata: {
          ...item.providerMetadata,
          [state.providerMetadataKey]: { ...item.providerMetadata?.[state.providerMetadataKey], annotations }
        }
      }) : item
    )
  ];
});
const step = fnUntraced(function* (state, input) {
  const completedItems = new Set(state.completedItems);
  const event = normalize(state, input);
  if (event.type === "response.output_item.done" && event.item && completedItems.has(event.item.id))
    return [state, []];
  const events = [];
  let current = state;
  if (event.type === "response.completed") {
    for (const [index, item] of (event.response?.output ?? []).entries()) {
      const done = normalize(current, { type: "response.output_item.done", item, output_index: index });
      if (!done.item || completedItems.has(done.item.id) || completedItems.has(state.outputItems[index] ?? "")) continue;
      const result2 = yield* onEvent(current, done);
      current = result2[0];
      events.push(...result2[1]);
      completedItems.add(done.item.id);
    }
  }
  const result = yield* onEvent(current, event);
  if (event.type === "response.output_item.done" && event.item) completedItems.add(event.item.id);
  return [{ ...result[0], completedItems }, [...events, ...result[1]]];
});
const protocol = make({
  id: ADAPTER,
  body: { schema: OpenResponsesBody, from: fromRequest },
  stream: {
    event: protocol$1.stream.event,
    initial: (request) => ({ ...initial(request, adapter), completedItems: /* @__PURE__ */ new Set() }),
    step,
    terminal: terminal
  },
  supportsEffortUpdates: protocol$1.supportsEffortUpdates
});
const httpTransport = httpTransport$1;

export { ImageGeneration, WebSearch, httpTransport, protocol };
