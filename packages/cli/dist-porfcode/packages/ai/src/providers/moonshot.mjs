import * as Moonshot from "./moonshot.mjs";
import { framing as framing$1, protocol } from '../protocols/anthropic-messages.mjs';
import { framing, protocol as protocol$2, bodyFields } from '../protocols/openai-chat.mjs';
import { protocol as protocol$1 } from '../protocols/open-responses.mjs';
import { validateWith } from '../protocols/shared.mjs';
import { Route } from '../route/client.mjs';
import { path } from '../route/endpoint.mjs';
import { sse } from '../route/framing.mjs';
import { make } from '../route/protocol.mjs';
import { ProviderID } from '../schema/ids.mjs';
import '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import '../schema/errors.mjs';
import { bearerRouteDefaults, toConfig } from './settings.mjs';
import { fn } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { decodeUnknownEffect, Struct, optional, String, NullOr } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const id = ProviderID.make("moonshotai");
const ChatOptions = Struct({
  reasoningEffort: optional(String),
  thinking: optional(
    Struct({ type: String, keep: optional(NullOr(String)) })
  )
});
const chatProtocol = make({
  id: "moonshot-chat",
  body: {
    schema: Struct({ ...bodyFields, thinking: ChatOptions.fields.thinking }),
    from: fn("Moonshot.chatFromRequest")(function* (request) {
      const options = yield* validateWith(decodeUnknownEffect(ChatOptions))(
        request.providerOptions ?? {}
      );
      return { ...yield* protocol$2.body.from(request), thinking: options.thinking };
    })
  },
  stream: protocol$2.stream
});
const chatRoute = Route.make({
  id: "moonshot-chat",
  provider: id,
  providerMetadataKey: "moonshot",
  protocol: chatProtocol,
  endpoint: path("/chat/completions", { baseURL: "https://api.moonshot.ai/v1" }),
  framing: framing
});
const messagesRoute = Route.make({
  id: "moonshot-messages",
  provider: id,
  providerMetadataKey: "moonshot",
  protocol: protocol,
  endpoint: path("/messages", { baseURL: "https://api.moonshot.ai/anthropic/v1" }),
  framing: framing$1
});
const responsesRoute = Route.make({
  id: "moonshot-responses",
  provider: id,
  providerMetadataKey: "moonshot",
  protocol: protocol$1,
  endpoint: path("/responses", { baseURL: "https://api.moonshot.ai/v1" }),
  framing: sse
});
const routes = [chatRoute, messagesRoute, responsesRoute];
const configure = (input = {}) => {
  const defaults = bearerRouteDefaults(input, ["MOONSHOT_API_KEY", "MOONSHOTAI_API_KEY"]);
  const chat2 = (modelID) => chatRoute.with(defaults).model({
    id: modelID,
    compatibility: {
      maxTokensField: "max_tokens",
      sanitizer: "moonshot",
      reasoningField: "reasoning_content"
    },
    capabilities: { tools: { strict: false }, cache: { affinity: true } }
  });
  const messages2 = (modelID) => messagesRoute.with(defaults).model({
    id: modelID,
    compatibility: { requireSignature: false, sanitizer: "moonshot" }
  });
  const responses2 = (modelID) => responsesRoute.with(defaults).model({ id: modelID, compatibility: { sanitizer: "moonshot" } });
  return { id, model: chat2, chat: chat2, messages: messages2, responses: responses2, configure };
};
const provider = configure();
const chat = provider.chat;
const messages = provider.messages;
const responses = provider.responses;
const model = (modelID, settings) => configure(toConfig(settings)).model(modelID);

export { moonshot as Moonshot, chat, configure, id, messages, model, provider, responses, routes };
