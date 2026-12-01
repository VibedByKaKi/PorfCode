import { EOL } from 'node:os';
import path__default from 'node:path';
import { stat, readFile, writeFile } from 'node:fs/promises';
import { modify, applyEdits } from '../../../../../../node_modules/.bun/jsonc-parser@3.3.1/node_modules/jsonc-parser/lib/esm/main.mjs';
import { Service } from '../../../../../util/src/global.mjs';
import { Commands } from '../../commands.mjs';
import { handler } from '../../../framework/runtime.mjs';
import { fn, fail, promise } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { getOrUndefined } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const add = handler(
  Commands.commands.mcp.commands.add,
  fn("cli.mcp.add")(function* (input) {
    const url = getOrUndefined(input.url);
    const headers = getOrUndefined(input.header);
    const environment = getOrUndefined(input.env);
    const dash = process.argv.indexOf("--");
    const command = dash === -1 ? [...input.command] : process.argv.slice(dash + 1);
    const hasCommand = command.length > 0;
    if (url && hasCommand)
      return yield* fail(new Error("Provide either --url <url> or a command after --, not both"));
    if (!url && !hasCommand) return yield* fail(new Error("Provide either --url <url> or a command after --"));
    if (url && !URL.canParse(url)) return yield* fail(new Error(`Invalid URL: ${url}`));
    if (url && environment) return yield* fail(new Error("--env is only valid for local MCP servers"));
    if (hasCommand && headers) return yield* fail(new Error("--header is only valid for remote MCP servers"));
    const server = url ? { type: "remote", url, ...headers ? { headers } : {} } : { type: "local", command, ...environment ? { environment } : {} };
    const global$1 = yield* Service;
    const configPath = yield* promise(() => resolveConfigPath(input.global ? global$1.config : process.cwd()));
    yield* promise(() => write(configPath, input.name, server));
    process.stdout.write(`MCP server "${input.name}" added to ${configPath}` + EOL);
  })
);
async function resolveConfigPath(directory) {
  const candidates = [
    path__default.join(directory, "opencode.json"),
    path__default.join(directory, "opencode.jsonc"),
    path__default.join(directory, ".opencode", "opencode.json"),
    path__default.join(directory, ".opencode", "opencode.jsonc")
  ];
  for (const candidate of candidates) {
    if (await stat(candidate).then(
      (info) => info.isFile(),
      () => false
    ))
      return candidate;
  }
  return candidates[0];
}
async function write(configPath, name, server) {
  const text = await readFile(configPath, "utf8").catch((error) => {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT") return "{}";
    throw error;
  });
  const edits = modify(text, ["mcp", "servers", name], server, {
    formattingOptions: { tabSize: 2, insertSpaces: true }
  });
  await writeFile(configPath, applyEdits(text, edits));
}

export { add as default, resolveConfigPath };
