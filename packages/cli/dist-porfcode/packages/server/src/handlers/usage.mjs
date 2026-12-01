import { Service } from '../../../core/src/usage-limits.mjs';
import { ServiceUnavailableError } from '../../../protocol/src/errors.mjs';
import { Api } from '../api.mjs';
import { response } from '../location.mjs';
import { group } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiBuilder.mjs';
import { gen, fn, map, mapError } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const UsageHandler = group(
  Api,
  "server.usage",
  (handlers) => gen(function* () {
    return handlers.handle(
      "usage.limits",
      fn("server.usage.limits")(function* () {
        const limits = yield* Service;
        return yield* response(
          limits.get().pipe(
            map((info) => info ?? null),
            mapError((error) => new ServiceUnavailableError({ message: error.message, service: "opencode" }))
          )
        );
      })
    );
  })
);

export { UsageHandler };
