import { httpTransport, protocol, PATH } from '../protocols/open-responses.mjs';
import { Route } from '../route/client.mjs';
import { path } from '../route/endpoint.mjs';
import { ProviderID } from '../schema/ids.mjs';
import '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import '../schema/errors.mjs';
import { oauthSettings, oauthRoute } from './google-vertex-shared.mjs';

const id = ProviderID.make("google-vertex");
const route = Route.make({
  id: "google-vertex-responses",
  provider: id,
  providerMetadataKey: "vertex",
  protocol: protocol,
  endpoint: path(PATH),
  transport: httpTransport,
  options: { providerOptions: { store: false, include: ["reasoning.encrypted_content"] } }
});
const configuredRoute = (input) => oauthRoute(
  route,
  "Responses",
  input,
  (project, location) => `https://aiplatform.googleapis.com/v1/projects/${project}/locations/${location}/endpoints/openapi`
);
const configure = (input = {}) => {
  const route2 = configuredRoute(input);
  return {
    id,
    model: (modelID) => route2.model({ id: modelID }),
    configure
  };
};
const model = (modelID, settings = {}) => configure(oauthSettings("Responses", settings)).model(modelID);

export { configure, id, model };
