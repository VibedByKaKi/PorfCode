import * as EmbeddingRoute from "./embedding.mjs";
import { EmbeddingModel, EmbeddingResponse, EmbeddingUsage } from '../embedding.mjs';
import { ProviderID } from '../schema/ids.mjs';
import { mergeTransport } from '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import '../schema/errors.mjs';
import { none } from './auth.mjs';
import { merge } from './endpoint.mjs';
import { inline as inline$1, json, identity } from './media-protocol.mjs';
import { inline } from './media.mjs';
import { forEach, map } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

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
    ...mergeTransport(input),
    maxValues: input.maxValues
  };
  return {
    ...route,
    with: (patch) => make({
      ...route,
      ...patch,
      // A new provider gets its own metadata key unless the patch names one.
      providerMetadataKey: patch.providerMetadataKey ?? (patch.provider === void 0 ? route.providerMetadataKey : void 0),
      endpoint: patch.endpoint === void 0 ? route.endpoint : merge(route.endpoint, patch.endpoint),
      ...mergeTransport(route, patch),
      maxValues: patch.maxValues ?? route.maxValues
    }),
    model: (model) => EmbeddingModel.make({
      id: model.id,
      provider,
      transport: mergeTransport(route),
      providerOptions: model.providerOptions,
      route: { id: route.id, generate: split(route.maxValues, transport(route).generate) }
    })
  };
};
const CONCURRENCY = 4;
const split = (maxValues, generate) => (request, execute) => {
  if (maxValues === void 0 || request.values.length <= maxValues) return generate(request, execute);
  const chunks = Array.from(
    { length: Math.ceil(request.values.length / maxValues) },
    (_, index) => request.values.slice(index * maxValues, (index + 1) * maxValues)
  );
  return forEach(chunks, (values) => generate({ ...request, values }, execute), {
    concurrency: CONCURRENCY
  }).pipe(
    map((responses) => {
      const tokens = responses.map((response) => response.usage?.inputTokens);
      const keys = [...new Set(responses.flatMap((response) => Object.keys(response.providerMetadata ?? {})))];
      return new EmbeddingResponse({
        embeddings: responses.flatMap((response) => response.embeddings),
        usage: tokens.every((count) => count !== void 0) ? new EmbeddingUsage({ inputTokens: tokens.reduce((sum, count) => sum + count, 0) }) : void 0,
        providerMetadata: keys.length === 0 ? void 0 : Object.fromEntries(
          keys.map((key) => [
            key,
            { responses: responses.map((response) => response.providerMetadata?.[key] ?? {}) }
          ])
        )
      });
    })
  );
};
const transport = (route) => inline({
  protocol: inline$1(
    identity({ id: route.id, name: route.protocol.name, provider: route.provider }),
    {
      body: {
        from: (request) => route.protocol.body.from(request).pipe(map((body) => json(body)))
      },
      response: {
        decode: (response, context) => route.protocol.response.decode(response, {
          request: context.request,
          providerMetadataKey: route.providerMetadataKey
        })
      }
    }
  ),
  endpoint: route.endpoint,
  auth: route.auth
});

export { make, protocol };
