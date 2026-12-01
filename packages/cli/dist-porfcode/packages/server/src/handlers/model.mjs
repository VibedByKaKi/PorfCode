import { Service } from '../../../core/src/model.mjs';
import { Api } from '../api.mjs';
import { response } from '../location.mjs';
import { group } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiBuilder.mjs';
import { gen, fn } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const ModelHandler = group(
  Api,
  "server.model",
  (handlers) => gen(function* () {
    return handlers.handle(
      "model.list",
      fn(function* (ctx) {
        const models = yield* Service;
        return yield* response(models.available(ctx.query.types));
      })
    ).handle(
      "model.default",
      fn(function* () {
        const models = yield* Service;
        return yield* response(models.default());
      })
    );
  })
);

export { ModelHandler };
