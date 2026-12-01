import * as ZAIMessages from "./zai-messages.mjs";
import { make } from '../route/protocol.mjs';
import { protocol as protocol$1, AnthropicMessagesBody } from './anthropic-messages.mjs';
import { validateWith, knownString } from './shared.mjs';
import './utils/open-responses-options.mjs';
import { fn } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { decodeUnknownEffect, Struct, optional } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { ReasoningEffort } from '../schema/options.mjs';

const Options = Struct({
  effort: optional(ReasoningEffort),
  thinking: optional(Struct({ type: knownString() }))
});
const Body = Struct({
  ...AnthropicMessagesBody.fields,
  thinking: Options.fields.thinking
});
const fromRequest = fn("ZAIMessages.fromRequest")(function* (request) {
  const options = yield* validateWith(decodeUnknownEffect(Options))(request.providerOptions ?? {});
  const body = yield* protocol$1.body.from({
    ...request,
    providerOptions: { ...request.providerOptions, thinking: void 0 }
  });
  return { ...body, thinking: options.thinking };
});
const protocol = make({
  id: "zai-messages",
  body: { schema: Body, from: fromRequest },
  stream: protocol$1.stream,
  supportsEffortUpdates: protocol$1.supportsEffortUpdates,
  toolUpdates: protocol$1.toolUpdates
});

export { protocol };
