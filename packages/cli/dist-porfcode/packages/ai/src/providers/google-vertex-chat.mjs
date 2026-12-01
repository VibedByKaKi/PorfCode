import { framing, protocol } from '../protocols/openai-chat.mjs';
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
  id: "google-vertex-chat",
  provider: id,
  providerMetadataKey: "vertex",
  protocol: protocol,
  endpoint: path("/chat/completions"),
  framing: framing
});
const configuredRoute = (input) => oauthRoute(
  route,
  "Chat",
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
const model = (modelID, settings = {}) => configure(oauthSettings("Chat", settings)).model(modelID);

export { configure, id, model };
