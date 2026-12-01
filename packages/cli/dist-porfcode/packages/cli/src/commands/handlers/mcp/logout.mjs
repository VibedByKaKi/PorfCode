import { EOL } from 'node:os';
import { make } from '../../../../../client/src/promise/client.mjs';
import { Commands } from '../../commands.mjs';
import { handler } from '../../../framework/runtime.mjs';
import { Service } from '../../../../../client/src/effect/service.mjs';
import { resolve } from '../../../services/server-connection.mjs';
import { resolveIntegration } from './resolve.mjs';
import { fn, forEach, promise } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const location = { directory: process.cwd() };
const logout = handler(
  Commands.commands.mcp.commands.logout,
  fn("cli.mcp.logout")(function* (input) {
    const { endpoint } = yield* resolve();
    const client$1 = make({ baseUrl: endpoint.url, headers: Service.headers(endpoint) });
    const integration = yield* resolveIntegration(client$1, input.name, location);
    if (!integration) {
      process.stdout.write(`No stored credentials for ${input.name}` + EOL);
      return;
    }
    const credentials = integration.connections.filter((connection) => connection.type === "credential");
    if (credentials.length === 0) {
      process.stdout.write(`No stored credentials for ${input.name}` + EOL);
      return;
    }
    yield* forEach(
      credentials,
      (connection) => promise(() => client$1.credential.remove({ credentialID: connection.id })),
      { discard: true }
    );
    process.stdout.write(`Removed OAuth credentials for ${input.name}` + EOL);
  })
);

export { logout as default };
