import * as EmbeddingClient from "./embedding-client.mjs";
import './schema/ids.mjs';
import './schema/options.mjs';
import './schema/messages.mjs';
import './schema/events.mjs';
import { AIError, InvalidProviderOutputError } from './schema/errors.mjs';
import { fnUntraced } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const make = (execute) => ({
  generate: fnUntraced(function* (request) {
    const route = request.model.route;
    const response = yield* route.generate(request, execute);
    if (response.embeddings.length === request.values.length) return response;
    return yield* new AIError({
      reason: new InvalidProviderOutputError({
        route: route.id,
        message: `Expected ${request.values.length} embeddings, got ${response.embeddings.length}`
      })
    });
  })
});

export { make };
