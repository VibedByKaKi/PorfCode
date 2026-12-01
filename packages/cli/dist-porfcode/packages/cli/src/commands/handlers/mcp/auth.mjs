import { intro as Ge, log as T, outro as Fe, confirm as ke } from '../../../../../../node_modules/.bun/@clack_prompts@1.0.0-alpha.1/node_modules/@clack/prompts/dist/index.mjs';
import { make } from '../../../../../client/src/promise/client.mjs';
import { Commands } from '../../commands.mjs';
import { handler } from '../../../framework/runtime.mjs';
import { Service } from '../../../../../client/src/effect/service.mjs';
import { resolve } from '../../../services/server-connection.mjs';
import { selectIntegration } from '../../../ui/integration-picker.mjs';
import { handlePromptErrors, requireInteractive, prompt } from '../../../ui/prompt.mjs';
import { answerForm } from '../auth/form.mjs';
import { oauthLogin } from '../auth/login.mjs';
import { loadIntegrations, request } from '../auth/shared.mjs';
import { fn, fail, forEach } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { getOrUndefined } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const location = { directory: process.cwd() };
const auth = handler(
  Commands.commands.mcp.commands.auth,
  fn("cli.mcp.auth")((input) => authenticate(getOrUndefined(input.name)).pipe(handlePromptErrors))
);
const authenticate = fn("cli.mcp.auth.run")(function* (name) {
  if (!name) yield* requireInteractive("Pass an MCP server name when running without an interactive terminal");
  Ge("Authenticate an MCP server");
  const { endpoint } = yield* resolve();
  const client$1 = make({ baseUrl: endpoint.url, headers: Service.headers(endpoint) });
  const integrations = yield* loadIntegrations(client$1);
  const servers = yield* request((signal) => client$1.mcp.list({ location }, { signal }));
  const choices = mcpAuthChoices(servers.data, integrations);
  if (!name && choices.length === 0) {
    T.warn("No OAuth-capable MCP servers configured");
    T.info(
      `Remote MCP servers support OAuth by default. Add one with \`opencode mcp add\` or in opencode.json:
${exampleConfig}`
    );
    Fe("Done");
    return;
  }
  const server = name ? servers.data.find((item) => item.name === name) : void 0;
  if (name && !server) return yield* fail(new Error(`MCP server not found: ${name}`));
  const integrationID = server ? server.integrationID : yield* prompt(() => selectIntegration(choices, "MCP server"));
  const integration = integrations.find((item) => item.id === integrationID);
  const method = integration?.methods.find(
    (candidate) => candidate.type === "oauth"
  );
  if (!integration || !method)
    return yield* fail(new Error(`MCP server "${name}" is not an OAuth-capable remote server`));
  if (integration.connections.length > 0) {
    const status = servers.data.find((item) => item.integrationID === integration.id)?.status.status;
    if (status === "needs_auth") T.warn(`${integration.name} has expired credentials. Re-authenticating...`);
    if (status !== "needs_auth" && process.stdin.isTTY && process.stdout.isTTY) {
      const again = yield* prompt(
        () => ke({ message: `${integration.name} already has valid credentials. Re-authenticate?` })
      );
      if (!again) {
        Fe("Cancelled");
        return;
      }
    }
  }
  const previous = integration.connections.filter((connection) => connection.type === "credential");
  yield* oauthLogin(client$1, integration, method, yield* answerForm(method.form), previous[0]?.label);
  yield* forEach(
    previous,
    (connection) => request((signal) => client$1.credential.remove({ credentialID: connection.id }, { signal })),
    { discard: true }
  );
  Fe("Done");
});
const exampleConfig = `
  "mcp": {
    "servers": {
      "my-server": {
        "type": "remote",
        "url": "https://example.com/mcp"
      }
    }
  }`;
function mcpAuthChoices(servers, integrations) {
  const byID = new Map(integrations.map((integration) => [integration.id, integration]));
  return servers.flatMap((server) => {
    const integration = server.integrationID ? byID.get(server.integrationID) : void 0;
    if (!integration?.methods.some((method) => method.type === "oauth")) return [];
    return [
      {
        value: integration.id,
        label: server.name,
        category: "MCP",
        connected: integration.connections.length > 0,
        hint: statusHint(server.status)
      }
    ];
  }).toSorted((a, b) => a.label.localeCompare(b.label) || a.value.localeCompare(b.value));
}
function statusHint(status) {
  if (status.status === "needs_auth") return "needs authentication";
  if (status.status === "failed" || status.status === "disabled") return status.status;
  return void 0;
}

export { auth as default, mcpAuthChoices };
