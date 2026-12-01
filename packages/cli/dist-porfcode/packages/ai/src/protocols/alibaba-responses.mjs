import * as AlibabaResponses from "./alibaba-responses.mjs";
import { make } from '../route/protocol.mjs';
import { protocol as protocol$1, fromRequestWithAdapter, coreFields } from './open-responses.mjs';
import { validateWith, JsonObject, eventError } from './shared.mjs';
import './utils/open-responses-options.mjs';
import { stream, onDone, common } from './utils/responses-hosted-tools.mjs';
import { fn, mapError, flatMap } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { decodeUnknownEffect, Struct, optional, String, Boolean, is, StructWithRest, Array as ArraySchema, Literal, Literals } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { ReasoningEffort } from '../schema/options.mjs';
import { encodeJson } from '../utils/json.mjs';

const Options = Struct({
  reasoningEffort: optional(ReasoningEffort),
  enableThinking: optional(Boolean),
  store: optional(Boolean),
  previousResponseId: optional(String),
  conversation: optional(String)
});
const NativeTool = Struct({ type: Literals(["web_search", "web_extractor", "code_interpreter"]) });
const WebExtractorItem = StructWithRest(
  Struct({
    type: Literal("web_extractor_call"),
    id: String,
    urls: optional(ArraySchema(String)),
    goal: optional(String)
  }),
  [JsonObject]
);
const Body = Struct({
  ...coreFields,
  enable_thinking: Options.fields.enableThinking,
  previous_response_id: Options.fields.previousResponseId,
  conversation: Options.fields.conversation,
  stream: Literal(true)
});
const adapter = {
  id: "alibaba-responses",
  name: "Alibaba Responses",
  nativeTool: (native) => validateWith(decodeUnknownEffect(NativeTool))(native.alibaba),
  restoreHostedToolItem: (item) => is(WebExtractorItem)(item) ? item : void 0
};
const tools = {
  web_search_call: common.web_search_call,
  code_interpreter_call: { name: "code_interpreter", input: (item) => ({ code: item.code }) }
};
const protocol = make({
  id: adapter.id,
  body: {
    schema: Body,
    from: fn("AlibabaResponses.fromRequest")(function* (req) {
      const opts = yield* validateWith(decodeUnknownEffect(Options))(req.providerOptions ?? {});
      const body = yield* fromRequestWithAdapter(req, adapter);
      const choice = body.tool_choice;
      return {
        ...body,
        enable_thinking: opts.enableThinking,
        previous_response_id: opts.previousResponseId,
        conversation: opts.conversation,
        // Model Studio expresses named selection through allowed_tools.
        tool_choice: typeof choice === "object" && choice.type === "function" ? { type: "allowed_tools", mode: "required", tools: [choice] } : choice
      };
    })
  },
  stream: stream(adapter, tools, (state, event) => {
    if (event.type !== "response.output_item.done" || event.item?.type !== "web_extractor_call") return void 0;
    return decodeUnknownEffect(WebExtractorItem)(event.item).pipe(
      mapError(
        (cause) => eventError(
          adapter.id,
          "Alibaba returned an invalid web extraction item",
          encodeJson(event),
          cause
        )
      ),
      flatMap(
        (item) => onDone(state, item, {
          web_extractor_call: { name: "web_extractor", input: () => ({ urls: item.urls, goal: item.goal }) }
        })
      )
    );
  }),
  supportsEffortUpdates: protocol$1.supportsEffortUpdates
});

export { protocol };
