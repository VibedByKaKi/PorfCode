import * as MiniMax from "./minimax.mjs";
import { framing, protocol } from '../protocols/anthropic-messages.mjs';
import { MiniMaxImages } from '../protocols/minimax-images.mjs';
import { MiniMaxVideo } from '../protocols/minimax-video.mjs';
import { framing as framing$1, protocol as protocol$2, bodyFields } from '../protocols/openai-chat.mjs';
import { protocol as protocol$1 } from '../protocols/open-responses.mjs';
import { validateWith } from '../protocols/shared.mjs';
import { Route } from '../route/client.mjs';
import { path } from '../route/endpoint.mjs';
import { sse } from '../route/framing.mjs';
import { deployment } from '../route/media.mjs';
import { make } from '../route/protocol.mjs';
import { ProviderID } from '../schema/ids.mjs';
import '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import '../schema/errors.mjs';
import { bearerRouteDefaults, toConfig } from './settings.mjs';
import { fn } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { decodeUnknownEffect, Struct, Boolean, optional, String } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const id = ProviderID.make("minimax");
const ChatOptions = Struct({
  thinking: optional(Struct({ type: String })),
  reasoningSplit: optional(Boolean)
});
const chatProtocol = make({
  id: "minimax-chat",
  body: {
    schema: Struct({
      ...bodyFields,
      thinking: ChatOptions.fields.thinking,
      reasoning_split: Boolean
    }),
    from: fn("MiniMax.chatFromRequest")(function* (request) {
      const options = yield* validateWith(decodeUnknownEffect(ChatOptions))(
        request.providerOptions ?? {}
      );
      return {
        ...yield* protocol$2.body.from(request),
        thinking: options.thinking,
        // MiniMax otherwise embeds <think> tags in ordinary assistant text.
        reasoning_split: options.reasoningSplit ?? true
      };
    })
  },
  stream: protocol$2.stream
});
const messagesRoute = Route.make({
  id: "minimax-messages",
  provider: id,
  providerMetadataKey: "minimax",
  protocol: protocol,
  endpoint: path("/messages", { baseURL: "https://api.minimax.io/anthropic/v1" }),
  framing: framing,
  headers: () => ({ "anthropic-version": "2023-06-01" })
});
const chatRoute = Route.make({
  id: "minimax-chat",
  provider: id,
  providerMetadataKey: "minimax",
  protocol: chatProtocol,
  endpoint: path("/chat/completions", { baseURL: "https://api.minimax.io/v1" }),
  framing: framing$1
});
const responsesRoute = Route.make({
  id: "minimax-responses",
  provider: id,
  providerMetadataKey: "minimax",
  protocol: protocol$1,
  endpoint: path("/responses", { baseURL: "https://api.minimax.io/v1" }),
  framing: sse
});
const routes = [messagesRoute, chatRoute, responsesRoute];
const configure = (input = {}) => {
  const defaults = bearerRouteDefaults(input, "MINIMAX_API_KEY");
  const messages2 = (modelID) => messagesRoute.with(defaults).model({
    id: modelID,
    compatibility: { requireSignature: false }
  });
  const chat2 = (modelID) => chatRoute.with(defaults).model({
    id: modelID,
    capabilities: { tools: { strict: false } }
  });
  const responses2 = (modelID) => responsesRoute.with(defaults).model({ id: modelID });
  const media = deployment(input, defaults.auth);
  const image2 = (modelID, providerOptions) => MiniMaxImages.model({ ...media, id: modelID, providerOptions });
  const videoBaseURL = media.baseURL?.replace(/(\/v1)?\/*$/, "");
  const video2 = (modelID, providerOptions) => MiniMaxVideo.model({ ...media, baseURL: videoBaseURL, id: modelID, providerOptions });
  return { id, model: messages2, messages: messages2, chat: chat2, responses: responses2, image: image2, video: video2, configure };
};
const provider = configure();
const model = (modelID, settings) => configure(toConfig(settings)).model(modelID);
const imageModel = (modelID, settings) => {
  const input = toConfig(settings);
  return configure(input).image(modelID, input.providerOptions);
};
const videoModel = (modelID, settings) => {
  const input = toConfig(settings);
  return configure(input).video(modelID, input.providerOptions);
};
const messages = provider.messages;
const chat = provider.chat;
const responses = provider.responses;
const image = provider.image;
const video = provider.video;

export { minimax as MiniMax, chat, configure, id, image, imageModel, messages, model, provider, responses, routes, video, videoModel };
