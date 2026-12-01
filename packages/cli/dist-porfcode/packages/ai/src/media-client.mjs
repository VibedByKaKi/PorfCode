import * as MediaClient from "./media-client.mjs";
import { resultEvents } from './generation.mjs';
import './schema/ids.mjs';
import './schema/options.mjs';
import './schema/messages.mjs';
import './schema/events.mjs';
import { AIError, UnsupportedOperationError } from './schema/errors.mjs';
import { unwrap, fromIterableEffect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { map, flatMap, fail } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const notQueued = (modality, route, operation) => new AIError({
  reason: new UnsupportedOperationError({
    operation: `${modality}.${operation}`,
    provider: route.provider,
    route: route.id,
    message: `${route.provider}/${route.id} is not a queued route; use generate or stream`
  })
});
const operations = (execute, input) => {
  const start = (request) => {
    const route = request.model.route;
    if (route.kind !== "queued") return fail(notQueued(input.modality, route, "start"));
    return route.start(request, execute);
  };
  return {
    start,
    resume: (model, token) => {
      if (model.route.kind !== "queued") return fail(notQueued(input.modality, model.route, "resume"));
      return model.route.resume(model, token, execute);
    },
    generate: (request, options) => {
      const route = request.model.route;
      if (route.kind !== "queued") return route.generate(request, execute);
      return start(request).pipe(flatMap((generation) => generation.await(options)));
    },
    stream: (request, options) => {
      const route = request.model.route;
      if (route.kind === "stream") return route.stream(request, execute);
      if (route.kind === "queued")
        return unwrap(
          start(request).pipe(map((generation) => resultEvents(generation, input.responseEvents, options)))
        );
      return fromIterableEffect(map(route.generate(request, execute), input.responseEvents));
    }
  };
};

export { notQueued, operations };
