import { framing, protocol } from '../protocols/openai-chat.mjs';
import { Route } from '../route/client.mjs';
import { path } from '../route/endpoint.mjs';
import { ProviderID } from '../schema/ids.mjs';
import '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import '../schema/errors.mjs';
import { bearerRouteDefaults, toConfig } from './settings.mjs';

const id = ProviderID.make("cerebras");
const baseURL = "https://api.cerebras.ai/v1";
const route = Route.make({
  id: "cerebras-chat",
  provider: id,
  providerMetadataKey: "cerebras",
  protocol: protocol,
  endpoint: path("/chat/completions", { baseURL }),
  framing: framing
});
const routes = [route];
const configure = (input = {}) => {
  const configured = route.with(bearerRouteDefaults(input, "CEREBRAS_API_KEY", baseURL));
  return {
    id,
    model: (modelID) => configured.model({
      id: modelID,
      compatibility: {
        maxTokensField: "max_tokens",
        reasoningField: "reasoning"
      },
      capabilities: { cache: { affinity: true } }
    }),
    configure
  };
};
const provider = configure();
const model = (modelID, settings) => configure(toConfig(settings)).model(modelID);

export { configure, id, model, provider, route, routes };
