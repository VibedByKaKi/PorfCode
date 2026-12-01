import { make } from '../../../../client/src/promise/client.mjs';
import { Service } from '../../../../client/src/effect/service.mjs';
import { EOL } from 'node:os';
import { Commands } from '../commands.mjs';
import { handler } from '../../framework/runtime.mjs';
import { resolve } from '../../services/server-connection.mjs';
import { waitForPlugins } from '../../services/plugin-startup.mjs';
import { fn, promise } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const models = handler(
  Commands.commands.models,
  fn("cli.models")(function* () {
    const server = yield* resolve();
    const client$1 = make({
      baseUrl: server.endpoint.url,
      headers: Service.headers(server.endpoint)
    });
    yield* waitForPlugins(client$1, process.cwd());
    const response = yield* promise(() => client$1.model.list({ location: { directory: process.cwd() } }));
    const models = response.data.map((model) => `${model.providerID}/${model.id}`).toSorted((a, b) => a.localeCompare(b));
    if (models.length > 0) process.stdout.write(models.join(EOL) + EOL);
  })
);

export { models as default };
