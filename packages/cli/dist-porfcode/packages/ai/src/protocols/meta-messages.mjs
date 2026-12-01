import * as MetaMessages from "./meta-messages.mjs";
import { make } from '../route/protocol.mjs';
import '../schema/ids.mjs';
import { CacheTTL } from '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import '../schema/errors.mjs';
import { protocol as protocol$1, AnthropicMessagesBody } from './anthropic-messages.mjs';
import { WebSearch as WebSearch$1 } from './meta-responses.mjs';
import { flattenTools, validateWith, invalidRequest, optionalArray, JsonObject } from './shared.mjs';
import { fn, forEach, gen } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { decodeUnknownEffect, Struct, Union, String, optional, Literal, tag } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const WebSearch = Struct({
  type: Literal("web_search"),
  name: Literal("web_search"),
  user_location: WebSearch$1.fields.user_location
});
const MetaCacheControl = Struct({
  type: tag("ephemeral"),
  ttl: optional(CacheTTL)
});
const FunctionTool = Struct({
  name: String,
  description: String,
  input_schema: JsonObject,
  cache_control: optional(MetaCacheControl)
});
const Body = Struct({
  ...AnthropicMessagesBody.fields,
  tools: optionalArray(Union([FunctionTool, WebSearch]))
});
const fromRequest = fn("MetaMessages.fromRequest")(function* (request) {
  const body = yield* protocol$1.body.from(request);
  const definitions = flattenTools(request.tools);
  return {
    ...body,
    messages: body.messages.map((message) => {
      if (message.role !== "user") return message;
      const videos = [];
      const content = message.content.map((block) => {
        if (block.type !== "tool_result" || typeof block.content === "string") return block;
        videos.push(...block.content.filter((item) => item.type === "video"));
        return { ...block, content: block.content.filter((item) => item.type !== "video") };
      });
      return videos.length === 0 ? message : { ...message, content: [...content, ...videos] };
    }),
    tools: body.tools === void 0 ? void 0 : yield* forEach(
      body.tools,
      (tool, index) => gen(function* () {
        const native = definitions[index]?.native;
        if (native === void 0) return tool;
        const search = yield* validateWith(decodeUnknownEffect(WebSearch$1))(
          native.meta
        );
        if (search.search_context_size !== void 0)
          return yield* invalidRequest("Meta Messages does not support searchContextSize");
        return { type: "web_search", name: "web_search", user_location: search.user_location };
      })
    )
  };
});
const protocol = make({
  id: "meta-messages",
  body: { schema: Body, from: fromRequest },
  stream: protocol$1.stream,
  supportsEffortUpdates: protocol$1.supportsEffortUpdates,
  toolUpdates: protocol$1.toolUpdates
});

export { protocol };
