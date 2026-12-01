import * as DeepSeek from "./deepseek.mjs";
import { framing, protocol } from '../protocols/openai-chat.mjs';
import { Route } from '../route/client.mjs';
import { path } from '../route/endpoint.mjs';
import { ProviderID } from '../schema/ids.mjs';
import '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import '../schema/errors.mjs';
import { bearerRouteDefaults, toConfig } from './settings.mjs';

const id = ProviderID.make("deepseek");
const baseURL = "https://api.deepseek.com/v1";
const route = Route.make({
  id: "deepseek-chat",
  provider: id,
  providerMetadataKey: "deepseek",
  protocol: protocol,
  endpoint: path("/chat/completions", { baseURL }),
  framing: framing
});
const routes = [route];
const configure = (input = {}) => {
  const configured = route.with(bearerRouteDefaults(input, "DEEPSEEK_API_KEY", baseURL));
  return {
    id,
    model: (modelID) => configured.model({
      id: modelID,
      compatibility: { maxTokensField: "max_tokens" }
    }),
    configure
  };
};
const provider = configure();
const model = (modelID, settings) => configure(toConfig(settings)).model(modelID);

export { deepseek as DeepSeek, configure, id, model, provider, route, routes };
