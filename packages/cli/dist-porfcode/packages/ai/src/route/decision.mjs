import * as DecisionRoute from "./decision.mjs";
import { DecisionModel, DecisionModelCompatibility } from '../decision.mjs';
import { ProviderID } from '../schema/ids.mjs';
import { mergeTransport } from '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import '../schema/errors.mjs';
import { none } from './auth.mjs';
import { merge } from './endpoint.mjs';
import { withTimeout } from './executor.mjs';
import { identity, inline as inline$1, json } from './media-protocol.mjs';
import { inline } from './media.mjs';
import { fnUntraced, forEach, map, provideService, succeed } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Service } from './executor-service.mjs';

const protocol = (input) => input;
const make = (input) => {
  const provider = ProviderID.make(input.provider);
  const route = {
    id: input.id,
    provider,
    providerMetadataKey: input.providerMetadataKey ?? provider,
    protocol: input.protocol,
    endpoint: input.endpoint,
    auth: input.auth ?? none,
    ...mergeTransport(input)
  };
  return {
    ...route,
    with: (patch) => make({
      ...route,
      ...patch,
      // A new provider gets its own metadata key unless the patch names one.
      providerMetadataKey: patch.providerMetadataKey ?? (patch.provider === void 0 ? route.providerMetadataKey : void 0),
      endpoint: patch.endpoint === void 0 ? route.endpoint : merge(route.endpoint, patch.endpoint),
      ...mergeTransport(route, patch)
    }),
    model: (model) => {
      const send = transport(route);
      return DecisionModel.make({
        id: model.id,
        provider,
        transport: mergeTransport(route),
        providerOptions: model.providerOptions,
        compatibility: model.compatibility === void 0 ? void 0 : DecisionModelCompatibility.make(model.compatibility),
        route: { id: route.id, generate: send }
      });
    }
  };
};
const transport = (route) => {
  const identity$1 = identity({ id: route.id, name: route.protocol.name, provider: route.provider });
  const composed = inline({
    protocol: inline$1(identity$1, {
      body: {
        from: (request) => route.protocol.body.from(request).pipe(map((body) => json(body)))
      },
      response: {
        decode: (response, context) => route.protocol.response.decode(response, {
          request: context.request,
          providerMetadataKey: route.providerMetadataKey
        })
      }
    }),
    endpoint: route.endpoint,
    auth: route.auth
  });
  return fnUntraced(function* (request, execute) {
    if (!route.protocol.inlineMedia) return yield* composed.generate(request, execute);
    const timed = withTimeout(execute, mergeTransport(request.model.transport, request).http?.timeout);
    const input = yield* forEach(request.input, (part) => materialize(part, timed));
    return yield* composed.generate({ ...request, input }, execute);
  });
};
const materialize = (part, execute) => part.type === "media" && part.media.source.type === "url" ? part.media.materialize().pipe(
  provideService(Service, { execute }),
  map((media) => ({ ...part, media }))
) : succeed(part);

export { make, protocol };
