import * as Fireworks from "./fireworks.mjs";
import { framing, protocol } from '../protocols/openai-chat.mjs';
import { OpenAIEmbeddings } from '../protocols/openai-embeddings.mjs';
import { Route } from '../route/client.mjs';
import { path } from '../route/endpoint.mjs';
import { ProviderID } from '../schema/ids.mjs';
import { mergeTransport } from '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import '../schema/errors.mjs';
import { bearerRouteDefaults, toConfig } from './settings.mjs';

const id = ProviderID.make("fireworks");
const baseURL = "https://api.fireworks.ai/inference/v1";
const route = Route.make({
  id: "fireworks-chat",
  provider: id,
  providerMetadataKey: "fireworks",
  protocol: protocol,
  endpoint: path("/chat/completions", { baseURL }),
  framing: framing
});
const routes = [route];
const configure = (input = {}) => {
  const options = bearerRouteDefaults(input, "FIREWORKS_API_KEY", baseURL);
  const configured = route.with(options);
  const embeddingRoute = OpenAIEmbeddings.route.with({
    provider: id,
    endpoint: options.endpoint,
    auth: options.auth,
    ...mergeTransport(input)
  });
  return {
    id,
    model: (modelID) => configured.model({ id: modelID, capabilities: { cache: { affinity: true } } }),
    embedding: (modelID, providerOptions) => embeddingRoute.model({ id: modelID, providerOptions }),
    configure
  };
};
const provider = configure();
const model = (modelID, settings) => configure(toConfig(settings)).model(modelID);
const embeddingModel = (modelID, settings) => {
  const input = toConfig(settings);
  return configure(input).embedding(modelID, input.providerOptions);
};

export { fireworks as Fireworks, configure, embeddingModel, id, model, provider, route, routes };
