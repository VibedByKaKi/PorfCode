import { make } from '../../../../../client/src/promise/client.mjs';
import { Service } from '../../../../../client/src/effect/service.mjs';
import { Info } from '../../../../../schema/src/session.mjs';
import { EOL } from 'node:os';
import path__default from 'node:path';
import { Commands } from '../../commands.mjs';
import { handler } from '../../../framework/runtime.mjs';
import { resolve } from '../../../services/server-connection.mjs';
import { fn, tryPromise, promise, fail } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { decodeUnknownEffect, fromJsonString, Record, Json, String as String$1, Struct } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { getOrElse } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const _import = handler(
  Commands.commands.session.commands.import,
  fn("cli.session.import")(function* (input) {
    const text = yield* tryPromise({
      try: () => input.file.startsWith("http://") || input.file.startsWith("https://") ? fetch(input.file).then((response2) => {
        if (!response2.ok) throw new Error(`Failed to fetch session data: ${response2.statusText}`);
        return response2.text();
      }) : Bun.file(input.file).text(),
      catch: (cause) => new Error(`Failed to read session data: ${cause instanceof Error ? cause.message : String(cause)}`)
    });
    const data = yield* decodeUnknownEffect(fromJsonString(Record(String$1, Json)))(
      text
    );
    const server = yield* resolve();
    const client$1 = make({
      baseUrl: server.endpoint.url,
      headers: Service.headers(server.endpoint)
    });
    const location = yield* promise(
      () => client$1.location.get({
        location: { directory: path__default.resolve(getOrElse(input.directory, () => process.cwd())) }
      })
    );
    const response = yield* promise(
      () => fetch(new URL("/api/experimental/session/import", server.endpoint.url), {
        method: "POST",
        headers: { ...Service.headers(server.endpoint), "content-type": "application/json" },
        body: JSON.stringify({
          ...data,
          location: { directory: location.directory }
        })
      })
    );
    if (response.status === 409) {
      process.stderr.write(`Session already exists${EOL}`);
      return;
    }
    if (!response.ok) yield* fail(new Error(`Failed to import session: ${response.statusText}`));
    const imported = yield* decodeUnknownEffect(fromJsonString(Struct({ data: Info })))(
      yield* promise(() => response.text())
    );
    process.stdout.write(`Imported session: ${imported.data.id}${EOL}`);
  })
);

export { _import as default };
