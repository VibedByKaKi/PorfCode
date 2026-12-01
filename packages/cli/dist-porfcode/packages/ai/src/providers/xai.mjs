import { bearer } from '../route/auth-options.mjs';
import { Route } from '../route/client.mjs';
import { path } from '../route/endpoint.mjs';
import { deployment } from '../route/media.mjs';
import { ProviderID } from '../schema/ids.mjs';
import '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import '../schema/errors.mjs';
import { framing, protocol as protocol$1 } from '../protocols/openai-chat.mjs';
import { OpenResponsesChannel } from '../protocols/open-responses-channel.mjs';
import { protocol, compact } from '../protocols/xai-responses.mjs';
import { XAIImages } from '../protocols/xai-images.mjs';
import { XAIVideo } from '../protocols/xai-video.mjs';
import { toConfig } from './settings.mjs';

const id = ProviderID.make("xai");
const baseURL = "https://api.x.ai/v1";
const RESPONSES_WEBSOCKET_ROTATE_AFTER_MS = 24 * 60 * 1e3;
const responsesRoute = Route.make({
  compact: { endpoint: compact },
  id: "xai-responses",
  provider: id,
  providerMetadataKey: "xai",
  protocol: protocol,
  endpoint: path("/responses", { baseURL }),
  transport: OpenResponsesChannel.transport({
    id: "xai-responses",
    name: "xAI Responses",
    rotateAfterMs: RESPONSES_WEBSOCKET_ROTATE_AFTER_MS,
    // xAI continues a chain only from stored responses: with `store: false` (the route default) `previous_response_id`
    // fails with "Response with id=… not found", so those steps are sent in full over the reused connection. It also
    // rejects `instructions` next to `previous_response_id` and keeps the instructions of the response it continues.
    continuation: ({ instructions: _instructions, ...request }) => request.store === false ? void 0 : request
  }),
  options: { providerOptions: { store: false, include: ["reasoning.encrypted_content"] } }
});
const chatRoute = Route.make({
  id: "xai-chat",
  provider: id,
  providerMetadataKey: "xai",
  protocol: protocol$1,
  endpoint: path("/chat/completions", { baseURL }),
  framing: framing,
  headers: ({ request }) => request.affinity ? { "x-grok-conv-id": request.affinity } : {}
});
const routes = [responsesRoute, chatRoute];
const auth = (options) => bearer(options, "XAI_API_KEY");
const configuredResponsesRoute = (input) => {
  const { apiKey: _, auth: _auth, baseURL: endpoint, ...rest } = input;
  return responsesRoute.with({
    ...rest,
    endpoint: { baseURL: endpoint ?? baseURL },
    auth: auth(input)
  });
};
const configuredChatRoute = (input) => {
  const { apiKey: _, auth: _auth, baseURL: endpoint, ...rest } = input;
  return chatRoute.with({
    ...rest,
    endpoint: { baseURL: endpoint ?? baseURL },
    auth: auth(input)
  });
};
const configure = (input = {}) => {
  const responsesRoute2 = configuredResponsesRoute(input);
  const chatRoute2 = configuredChatRoute(input);
  const responses2 = (modelID) => responsesRoute2.model({ id: modelID });
  const chat2 = (modelID) => chatRoute2.model({ id: modelID });
  const media = deployment(input, auth(input));
  return {
    id,
    model: responses2,
    responses: responses2,
    chat: chat2,
    image: (modelID, providerOptions) => XAIImages.model({ ...media, id: modelID, providerOptions }),
    video: (modelID, providerOptions) => XAIVideo.model({ ...media, id: modelID, providerOptions }),
    configure
  };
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
const responses = provider.responses;
const chat = provider.chat;
const image = provider.image;
const video = provider.video;

export { chat, configure, id, image, imageModel, model, provider, responses, routes, video, videoModel };
