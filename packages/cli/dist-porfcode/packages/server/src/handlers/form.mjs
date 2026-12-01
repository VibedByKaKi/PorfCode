import { Service } from '../../../core/src/form.mjs';
import { Api } from '../api.mjs';
import { response } from '../location.mjs';
import { group } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiBuilder.mjs';
import { fn } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const FormHandler = group(
  Api,
  "server.form",
  (handlers) => handlers.handle(
    "form.list",
    fn(function* () {
      const form = yield* Service;
      return yield* response(form.list());
    })
  )
);

export { FormHandler };
