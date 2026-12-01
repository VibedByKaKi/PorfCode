import * as ZAI from "./zai.mjs";
import { protocol, capabilities, compatibility } from '../protocols/zai-chat.mjs';
import { ZAIImages } from '../protocols/zai-images.mjs';
import { framing } from '../protocols/openai-chat.mjs';
import { Route } from '../route/client.mjs';
import { path } from '../route/endpoint.mjs';
import { deployment } from '../route/media.mjs';
import { ProviderID } from '../schema/ids.mjs';
import '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import '../schema/errors.mjs';
import { bearerRouteDefaults, toConfig } from './settings.mjs';

const id = ProviderID.make("zai");
const chatRoute = Route.make({
  id: "zai-chat",
  provider: id,
  providerMetadataKey: "zai",
  protocol: protocol,
  endpoint: path("/chat/completions", { baseURL: "https://api.z.ai/api/paas/v4" }),
  framing: framing
});
const routes = [chatRoute];
const configure = (input = {}) => {
  const defaults = bearerRouteDefaults(input, "ZAI_API_KEY");
  const chat2 = (modelID) => chatRoute.with(defaults).model({
    id: modelID,
    compatibility: compatibility,
    capabilities: capabilities
  });
  const media = deployment(input, defaults.auth);
  const image2 = (modelID, providerOptions) => ZAIImages.model({ ...media, id: modelID, providerOptions });
  return {
    id,
    model: chat2,
    chat: chat2,
    image: image2,
    configure
  };
};
const provider = configure();
const image = provider.image;
const chat = provider.chat;
const model = (modelID, settings) => configure(toConfig(settings)).model(modelID);
const imageModel = (modelID, settings) => {
  const input = toConfig(settings);
  return configure(input).image(modelID, input.providerOptions);
};

export { zai as ZAI, chat, configure, id, image, imageModel, model, provider, routes };
