import { ClientError } from '../../../../../client/src/promise/generated/client-error.mjs';
import { make } from '../../../../../client/src/promise/client.mjs';
import { Service } from '../../../../../client/src/effect/service.mjs';
import { EOL } from 'node:os';
import path__default from 'node:path';
import { Commands, Server } from '../../commands.mjs';
import { handler as handler$1 } from '../../../framework/runtime.mjs';
import { resolve } from '../../../services/server-connection.mjs';
import { registrationFile } from '../../../services/service-config.mjs';
import { errorMessage } from '../../../util/error.mjs';
import { catch as catch_, sync, fn, serviceOption, map, tryPromise, fnUntraced, fail } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { flatten, getOrUndefined, match } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { hasProperty } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Predicate.mjs';

const handler = fn("cli.debug.heap-dump")(function* (input) {
  const server = yield* serviceOption(Server).pipe(map(flatten));
  const endpoint = yield* running(getOrUndefined(server));
  const client$1 = make({ baseUrl: endpoint.url, headers: Service.headers(endpoint) });
  const directory = match(input.directory, {
    onNone: () => void 0,
    onSome: (value) => path__default.isAbsolute(value) ? value : path__default.resolve(value)
  });
  const snapshot = yield* tryPromise({
    try: (signal) => client$1.debug.heapDump({ directory }, { signal }),
    catch: (cause) => cause instanceof ClientError && cause.reason === "UnexpectedStatus" && hasProperty(cause.cause, "status") && cause.cause.status === 404 ? new Error(`The server at ${endpoint.url} does not support heap dumps. Update and restart it first.`) : cause
  });
  const style = /^([A-Za-z]:|\\\\)/.test(snapshot.path) ? path__default.win32 : path__default.posix;
  if (directory !== void 0 && style.join(directory, style.basename(snapshot.path)) !== snapshot.path)
    process.stderr.write(`The server ignored --directory. Update and restart it to choose where snapshots go.${EOL}`);
  process.stdout.write(snapshot.path + EOL);
});
const heapDump = handler$1(
  Commands.commands.debug.commands["heap-dump"],
  (input) => handler(input).pipe(
    catch_(
      (error) => sync(() => {
        process.stderr.write(errorMessage(error) + EOL);
        process.exitCode = 1;
      })
    )
  )
);
const running = fnUntraced(function* (server) {
  if (server !== void 0) return (yield* resolve({ server })).endpoint;
  const endpoint = yield* Service.discover({ file: yield* registrationFile() });
  if (endpoint) return endpoint;
  return yield* fail(
    new Error("No background server is running. Pass --server <url> to capture a server started another way.")
  );
});

export { heapDump as default };
