import * as ZAIChat from "./zai-chat.mjs";
import { make } from '../route/protocol.mjs';
import { protocol as protocol$1, bodyFields } from './openai-chat.mjs';
import { validateWith, knownString } from './shared.mjs';
import './utils/open-responses-options.mjs';
import { fn } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { decodeUnknownEffect, Struct, optional, String, Boolean } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { ReasoningEffort } from '../schema/options.mjs';

const Options = Struct({
  reasoningEffort: optional(ReasoningEffort),
  thinking: optional(
    Struct({
      type: optional(knownString()),
      /** False retains historical reasoning; omission preserves the endpoint's default. */
      clear_thinking: optional(Boolean)
    })
  ),
  toolStream: optional(Boolean),
  doSample: optional(Boolean),
  responseFormat: optional(Struct({ type: knownString() })),
  requestID: optional(String),
  userID: optional(String)
});
const Body = Struct({
  ...bodyFields,
  thinking: Options.fields.thinking,
  do_sample: Options.fields.doSample,
  response_format: Options.fields.responseFormat,
  request_id: Options.fields.requestID,
  user_id: Options.fields.userID
});
const supportsToolStreaming = (modelID) => {
  const match = /(?:^|\/)glm-(\d+)(?:\.(\d+))?(?:-|$)/i.exec(modelID);
  return match !== null && (Number(match[1]) > 4 || Number(match[1]) === 4 && Number(match[2] ?? 0) >= 6);
};
const fromRequest = fn("ZAIChat.fromRequest")(function* (request) {
  const options = yield* validateWith(decodeUnknownEffect(Options))(request.providerOptions ?? {});
  const body = yield* protocol$1.body.from(request);
  return {
    ...body,
    thinking: options.thinking,
    tool_stream: options.toolStream ?? (body.tools?.length && supportsToolStreaming(request.model.id) ? true : void 0),
    do_sample: options.doSample,
    response_format: options.responseFormat,
    request_id: options.requestID,
    user_id: options.userID
  };
});
const compatibility = {
  maxTokensField: "max_tokens",
  reasoningField: "reasoning_content",
  zaiToolStream: false
};
const capabilities = { tools: { strict: false } };
const protocol = make({
  id: "zai-chat",
  body: { schema: Body, from: fromRequest },
  stream: protocol$1.stream
});

export { capabilities, compatibility, protocol };
