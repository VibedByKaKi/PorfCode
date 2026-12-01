import { gen, promise, fail, map } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const resolveIntegration = (client, name, location) => gen(function* () {
  const servers = yield* promise(() => client.mcp.list({ location }));
  const server = servers.data.find((entry) => entry.name === name);
  if (!server) return yield* fail(new Error(`MCP server not found: ${name}`));
  const integrationID = server.integrationID;
  if (!integrationID) return void 0;
  return yield* promise(() => client.integration.get({ integrationID, location })).pipe(
    map((result) => result.data ?? void 0)
  );
});

export { resolveIntegration };
