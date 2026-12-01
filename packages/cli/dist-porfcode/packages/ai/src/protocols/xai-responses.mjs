import * as XAIResponses from "./xai-responses.mjs";
import { make } from '../route/protocol.mjs';
import { protocol as protocol$1, fromRequestWithAdapter, OpenResponsesBody, lowerTools } from './open-responses.mjs';
import { flattenRequest, unsupportedOperation, validateWith, flattenTools, mediaUrl, JsonObject, optionalNull } from './shared.mjs';
import { stream, common } from './utils/responses-hosted-tools.mjs';
import { make as make$1 } from './utils/responses-compaction.mjs';
import { tools } from './openai-freeform.mjs';
import { fn } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { decodeUnknownEffect, Struct, optional, Number, is, Union, StructWithRest, String, tag, Unknown } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const ADAPTER = "xai-responses";
const NAME = "xAI Responses";
const XAIResponsesHostedToolItem = Union([
  StructWithRest(
    Struct({
      type: tag("x_search_call"),
      id: String,
      status: optional(String),
      action: optionalNull(JsonObject)
    }),
    [JsonObject]
  ),
  StructWithRest(
    Struct({
      type: tag("image_generation_call"),
      id: String,
      status: optional(String),
      result: optional(Unknown),
      error: optional(Unknown)
    }),
    [JsonObject]
  )
]);
const Options = Struct({
  minP: optional(Number)
});
const Body = Struct({
  ...OpenResponsesBody.fields,
  top_k: optional(Number),
  min_p: optional(Number)
});
const adapter = {
  id: ADAPTER,
  name: NAME,
  lowerMedia: ({ part, media }) => {
    if (part.media.kind !== "video") return void 0;
    const filename = part.filename ?? "file";
    const url = mediaUrl(part.media);
    if (url) return { type: "input_file", filename, file_url: url };
    return media && { type: "input_file", filename, file_data: media.dataUrl };
  },
  restoreHostedToolItem: (item) => is(XAIResponsesHostedToolItem)(item) ? item : void 0
};
const fromRequest = fn("XAIResponses.fromRequest")(function* (request) {
  if (request.providerOptions?.contextManagement !== void 0)
    return yield* unsupportedOperation({
      operation: "in-band-compaction",
      provider: request.model.provider,
      route: request.model.route.id,
      message: "xAI requires explicit compaction through ai.compact; automatic context management is not supported"
    });
  const options = yield* validateWith(decodeUnknownEffect(Options))(request.providerOptions ?? {});
  const body = yield* fromRequestWithAdapter(request, adapter);
  return {
    ...body,
    presence_penalty: void 0,
    frequency_penalty: void 0,
    top_k: request.topK,
    min_p: options.minP
  };
});
const HOSTED_TOOLS = {
  ...common,
  x_search_call: { name: "x_search", input: (item) => item.action ?? {} },
  image_generation_call: { name: "image_generation", input: () => ({}) }
};
const protocol = make({
  id: ADAPTER,
  body: {
    schema: Body,
    from: fromRequest
  },
  stream: stream(adapter, HOSTED_TOOLS),
  supportsEffortUpdates: protocol$1.supportsEffortUpdates
});
const compactFlat = make$1(
  adapter,
  (request) => lowerTools(flattenTools(request.tools), adapter, tools(request))
);
const compact = (request, executor, options) => compactFlat(flattenRequest(request), executor, options);

export { compact, protocol };
