import { Service } from '../../../core/src/config.mjs';
import { Service as Service$1 } from '../../../core/src/shell/select.mjs';
import { Api } from '../api.mjs';
import { group } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiBuilder.mjs';
import { fn, die, orDie } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const ConfigHandler = group(
  Api,
  "server.config",
  (handlers) => handlers.handle("config.get", () => Service.use((config) => config.entries())).handle(
    "config.update",
    fn(function* (ctx) {
      const config = yield* Service;
      if (!config.update) return yield* die(new Error("Config updates are unavailable"));
      return yield* config.update(ctx.payload).pipe(orDie);
    })
  ).handle(
    "config.shells",
    fn(function* () {
      const shell = yield* Service$1;
      if (!shell.list) return yield* die(new Error("Shell discovery is unavailable"));
      return yield* shell.list();
    })
  )
);

export { ConfigHandler };
