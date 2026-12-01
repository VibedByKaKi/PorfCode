import { make } from '../../../../../client/src/promise/client.mjs';
import { Service } from '../../../../../client/src/effect/service.mjs';
import { EOL } from 'node:os';
import { Commands } from '../../commands.mjs';
import { handler as handler$1 } from '../../../framework/runtime.mjs';
import { resolve } from '../../../services/server-connection.mjs';
import { errorMessage } from '../../../util/error.mjs';
import { catch as catch_, sync, fn, tryPromise } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const handler = fn("cli.session.delete")(function* (input) {
  const server = yield* resolve();
  const client$1 = make({ baseUrl: server.endpoint.url, headers: Service.headers(server.endpoint) });
  yield* tryPromise({
    try: (signal) => client$1.session.remove({ sessionID: input.sessionID }, { signal }),
    catch: (cause) => cause
  });
  process.stdout.write(`Session ${input.sessionID} deleted${EOL}`);
});
const _delete = handler$1(
  Commands.commands.session.commands.delete,
  (input) => handler(input).pipe(
    catch_(
      (error) => sync(() => {
        process.stderr.write(errorMessage(error) + EOL);
        process.exitCode = 1;
      })
    )
  )
);

export { _delete as default };
