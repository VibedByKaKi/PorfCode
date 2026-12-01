import { transport, protocol } from '../protocols/google-interactions.mjs';
import { header, none } from '../route/auth.mjs';
import { Route } from '../route/client.mjs';
import { path } from '../route/endpoint.mjs';
import { ProviderID } from '../schema/ids.mjs';
import '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import { ProviderConfigurationError } from '../schema/errors.mjs';
import { apiKey, location, project, oauth, host, requireProject } from './google-vertex-shared.mjs';

const id = ProviderID.make("google-vertex");
const route = Route.make({
  id: "google-vertex-interactions",
  provider: id,
  providerMetadataKey: "vertex",
  protocol: protocol,
  endpoint: path("/interactions", { query: { alt: "sse" } }),
  auth: none,
  headers: ({ request }) => {
    const serviceTier = request.providerOptions?.serviceTier;
    return typeof serviceTier === "string" ? { "x-vertex-ai-llm-shared-request-type": serviceTier } : {};
  },
  transport: transport
});
const configuredRoute = (input) => {
  const {
    accessToken: _accessToken,
    apiKey: _apiKey,
    auth: _auth,
    baseURL,
    location: inputLocation,
    project: inputProject,
    ...rest
  } = input;
  const apiKey$1 = apiKey(input);
  const location$1 = location(inputLocation);
  const project$1 = project(inputProject);
  return route.with({
    ...rest,
    endpoint: {
      baseURL: baseURL ?? `https://${host(location$1)}/v1beta1/${apiKey$1 === void 0 ? `projects/${requireProject(project$1)}/` : ""}locations/${location$1}`
    },
    auth: apiKey$1 === void 0 ? oauth(input, project$1) : header("x-goog-api-key", apiKey$1)
  });
};
const configure = (input = {}) => {
  const route2 = configuredRoute(input);
  return {
    id,
    model: (modelID) => route2.model({ id: modelID }),
    configure
  };
};
const model = (modelID, { accessToken, apiKey, baseURL, body, headers, location, project, ...providerOptions } = {}) => {
  if (apiKey !== void 0 && accessToken !== void 0)
    throw new ProviderConfigurationError({
      provider: id,
      message: "Google Vertex apiKey cannot be combined with accessToken or auth"
    });
  return configure({
    ...apiKey === void 0 ? { accessToken } : { apiKey },
    baseURL,
    http: { headers, body },
    location,
    project,
    providerOptions
  }).model(modelID);
};

export { configure, id, model };
