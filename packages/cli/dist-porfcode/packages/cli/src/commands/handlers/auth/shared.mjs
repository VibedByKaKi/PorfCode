import { make } from '../../../../../client/src/promise/client.mjs';
import { Service } from '../../../../../client/src/effect/service.mjs';
import { resolve } from '../../../services/server-connection.mjs';
import { waitForPlugins } from '../../../services/plugin-startup.mjs';
import { tryPromise, fn, fail, map } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const location = { directory: process.cwd() };
const createClient = fn("cli.auth.client")(function* (input = {}) {
  const server = yield* resolve(input);
  return make({ baseUrl: server.endpoint.url, headers: Service.headers(server.endpoint) });
});
function request(run) {
  return tryPromise({ try: run, catch: (cause) => cause });
}
const loadIntegrations = fn("cli.auth.integrations")(function* (client) {
  yield* waitForPlugins(client, location.directory);
  return yield* request((signal) => client.integration.list({ location }, { signal })).pipe(
    map(
      (response) => response.data.toSorted((a, b) => Number(b.id === "opencode-go") - Number(a.id === "opencode-go"))
    )
  );
});
const resolveIntegration = fn("cli.auth.resolve-integration")(function* (integrations, target) {
  const normalized = target.replace(/\/+$/, "");
  const byID = integrations.find((integration) => integration.id === normalized);
  if (byID) return byID;
  const matches = integrations.filter((integration) => integration.name.toLowerCase() === normalized.toLowerCase());
  if (matches.length === 1) return matches[0];
  if (matches.length > 1) {
    return yield* fail(
      new Error(
        `Integration name "${target}" is ambiguous: ${matches.map((integration) => integration.id).join(", ")}`
      )
    );
  }
  return yield* fail(new Error(`Integration not found: ${target}`));
});
function connectMethods(integration) {
  return integration.methods.filter((method) => method.type !== "env").toSorted((a, b) => Number(a.type === "key") - Number(b.type === "key"));
}
const resolveMethod = fn("cli.auth.resolve-method")(function* (methods, target) {
  const normalized = target.toLowerCase();
  const matches = methods.filter((method) => {
    if (method.type === "key") return normalized === "key" || method.label?.toLowerCase() === normalized;
    return method.id === target || method.label.toLowerCase() === normalized;
  });
  if (matches.length === 1) return matches[0];
  if (matches.length > 1) return yield* fail(new Error(`Authentication method "${target}" is ambiguous`));
  const available = methods.map((method) => method.type === "key" ? "key" : method.id).join(", ");
  return yield* fail(
    new Error(`Authentication method not found: ${target}${available ? `. Available: ${available}` : ""}`)
  );
});

export { connectMethods, createClient, loadIntegrations, location, request, resolveIntegration, resolveMethod };
