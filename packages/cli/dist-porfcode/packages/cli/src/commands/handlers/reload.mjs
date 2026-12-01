import { EOL } from 'node:os';
import { make } from '../../../../client/src/promise/client.mjs';
import { Service } from '../../../../client/src/effect/service.mjs';
import { Commands } from '../commands.mjs';
import { handler } from '../../framework/runtime.mjs';
import { resolve } from '../../services/server-connection.mjs';
import { fn, tryPromise } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const reload = handler(
  Commands.commands.reload,
  fn("cli.reload")(function* () {
    const server = yield* resolve();
    const client$1 = make({ baseUrl: server.endpoint.url, headers: Service.headers(server.endpoint) });
    yield* tryPromise({
      try: (signal) => client$1.location.reload({ signal }),
      catch: (cause) => cause
    });
    process.stdout.write("Configuration reloaded" + EOL);
  })
);

export { reload as default };
