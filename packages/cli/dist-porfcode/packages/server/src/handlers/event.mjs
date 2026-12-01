import { ID } from '../../../schema/src/event.mjs';
import { Api } from '../api.mjs';
import { Service, frame } from '../event-feed.mjs';
import { group } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiBuilder.mjs';
import { gen, map } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { unwrap, make, concat, tick, map as map$1, merge, encodeText } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { stream } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpServerResponse.mjs';

const EventHandler = group(
  Api,
  "server.event",
  (handlers) => gen(function* () {
    const feed = yield* Service;
    return handlers.handleRaw(
      "event.subscribe",
      (ctx) => gen(function* () {
        const output = unwrap(
          feed.subscribe(ctx.query.types).pipe(
            map(
              (subscription) => make(
                frame({
                  id: ID.create(),
                  type: "server.connected",
                  data: { stream: subscription.id }
                })
              ).pipe(concat(subscription.events))
            )
          )
        );
        const heartbeat = tick("15 seconds").pipe(map$1(() => ": heartbeat\n\n"));
        return stream(
          output.pipe(merge(heartbeat, { haltStrategy: "left" }), encodeText),
          {
            contentType: "text/event-stream",
            headers: {
              "Cache-Control": "no-cache, no-transform",
              "X-Accel-Buffering": "no",
              "X-Content-Type-Options": "nosniff"
            }
          }
        );
      })
    );
  })
);

export { EventHandler };
