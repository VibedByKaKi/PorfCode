import { transport, protocol as protocol$1 } from '../protocols/gemini.mjs';
import { GoogleEmbedContent } from '../protocols/google-embed-content.mjs';
import { GoogleImages } from '../protocols/google-images.mjs';
import { MAX_INSTANCES, GoogleVertexPredictEmbeddings } from '../protocols/google-vertex-predict-embeddings.mjs';
import '../protocols/shared.mjs';
import { none, header } from '../route/auth.mjs';
import { Route } from '../route/client.mjs';
import { make } from '../route/embedding.mjs';
import { path } from '../route/endpoint.mjs';
import { deployment } from '../route/media.mjs';
import { ProviderID } from '../schema/ids.mjs';
import { mergeTransport } from '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import { ProviderConfigurationError } from '../schema/errors.mjs';
import { apiKey, location, project, host, requireProject, oauth } from './google-vertex-shared.mjs';
import { fn } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { isRecord } from '../utils/record.mjs';

const id = ProviderID.make("google-vertex");
const fromRequest = fn("GoogleVertex.fromRequest")(function* (request) {
  const { serviceTier: _, ...body } = yield* protocol$1.body.from(request);
  const value = request.providerOptions?.labels;
  const labels = isRecord(value) ? Object.fromEntries(
    Object.entries(value).filter((entry) => typeof entry[1] === "string")
  ) : void 0;
  return { ...body, labels };
});
const protocol = {
  ...protocol$1,
  body: {
    ...protocol$1.body,
    from: fromRequest
  }
};
const route = Route.make({
  id: "google-vertex-gemini",
  provider: id,
  providerMetadataKey: "vertex",
  protocol,
  endpoint: path(({ request }) => {
    const model2 = request.model.id;
    return `/${model2.startsWith("endpoints/") ? model2 : `models/${model2}`}:streamGenerateContent?alt=sse`;
  }),
  auth: none,
  headers: ({ request }) => {
    const serviceTier = request.providerOptions?.serviceTier;
    return typeof serviceTier === "string" ? { "x-vertex-ai-llm-shared-request-type": serviceTier } : {};
  },
  transport: transport
});
const routes = [route];
const embedContentRoute = make({
  id: "google-vertex-embed-content",
  provider: id,
  providerMetadataKey: "vertex",
  protocol: GoogleEmbedContent.vertexProtocol,
  endpoint: path(({ request }) => `/models/${request.model.id}:embedContent`),
  // Vertex embedContent embeds one content per request.
  maxValues: 1
});
const predictRoute = make({
  id: "google-vertex-predict-embeddings",
  provider: id,
  providerMetadataKey: "vertex",
  protocol: GoogleVertexPredictEmbeddings.protocol,
  // Tuned embedding models are deployed to `endpoints/{id}`, which serve `:predict` outside `publishers/google`.
  endpoint: path(({ request }) => {
    const model2 = request.model.id;
    return `/${model2.startsWith("endpoints/") ? model2 : `models/${model2}`}:predict`;
  }),
  maxValues: MAX_INSTANCES
});
const embeddingTarget = (modelID) => {
  if (modelID.startsWith("gemini-embedding-2")) return { route: embedContentRoute, embedContent: true };
  if (modelID.startsWith("gemini-embedding-001"))
    return { route: predictRoute.with({ maxValues: 1 }), embedContent: false };
  return { route: predictRoute, embedContent: false };
};
const configuredRoute = (input, modelID) => {
  const {
    accessToken: _accessToken,
    apiKey: _apiKey,
    auth: _auth,
    baseURL: _baseURL,
    location: _location,
    project: _project,
    ...rest
  } = input;
  return route.with({ ...rest, ...connection(input, modelID) });
};
const connection = (input, modelID) => {
  const apiKey$1 = apiKey(input);
  const endpointModel = modelID.startsWith("endpoints/");
  if (apiKey$1 !== void 0 && endpointModel)
    throw new ProviderConfigurationError({
      provider: id,
      message: "Google Vertex tuned models do not support Express Mode API keys"
    });
  const location$1 = location(input.location);
  const project$1 = project(input.project);
  const baseURL = input.baseURL ?? (apiKey$1 ? "https://aiplatform.googleapis.com/v1/publishers/google" : `https://${host(location$1)}/v1beta1/projects/${requireProject(project$1)}/locations/${location$1}${endpointModel ? "" : "/publishers/google"}`);
  return {
    endpoint: { baseURL },
    auth: apiKey$1 === void 0 ? oauth(input, project$1) : header("x-goog-api-key", apiKey$1)
  };
};
const configure = (input = {}) => {
  return {
    id,
    model: (modelID) => configuredRoute(input, modelID).model({ id: modelID }),
    image: (modelID, providerOptions) => {
      const target = connection(input, modelID);
      return GoogleImages.model({
        ...deployment({ ...input, baseURL: target.endpoint.baseURL }, target.auth),
        id: modelID,
        providerOptions
      });
    },
    /** `gemini-embedding-2*` through `embedContent`, other models through `:predict`; see `embeddingTarget`. */
    embedding: (modelID, providerOptions) => {
      const target = connection(input, modelID);
      const selected = embeddingTarget(modelID);
      if (selected.embedContent && apiKey(input) !== void 0 && input.baseURL === void 0)
        throw new ProviderConfigurationError({
          provider: id,
          message: "Google Vertex embedContent does not support Express Mode API keys; use project credentials"
        });
      return selected.route.with({
        endpoint: target.endpoint,
        auth: target.auth,
        ...mergeTransport(input)
      }).model({ id: modelID, providerOptions });
    },
    configure
  };
};
const provider = {
  id,
  configure
};
const model = (modelID, settings) => configure(config(settings)).model(modelID);
const imageModel = (modelID, settings) => {
  const input = config(settings);
  return configure(input).image(modelID, input.providerOptions);
};
const embeddingModel = (modelID, settings) => {
  const input = config(settings);
  return configure(input).embedding(modelID, input.providerOptions);
};
function config({ accessToken, apiKey, baseURL, body, headers, location, project, ...providerOptions } = {}) {
  if (apiKey !== void 0 && accessToken !== void 0)
    throw new ProviderConfigurationError({
      provider: id,
      message: "Google Vertex apiKey cannot be combined with accessToken or auth"
    });
  return {
    ...apiKey === void 0 ? { accessToken } : { apiKey },
    baseURL,
    http: { headers, body },
    location,
    project,
    providerOptions
  };
}

export { configure, embeddingModel, id, imageModel, model, provider, routes };
