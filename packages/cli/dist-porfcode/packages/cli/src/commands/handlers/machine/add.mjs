import { Commands } from '../../commands.mjs';
import { handler as handler$1 } from '../../../framework/runtime.mjs';
import { serverURLs } from '../../../services/service-urls.mjs';
import { reportMachineError, ensureMachineClient, machineReach, formatMachineAdd } from './common.mjs';
import { catch as catch_, fn, tryPromise } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const handler = fn("cli.machine.add")(function* (input) {
  const client = yield* ensureMachineClient();
  const urls = yield* serverURLs(client, input.url);
  const reach = machineReach(urls);
  const invited = yield* tryPromise({
    try: (signal) => client.experimental.machine.add(
      {
        name: input.name,
        reach,
        ...input.replace ? { replace: true } : {}
      },
      { signal }
    ),
    catch: (cause) => cause
  });
  process.stdout.write(
    formatMachineAdd({
      name: invited.name,
      join: invited.join,
      expires: invited.expires,
      // A server from before this field existed returns none; show what was sent.
      reach: invited.reach ?? reach,
      tty: Boolean(process.stdout.isTTY)
    })
  );
});
const add = handler$1(
  Commands.commands.machine.commands.add,
  (input) => handler(input).pipe(catch_((error) => reportMachineError(error, input.name)))
);

export { add as default };
