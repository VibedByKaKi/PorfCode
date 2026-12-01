import { Service as Service$1 } from '../../../core/src/location.mjs';
import { Service } from '../../../core/src/location-service-map.mjs';
import { ServiceUnavailableError } from '../../../protocol/src/errors.mjs';
import { Api } from '../api.mjs';
import { group } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiBuilder.mjs';
import { gen, fn, withSpan, catchCause, failCause, fail } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Info } from '../../../schema/src/location.mjs';
import { hasInterruptsOnly, fromReasons, isInterruptReason, pretty } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';

const LocationHandler = group(
  Api,
  "server.location",
  (handlers) => gen(function* () {
    const locations = yield* Service;
    return handlers.handle(
      "location.get",
      fn(function* () {
        const location$1 = yield* Service$1;
        return new Info({
          directory: location$1.directory,
          project: location$1.project
        });
      })
    ).handle(
      "location.reload",
      () => locations.reload.pipe(
        withSpan("LocationServiceMap.reload"),
        catchCause(
          (cause) => hasInterruptsOnly(cause) ? failCause(fromReasons(cause.reasons.filter(isInterruptReason))) : fail(new ServiceUnavailableError({ message: pretty(cause), service: "location" }))
        )
      )
    );
  })
);

export { LocationHandler };
