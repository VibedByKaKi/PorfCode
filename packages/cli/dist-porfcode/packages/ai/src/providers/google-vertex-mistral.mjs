import { framing, protocol, MistralBody } from '../protocols/mistral-chat.mjs';
import { none } from '../route/auth.mjs';
import { Route } from '../route/client.mjs';
import { path } from '../route/endpoint.mjs';
import { make } from '../route/protocol.mjs';
import { sseJson } from '../route/transport/http.mjs';
import '../route/transport/websocket.mjs';
import { ProviderID } from '../schema/ids.mjs';
import '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import '../schema/errors.mjs';
import { oauthSettings, oauthRoute, host } from './google-vertex-shared.mjs';
import { map } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { omit } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Struct.mjs';
import { Struct } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const id = ProviderID.make("google-vertex");
const route = Route.make({
  id: "google-vertex-mistral",
  provider: id,
  providerMetadataKey: "vertex",
  protocol: make({
    id: protocol.id,
    body: {
      schema: Struct(omit(MistralBody.fields, ["prompt_cache_key"])),
      from: (request) => protocol.body.from(request).pipe(map((body) => omit(body, ["prompt_cache_key"])))
    },
    stream: protocol.stream
  }),
  endpoint: path(({ request }) => `/${request.model.id}:streamRawPredict`),
  auth: none,
  transport: sseJson.with().with({ framing: framing })
});
const configuredRoute = (input) => oauthRoute(
  route,
  "Mistral",
  input,
  (project, location) => `https://${host(location)}/v1/projects/${project}/locations/${location}/publishers/mistralai/models`
);
const configure = (input = {}) => {
  const route2 = configuredRoute(input);
  return {
    id,
    model: (modelID) => route2.model({ id: modelID }),
    configure
  };
};
const model = (modelID, settings = {}) => configure(oauthSettings("Mistral", settings)).model(modelID);

export { configure, id, model };
