import { EOL } from 'node:os';
import { Commands } from '../../commands.mjs';
import { handler as handler$1 } from '../../../framework/runtime.mjs';
import { reportMachineError, ensureMachineClient, formatMachineList } from './common.mjs';
import { catch as catch_, fn, tryPromise } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const handler = fn("cli.machine.list")(function* () {
  const client = yield* ensureMachineClient();
  const machines = yield* tryPromise({
    try: (signal) => client.experimental.machine.list({ signal }),
    catch: (cause) => cause
  });
  process.stdout.write(formatMachineList(machines) + EOL);
});
const list = handler$1(
  Commands.commands.machine.commands.list,
  () => handler().pipe(catch_((error) => reportMachineError(error)))
);

export { list as default };
