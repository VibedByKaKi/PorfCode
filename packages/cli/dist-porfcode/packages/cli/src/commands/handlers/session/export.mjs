import { intro as Ge, log as T, outro as Fe, autocomplete as me, cancel as De } from '../../../../../../node_modules/.bun/@clack_prompts@1.0.0-alpha.1/node_modules/@clack/prompts/dist/index.mjs';
import { make } from '../../../../../client/src/promise/client.mjs';
import { Service } from '../../../../../client/src/effect/service.mjs';
import { EOL } from 'node:os';
import { Commands } from '../../commands.mjs';
import { handler } from '../../../framework/runtime.mjs';
import { resolve } from '../../../services/server-connection.mjs';
import { errorMessage } from '../../../util/error.mjs';
import { isCancel as Vu } from '../../../../../../node_modules/.bun/@clack_core@1.0.0-alpha.1/node_modules/@clack/core/dist/index.mjs';
import { fn, gen, fail, tryPromise, catch as catch_, sync } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { getOrUndefined } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const _export = handler(
  Commands.commands.session.commands.export,
  fn("cli.session.export")(
    (input) => gen(function* () {
      const requested = getOrUndefined(input.session);
      if (!requested && !process.stdin.isTTY) {
        yield* fail(new Error("Pass a session ID when running without an interactive terminal"));
      }
      const server = yield* resolve();
      const client$1 = make({
        baseUrl: server.endpoint.url,
        headers: Service.headers(server.endpoint)
      });
      const sessionID = requested ? requested : yield* gen(function* () {
        Ge("Export session", { output: process.stderr });
        const location = yield* tryPromise({
          try: () => client$1.location.get({ location: { directory: process.cwd() } }),
          catch: (cause) => cause
        });
        const page = yield* tryPromise({
          try: () => client$1.session.list({
            directory: location.directory,
            parentID: null,
            order: "desc",
            limit: 50
          }),
          catch: (cause) => cause
        });
        if (page.data.length === 0) {
          T.error("No sessions found", { output: process.stderr });
          Fe("Done", { output: process.stderr });
          return void 0;
        }
        const selected = yield* tryPromise({
          try: () => me({
            message: "Select session to export",
            maxItems: 10,
            options: page.data.map((session) => ({
              label: session.title,
              value: session.id,
              hint: `${new Date(session.time.updated).toLocaleString()} - ${session.id.slice(-8)}`
            })),
            output: process.stderr
          }),
          catch: (cause) => cause
        });
        if (Vu(selected)) {
          De("Cancelled", { output: process.stderr });
          process.exitCode = 130;
          return void 0;
        }
        Fe("Exporting session...", { output: process.stderr });
        return selected;
      });
      if (!sessionID) return;
      const data = yield* tryPromise({
        try: () => client$1.experimental.session.export({ sessionID, sanitize: input.sanitize }),
        catch: (cause) => cause
      });
      process.stdout.write(JSON.stringify(data, null, 2) + EOL);
    }).pipe(
      catch_(
        (error) => sync(() => {
          process.stderr.write(errorMessage(error) + EOL);
          process.exitCode = 1;
        })
      )
    )
  )
);

export { _export as default };
