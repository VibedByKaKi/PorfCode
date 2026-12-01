import { Service } from '../../../core/src/provider.mjs';
import { ProviderNotFoundError } from '../../../protocol/src/errors.mjs';
import { Api } from '../api.mjs';
import { response } from '../location.mjs';
import { group } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiBuilder.mjs';
import { gen, fn, succeed } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const ProviderHandler = group(
  Api,
  "server.provider",
  (handlers) => gen(function* () {
    return handlers.handle(
      "provider.list",
      fn(function* () {
        const providers = yield* Service;
        return yield* response(providers.available());
      })
    ).handle(
      "provider.get",
      fn(function* (ctx) {
        const providers = yield* Service;
        const provider = yield* providers.get(ctx.params.providerID);
        if (!provider)
          return yield* new ProviderNotFoundError({
            providerID: ctx.params.providerID,
            message: `Provider not found: ${ctx.params.providerID}`
          });
        return yield* response(succeed(provider));
      })
    );
  })
);

export { ProviderHandler };
