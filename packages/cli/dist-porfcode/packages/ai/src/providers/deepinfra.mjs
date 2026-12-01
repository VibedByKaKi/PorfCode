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

const id = ProviderID.make("deepinfra");
const baseURL = "https://api.deepinfra.com/v1/openai";
const route = Route.make({
  id: "deepinfra-chat",
  provider: id,
  providerMetadataKey: "deepinfra",
  protocol: protocol,
  endpoint: path("/chat/completions", { baseURL }),
  framing: framing
});
const routes = [route];
const configure = (input = {}) => {
  const root = input.baseURL?.replace(/\/+$/, "");
  const options = {
    ...bearerRouteDefaults(input, "DEEPINFRA_API_KEY"),
    endpoint: {
      baseURL: root === void 0 ? baseURL : root.endsWith("/openai") ? root : `${root}/openai`
    }
  };
  const configured = route.with(options);
  const embeddingRoute = OpenAIEmbeddings.route.with({
    provider: id,
    endpoint: options.endpoint,
    auth: options.auth,
    ...mergeTransport(input)
  });
  return {
    id,
    model: (modelID) => configured.model({
      id: modelID,
      compatibility: {
        maxTokensField: "max_tokens",
        reasoningField: "reasoning_content"
      },
      capabilities: { cache: { affinity: true } }
    }),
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

export { configure, embeddingModel, id, model, provider, route, routes };
