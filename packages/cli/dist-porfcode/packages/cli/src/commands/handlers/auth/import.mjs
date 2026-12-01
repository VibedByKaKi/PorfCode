import { EOL } from 'node:os';
import { isConflictError } from '../../../../../client/src/promise/generated/types.mjs';
import { Entry } from '../../../../../schema/src/credential-legacy.mjs';
import { Commands } from '../../commands.mjs';
import { handler } from '../../../framework/runtime.mjs';
import { request, createClient } from './shared.mjs';
import { errorMessage } from '../../../util/error.mjs';
import { readStdin } from '../../../util/io.mjs';
import { fn, fail, forEach, succeed, as, catchIf, catch as catch_, sync } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { getOrUndefined } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { decodeUnknownEffect, fromJsonString, Array as ArraySchema } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const _import = handler(
  Commands.commands.auth.commands.import,
  fn("cli.auth.import")(
    function* (input) {
      const file = getOrUndefined(input.file);
      if (!file && process.stdin.isTTY)
        return yield* fail(new Error("Pipe auth export output into stdin or pass a file to import"));
      const text = yield* request(() => file ? Bun.file(file).text() : readStdin());
      const credentials = yield* decodeUnknownEffect(
        fromJsonString(ArraySchema(Entry))
      )(text);
      const client = yield* createClient();
      const existing = yield* request((signal) => client.credential.list({ signal }));
      const ids = new Set(existing.map((credential) => credential.id));
      const integrations = new Set(existing.map((credential) => credential.integrationID));
      const results = yield* forEach(credentials, (credential) => {
        if (ids.has(credential.id)) return succeed(false);
        return request(
          (signal) => client.credential.create(
            {
              id: credential.id,
              integrationID: credential.integrationID,
              label: credential.label,
              // Stored metadata is JSON, but the credential schema types it as unknown while the generated client expects JSON.
              value: credential.value,
              // Keep the destination's current selections; only integrations new to it adopt the exported selection.
              activate: credential.active && !integrations.has(credential.integrationID)
            },
            { signal }
          )
        ).pipe(
          as(true),
          catchIf(isConflictError, () => succeed(false))
        );
      });
      const imported = results.filter(Boolean).length;
      process.stderr.write(
        `Imported ${imported} ${imported === 1 ? "credential" : "credentials"}` + (results.length > imported ? `, skipped ${results.length - imported} already present` : "") + EOL
      );
    },
    catch_(
      (error) => sync(() => {
        process.stderr.write(errorMessage(error) + EOL);
        process.exitCode = 1;
      })
    )
  )
);

export { _import as default };
