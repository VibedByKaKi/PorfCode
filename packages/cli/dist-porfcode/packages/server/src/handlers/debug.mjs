import { Service as Service$1 } from '../../../core/src/location-service-map.mjs';
import { InvalidRequestError, UnknownError } from '../../../protocol/src/errors.mjs';
import { Service } from '../../../util/src/global.mjs';
import { write } from '../../../util/src/heap-snapshot.mjs';
import path__default from 'node:path';
import { Api } from '../api.mjs';
import { requestRef } from '../location.mjs';
import { group } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiBuilder.mjs';
import { gen, fn, catch as catch_, logError, annotateLogs, andThen, fail, serviceOption } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { getOrThrow } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const DebugHandler = group(
  Api,
  "server.debug",
  (handlers) => gen(function* () {
    const global$1 = yield* Service;
    return handlers.handle(
      "debug.heapDump",
      fn("server.debug.heapDump")(function* (ctx) {
        const directory = ctx.query.directory;
        if (directory !== void 0 && !path__default.isAbsolute(directory))
          return yield* new InvalidRequestError({ message: "directory must be an absolute path", field: "directory" });
        return yield* write(directory ?? global$1.log).pipe(
          catch_((cause) => {
            const ref = `err_${crypto.randomUUID().slice(0, 8)}`;
            return logError("failed to write heap snapshot", { cause }).pipe(
              annotateLogs({ ref }),
              andThen(
                // The reason (a missing permission, a file where the directory should be) is usually the caller's to fix.
                fail(
                  new UnknownError({
                    message: `Failed to write heap snapshot: ${cause.cause instanceof Error ? cause.cause.message : cause.message}`,
                    ref
                  })
                )
              )
            );
          })
        );
      })
    ).handle(
      "debug.location",
      fn(function* () {
        const locations = getOrThrow(yield* serviceOption(Service$1));
        return yield* locations.keys;
      })
    ).handle(
      "debug.location.evict",
      fn(function* (ctx) {
        const locations = getOrThrow(yield* serviceOption(Service$1));
        yield* locations.invalidate(requestRef(ctx.request));
      })
    );
  })
);

export { DebugHandler };
