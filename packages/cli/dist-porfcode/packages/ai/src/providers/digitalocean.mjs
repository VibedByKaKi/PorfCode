import * as DigitalOcean from "./digitalocean.mjs";
import { protocol as protocol$1, framing, fromRequest } from '../protocols/openai-chat.mjs';
import { OpenAIEmbeddings } from '../protocols/openai-embeddings.mjs';
import { OpenAIImages } from '../protocols/openai-images.mjs';
import { httpTransport, protocol as protocol$2 } from '../protocols/open-responses.mjs';
import { SystemOne } from '../protocols/system-one.mjs';
import { cacheControl } from '../protocols/utils/cache.mjs';
import { Route } from '../route/client.mjs';
import { path } from '../route/endpoint.mjs';
import { deployment } from '../route/media.mjs';
import { make } from '../route/protocol.mjs';
import { ProviderID } from '../schema/ids.mjs';
import { mergeTransport } from '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import '../schema/errors.mjs';
import { bearerRouteDefaults } from './settings.mjs';

const id = ProviderID.make("digitalocean");
const baseURL = "https://inference.do-ai.run/v1";
const protocol = make({
  id: "digitalocean-chat",
  body: {
    schema: protocol$1.body.schema,
    from: (request) => fromRequest(request, { cacheControl: cacheControl() })
  },
  stream: protocol$1.stream
});
const route = Route.make({
  id: "digitalocean",
  provider: id,
  providerMetadataKey: "digitalocean",
  protocol,
  endpoint: path("/chat/completions", { baseURL }),
  framing: framing
});
const responsesRoute = Route.make({
  id: "digitalocean-responses",
  provider: id,
  providerMetadataKey: "digitalocean",
  protocol: protocol$2,
  endpoint: path("/responses", { baseURL }),
  transport: httpTransport,
  options: { providerOptions: { store: false, include: ["reasoning.encrypted_content"] } }
});
const routes = [route, responsesRoute];
const configure = (input = {}) => {
  const options = bearerRouteDefaults(
    input,
    ["DIGITALOCEAN_ACCESS_TOKEN", "DIGITALOCEAN_API_KEY", "DO_INFERENCE_API_KEY"],
    baseURL
  );
  const configured = route.with(options);
  const configuredResponses = responsesRoute.with(options);
  const decisionRoute = SystemOne.route.with({
    provider: id,
    providerMetadataKey: "digitalocean",
    endpoint: options.endpoint,
    auth: options.auth,
    // DigitalOcean serves TypeSafe's Jev, which needs this header for images.
    ...mergeTransport({ http: { headers: { "TypeSafe-Danger-Zone-Images": "true" } } }, input)
  });
  const decision2 = (modelID, providerOptions) => decisionRoute.model({ id: modelID, providerOptions });
  const media = deployment({ ...input, baseURL: options.endpoint.baseURL }, options.auth);
  const image2 = (modelID, providerOptions) => OpenAIImages.model({ ...media, id: modelID, provider: id, providerOptions });
  const embeddingRoute = OpenAIEmbeddings.route.with({
    provider: id,
    endpoint: options.endpoint,
    auth: options.auth,
    ...mergeTransport(input)
  });
  const embedding2 = (modelID, providerOptions) => embeddingRoute.model({ id: modelID, providerOptions });
  const chat2 = (modelID) => configured.model({
    id: modelID,
    capabilities: { cache: { affinity: true } }
  });
  return {
    id,
    model: chat2,
    chat: chat2,
    responses: (modelID) => configuredResponses.model({ id: modelID }),
    image: image2,
    decision: decision2,
    embedding: embedding2,
    configure
  };
};
const provider = configure();
const decision = provider.decision;
const embedding = provider.embedding;
const image = provider.image;
const chat = provider.chat;
const responses = provider.responses;
const model = (modelID, settings) => configure(config(settings)).model(modelID);
const responsesModel = (modelID, settings) => configure(config(settings)).responses(modelID);
const imageModel = (modelID, settings) => {
  const input = config(settings);
  return configure(input).image(modelID, input.providerOptions);
};
const decisionModel = (modelID, settings) => {
  const input = config(settings);
  return configure(input).decision(modelID, input.providerOptions);
};
const embeddingModel = (modelID, settings) => {
  const input = config(settings);
  return configure(input).embedding(modelID, input.providerOptions);
};
function config({ apiKey, baseURL: baseURL2, body, headers, ...providerOptions } = {}) {
  return {
    apiKey,
    baseURL: baseURL2,
    http: { headers, body },
    providerOptions
  };
}

export { digitalocean as DigitalOcean, chat, configure, decision, decisionModel, embedding, embeddingModel, id, image, imageModel, model, protocol, provider, responses, responsesModel, route, routes };
