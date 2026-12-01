import { path } from './route/endpoint.mjs';
import { stream, inline, queued } from './route/media.mjs';
import { ModelID, ProviderID } from './schema/ids.mjs';
import './schema/options.mjs';
import './schema/messages.mjs';
import './schema/events.mjs';
import { AIError, InvalidRequestError } from './schema/errors.mjs';
import { try as try_ } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

class MediaModel {
  id;
  provider;
  route;
  /** Deployment `http` settings, below each request's own. */
  transport;
  /** Defaults under each request's `providerOptions`, such as options a provider package reads from its settings. */
  providerOptions;
  constructor(input) {
    this.id = ModelID.make(input.id);
    this.provider = ProviderID.make(input.provider);
    this.route = input.route;
    this.transport = input.transport;
    this.providerOptions = input.providerOptions;
  }
}
const composeRoute = (route, input, collect) => {
  if (isStreamInput(route)) return stream({ ...composition(route, input), collect });
  if (isQueuedInput(route)) return composeQueuedRoute(route, input);
  return inline(composition(route, input));
};
const composeQueuedRoute = (route, input) => queued(composition(route, input));
const composition = (route, input) => ({
  protocol: route.protocol,
  endpoint: path(route.path, { baseURL: input.baseURL ?? route.baseURL }),
  auth: input.auth,
  headers: route.headers
});
const isStreamInput = (route) => route.protocol.kind === "stream";
const isQueuedInput = (route) => route.protocol.kind === "queued";
const tryRequest = (make) => try_({
  try: make,
  catch: (error) => error instanceof AIError ? error : new AIError({
    reason: new InvalidRequestError({
      message: error instanceof Error ? error.message : String(error),
      cause: error
    })
  })
});

export { MediaModel, composeQueuedRoute, composeRoute, tryRequest };
