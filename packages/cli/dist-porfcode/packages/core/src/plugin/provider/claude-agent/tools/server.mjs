import * as ToolServer from "./server.mjs";
import { description, short, PREFIX, original } from './names.mjs';

async function make(tools, pending) {
  const { Server } = await import('../../../../../../../node_modules/.bun/@modelcontextprotocol_server@2.4.0/node_modules/@modelcontextprotocol/server/dist/index.mjs');
  const server = new Server({ name: "opencode", version: "1.0.0" }, { capabilities: { tools: {} } });
  const definitions = tools.map(
    (tool) => ({
      name: short(tool.name),
      description: description(tool),
      inputSchema: tool.inputSchema,
      // Claude serializes non-read-only tools, so each handler takes the ID from the preceding hook.
      annotations: { readOnlyHint: false },
      _meta: { "anthropic/alwaysLoad": true, "anthropic/maxResultSizeChars": 5e5 }
    })
  );
  server.setRequestHandler("tools/list", async () => ({ tools: definitions }));
  server.setRequestHandler("tools/call", async (request) => {
    const name = PREFIX + request.params.name;
    if (!original(name, tools)) throw new Error(`Claude Code called an unregistered OpenCode tool: ${name}`);
    return pending.call(name);
  });
  return { type: "sdk", name: "opencode", instance: server };
}

export { make };
