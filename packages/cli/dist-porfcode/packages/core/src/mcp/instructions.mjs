import * as McpInstructions from "./instructions.mjs";
import { makeLocationNode } from '../../../util/src/effect/app-node.mjs';
import { namespace, name } from '../tool/mcp.mjs';
import { normalizedName } from '../tool/runtime.mjs';
import { node as node$1, Service as Service$1 } from './index.mjs';
import { removed, make, Key, listUpdate } from '../instructions/index.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fn, all, succeed } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { toCodecJson, Array as ArraySchema, Struct, String, optionalKey, Literal } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { Service as Service$2 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';

const Summary = Struct({
  server: String,
  instructions: String,
  codemode: optionalKey(Literal(false))
});
const entries = (servers) => servers.flatMap((server) => {
  const result = [`  <server name="${server.server}">`];
  if (server.codemode !== false)
    result.push(
      `    Use tools from this server through \`execute\` under \`tools[${JSON.stringify(namespace(server.server))}]\`.`
    );
  result.push(...server.instructions.split("\n").map((line) => `    ${line}`), "  </server>");
  return result;
});
const render = (servers) => ["<mcp_instructions>", ...entries(servers), "</mcp_instructions>"].join("\n");
const update = listUpdate({
  key: (server) => server.server,
  changed: (before, after) => before.instructions !== after.instructions || before.codemode !== after.codemode,
  entries,
  render,
  text: {
    replaced: "The available MCP server instructions have changed. This list supersedes the previous one.",
    added: "New MCP server instructions are available in addition to those previously listed:",
    changed: "The following MCP server instructions have changed. Each entry replaces the previously listed server with the same name:",
    removed: (names) => `Instructions for the following MCP servers are no longer available: ${names}.`
  }
});
function catalogPaths(items, prefix = "") {
  return items.flatMap((item) => {
    const path = prefix ? `${prefix}.${item.name}` : item.name;
    return item.type === "tool" ? [path] : catalogPaths(item.tools, path);
  });
}
class Service extends Service$2()("@opencode/McpInstructions") {
}
const layer = effect(
  Service,
  gen(function* () {
    const mcp = yield* Service$1;
    return Service.of({
      load: fn("McpInstructions.load")(function* (snapshot) {
        const source = (value) => make({
          key: Key.make("core/mcp-guidance"),
          codec: toCodecJson(ArraySchema(Summary)),
          read: succeed(value),
          render: {
            initial: render,
            changed: update,
            removed: () => "MCP server instructions are no longer available."
          }
        });
        const [instructions, tools] = yield* all([mcp.instructions(), mcp.tools()], {
          concurrency: "unbounded"
        });
        const direct = new Set(snapshot.definitions.map((tool) => tool.name));
        const codemode = new Set(snapshot.codeModeCatalog ? catalogPaths(snapshot.codeModeCatalog.tools) : []);
        const visible = instructions.flatMap((item) => {
          const namespace$1 = namespace(item.server);
          const owned = tools.filter((tool) => tool.server === item.server);
          const inCodeMode = owned.some((tool) => codemode.has(`${namespace$1}.${normalizedName({ name: tool.name })}`));
          const inDirect = owned.some((tool) => direct.has(name(item.server, tool.name)));
          if (!inCodeMode && !inDirect) return [];
          return [
            inCodeMode ? { server: item.server, instructions: item.instructions } : { server: item.server, instructions: item.instructions, codemode: false }
          ];
        }).toSorted((a, b) => a.server.localeCompare(b.server));
        return source(visible.length === 0 ? removed : visible);
      })
    });
  })
);
const node = makeLocationNode({ service: Service, layer, deps: [node$1] });

export { Service, layer, node };
