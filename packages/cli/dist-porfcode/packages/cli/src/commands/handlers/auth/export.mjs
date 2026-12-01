import { EOL } from 'node:os';
import { Commands } from '../../commands.mjs';
import { handler } from '../../../framework/runtime.mjs';
import { createClient, resolveIntegration, loadIntegrations, request } from './shared.mjs';
import { errorMessage } from '../../../util/error.mjs';
import { fn, catch as catch_, sync } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { getOrUndefined } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const _export = handler(
  Commands.commands.auth.commands.export,
  fn("cli.auth.export")(
    function* (input) {
      const client = yield* createClient();
      const target = getOrUndefined(input.target);
      const integrationID = target ? (yield* resolveIntegration(yield* loadIntegrations(client), target)).id : void 0;
      const credentials = (yield* request((signal) => client.credential.list({ signal }))).filter(
        (credential) => !integrationID || credential.integrationID === integrationID
      );
      if (process.stdout.isTTY)
        process.stderr.write(
          "Warning: the output contains secrets; redirect it to a file or pipe it to auth import" + EOL
        );
      process.stdout.write(JSON.stringify(credentials, null, 2) + EOL);
    },
    catch_(
      (error) => sync(() => {
        process.stderr.write(errorMessage(error) + EOL);
        process.exitCode = 1;
      })
    )
  )
);

export { _export as default };
