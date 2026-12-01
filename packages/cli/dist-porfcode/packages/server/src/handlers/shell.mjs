import { Service } from '../../../core/src/shell.mjs';
import { Service as Service$1 } from '../../../core/src/location.mjs';
import { ServiceUnavailableError, ShellNotFoundError } from '../../../protocol/src/errors.mjs';
import { Api } from '../api.mjs';
import { response } from '../location.mjs';
import { group } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiBuilder.mjs';
import { gen, fn, mapError, catchTag, void as void_ } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { NoContent } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiSchema.mjs';

const ShellHandler = group(
  Api,
  "server.shell",
  (handlers) => gen(function* () {
    return handlers.handle(
      "shell.list",
      fn(function* () {
        const shell = yield* Service;
        return yield* response(shell.list());
      })
    ).handle(
      "shell.create",
      fn(function* (ctx) {
        const shell = yield* Service;
        const location$1 = yield* Service$1;
        return yield* response(
          shell.create({ ...ctx.payload, cwd: ctx.payload.cwd || location$1.directory }).pipe(
            mapError((error) => new ServiceUnavailableError({ message: error.message, service: "shell" }))
          )
        );
      })
    ).handle(
      "shell.get",
      fn(function* (ctx) {
        const shell = yield* Service;
        return yield* response(
          shell.get(ctx.params.id).pipe(
            catchTag(
              "Shell.NotFoundError",
              () => new ShellNotFoundError({ id: ctx.params.id, message: `Shell command not found: ${ctx.params.id}` })
            )
          )
        );
      })
    ).handle(
      "shell.output",
      fn(function* (ctx) {
        const shell = yield* Service;
        return yield* response(
          shell.output(ctx.params.id, { cursor: ctx.query.cursor, limit: ctx.query.limit }).pipe(
            catchTag(
              "Shell.NotFoundError",
              () => new ShellNotFoundError({ id: ctx.params.id, message: `Shell command not found: ${ctx.params.id}` })
            )
          )
        );
      })
    ).handle(
      "shell.remove",
      fn(function* (ctx) {
        const shell = yield* Service;
        yield* shell.remove(ctx.params.id).pipe(catchTag("Shell.NotFoundError", () => void_));
        return NoContent.make();
      })
    );
  })
);

export { ShellHandler };
