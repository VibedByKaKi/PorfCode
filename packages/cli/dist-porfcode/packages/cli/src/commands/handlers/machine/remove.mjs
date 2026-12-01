import { EOL } from 'node:os';
import { Commands } from '../../commands.mjs';
import { handler as handler$1 } from '../../../framework/runtime.mjs';
import { reportMachineError, ensureMachineClient } from './common.mjs';
import { catch as catch_, fn, tryPromise } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const handler = fn("cli.machine.remove")(function* (input) {
  const client = yield* ensureMachineClient();
  yield* tryPromise({
    try: (signal) => client.experimental.machine.remove({ name: input.name }, { signal }),
    catch: (cause) => cause
  });
  process.stdout.write(`Removed machine ${input.name}.${EOL}`);
});
const remove = handler$1(
  Commands.commands.machine.commands.remove,
  (input) => handler(input).pipe(catch_((error) => reportMachineError(error, input.name)))
);

export { remove as default };
