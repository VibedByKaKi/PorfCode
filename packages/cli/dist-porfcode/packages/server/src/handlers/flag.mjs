import { Service } from '../../../core/src/flag.mjs';
import { ui } from '../../../schema/src/config/flag.mjs';
import { Api } from '../api.mjs';
import { response } from '../location.mjs';
import { group } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiBuilder.mjs';
import { gen, fn, map } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const FlagHandler = group(
  Api,
  "server.flag",
  (handlers) => gen(function* () {
    return handlers.handle(
      "experimental.flag.get",
      fn("server.flag.get")(function* () {
        const flags = yield* Service;
        return yield* response(
          flags.all.pipe(map((all) => Object.fromEntries(ui.map((key) => [key, all[key].enabled]))))
        );
      })
    );
  })
);

export { FlagHandler };
