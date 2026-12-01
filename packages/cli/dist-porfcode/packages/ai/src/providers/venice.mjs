import * as Venice from "./venice.mjs";
import { protocol, capabilities, compatibility } from '../protocols/venice-chat.mjs';
import { framing } from '../protocols/openai-chat.mjs';
import { httpTransport, protocol as protocol$1 } from '../protocols/open-responses.mjs';
import { bearer } from '../route/auth-options.mjs';
import { Route } from '../route/client.mjs';
import { path } from '../route/endpoint.mjs';
import { ProviderID } from '../schema/ids.mjs';
import '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import '../schema/errors.mjs';

const id = ProviderID.make("venice");
const baseURL = "https://api.venice.ai/api/v1";
const route = Route.make({
  id: "venice-chat",
  provider: id,
  providerMetadataKey: "venice",
  protocol: protocol,
  endpoint: path("/chat/completions", { baseURL }),
  framing: framing
});
const responsesRoute = Route.make({
  id: "venice-responses",
  provider: id,
  providerMetadataKey: "venice",
  protocol: protocol$1,
  endpoint: path("/responses", { baseURL }),
  transport: httpTransport,
  options: { providerOptions: { store: false, include: ["reasoning.encrypted_content"] } }
});
const routes = [route, responsesRoute];
const configure = (input = {}) => {
  const { apiKey: _apiKey, auth: _auth, baseURL: endpoint, queryParams, ...rest } = input;
  const options = {
    ...rest,
    endpoint: { baseURL: endpoint ?? baseURL, query: queryParams },
    auth: bearer(input, "VENICE_API_KEY")
  };
  const chat2 = (modelID) => route.with(options).model({
    id: modelID,
    compatibility: compatibility,
    capabilities: capabilities
  });
  const responses2 = (modelID) => responsesRoute.with(options).model({ id: modelID });
  return { id, model: chat2, chat: chat2, responses: responses2, configure };
};
const provider = configure();
const chat = provider.chat;
const responses = provider.responses;
const model = (modelID, settings) => configure(config(settings)).model(modelID);
const responsesModel = (modelID, settings) => configure(config(settings)).responses(modelID);
function config({
  apiKey,
  baseURL: baseURL2,
  queryParams,
  body,
  headers,
  ...providerOptions
} = {}) {
  return {
    apiKey,
    baseURL: baseURL2,
    queryParams,
    http: { headers, body },
    providerOptions
  };
}

export { venice as Venice, chat, configure, id, model, provider, responses, responsesModel, routes };
