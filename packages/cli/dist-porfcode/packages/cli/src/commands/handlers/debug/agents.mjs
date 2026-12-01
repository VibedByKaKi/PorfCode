import { EOL } from 'os';
import { make } from '../../../../../client/src/promise/client.mjs';
import { Commands } from '../../commands.mjs';
import { handler } from '../../../framework/runtime.mjs';
import { Service } from '../../../../../client/src/effect/service.mjs';
import { resolve } from '../../../services/server-connection.mjs';
import { waitForPlugins } from '../../../services/plugin-startup.mjs';
import { fn, promise } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const agents = handler(
  Commands.commands.debug.commands.agents,
  fn("cli.debug.agents")(function* () {
    const { endpoint } = yield* resolve();
    const client$1 = make({ baseUrl: endpoint.url, headers: Service.headers(endpoint) });
    yield* waitForPlugins(client$1, process.cwd());
    const response = yield* promise(() => client$1.agent.list({ location: { directory: process.cwd() } }));
    process.stdout.write(
      JSON.stringify(
        response.data.toSorted((a, b) => a.id.localeCompare(b.id)),
        null,
        2
      ) + EOL
    );
  })
);

export { agents as default };
