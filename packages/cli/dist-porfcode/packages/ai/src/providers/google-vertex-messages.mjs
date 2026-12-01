import { transport, protocol, AnthropicMessagesBody } from '../protocols/anthropic-messages.mjs';
import { none } from '../route/auth.mjs';
import { Route } from '../route/client.mjs';
import { path } from '../route/endpoint.mjs';
import { make } from '../route/protocol.mjs';
import { ProviderID } from '../schema/ids.mjs';
import '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import '../schema/errors.mjs';
import { oauthSettings, oauthRoute, host } from './google-vertex-shared.mjs';
import { Struct, Literal } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { omit } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Struct.mjs';
import { map } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const VERSION = "vertex-2023-10-16";
const HEADER_VERSION = "2023-06-01";
const id = ProviderID.make("google-vertex");
const route = Route.make({
  id: "google-vertex-messages",
  provider: id,
  providerMetadataKey: "vertex",
  protocol: make({
    id: protocol.id,
    body: {
      schema: Struct({
        ...omit(AnthropicMessagesBody.fields, ["model"]),
        anthropic_version: Literal(VERSION)
      }),
      from: (request) => protocol.body.from(request).pipe(
        map((body) => ({
          ...omit(body, ["model"]),
          anthropic_version: VERSION
        }))
      )
    },
    stream: protocol.stream,
    supportsEffortUpdates: protocol.supportsEffortUpdates,
    toolUpdates: protocol.toolUpdates
  }),
  endpoint: path(({ request }) => `/${request.model.id}:streamRawPredict`),
  auth: none,
  transport: transport(),
  headers: () => ({ "anthropic-version": HEADER_VERSION })
});
const routes = [route];
const configuredRoute = (input) => oauthRoute(
  route,
  "Messages",
  input,
  (project, location) => `https://${host(location)}/v1/projects/${project}/locations/${location}/publishers/anthropic/models`
);
const configure = (input = {}) => {
  const route2 = configuredRoute(input);
  return {
    id,
    model: (modelID) => route2.model({ id: modelID }),
    configure
  };
};
const provider = {
  id,
  configure
};
const model = (modelID, settings = {}) => configure(oauthSettings("Messages", settings)).model(
  modelID
);

export { configure, id, model, provider, routes };
