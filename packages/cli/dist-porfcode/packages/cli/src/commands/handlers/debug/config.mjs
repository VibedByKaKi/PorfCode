import { EOL } from 'os';
import { make } from '../../../../../client/src/promise/client.mjs';
import { Service } from '../../../../../client/src/effect/service.mjs';
import { Commands } from '../../commands.mjs';
import { handler } from '../../../framework/runtime.mjs';
import { resolve } from '../../../services/server-connection.mjs';
import { redactConfig } from './redact.mjs';
import { fn, promise } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const config = handler(
  Commands.commands.debug.commands.config,
  fn("cli.debug.config")(function* () {
    const { endpoint } = yield* resolve();
    const client$1 = make({ baseUrl: endpoint.url, headers: Service.headers(endpoint) });
    const entries = yield* promise(() => client$1.config.get({ location: { directory: process.cwd() } }));
    process.stdout.write(JSON.stringify(redactConfig(entries), null, 2) + EOL);
  })
);

export { config as default };
