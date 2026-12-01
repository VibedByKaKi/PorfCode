import { framing, protocol } from '../protocols/openai-chat.mjs';
import { Route } from '../route/client.mjs';
import { path } from '../route/endpoint.mjs';
import { ProviderID } from '../schema/ids.mjs';
import '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import '../schema/errors.mjs';
import { bearerRouteDefaults, toConfig } from './settings.mjs';

const id = ProviderID.make("togetherai");
const baseURL = "https://api.together.xyz/v1";
const route = Route.make({
  id: "togetherai-chat",
  provider: id,
  providerMetadataKey: "togetherai",
  protocol: protocol,
  endpoint: path("/chat/completions", { baseURL }),
  framing: framing
});
const routes = [route];
const configure = (input = {}) => {
  const configured = route.with(bearerRouteDefaults(input, ["TOGETHER_API_KEY", "TOGETHER_AI_API_KEY"], baseURL));
  return {
    id,
    model: (modelID) => configured.model({
      id: modelID,
      compatibility: { maxTokensField: "max_tokens" },
      capabilities: { tools: { strict: false } }
    }),
    configure
  };
};
const provider = configure();
const model = (modelID, settings) => configure(toConfig(settings)).model(modelID);

export { configure, id, model, provider, route, routes };
