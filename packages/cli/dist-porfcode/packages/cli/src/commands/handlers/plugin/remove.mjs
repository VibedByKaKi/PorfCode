import { EOL } from 'node:os';
import { readFile, writeFile, rename } from 'node:fs/promises';
import { parse, applyEdits, modify } from '../../../../../../node_modules/.bun/jsonc-parser@3.3.1/node_modules/jsonc-parser/lib/esm/main.mjs';
import { Service } from '../../../../../util/src/global.mjs';
import { Commands } from '../../commands.mjs';
import { handler } from '../../../framework/runtime.mjs';
import { Service as Service$1 } from '../../../config/config.mjs';
import { resolveConfigPath } from '../mcp/add.mjs';
import { fn, promise } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const remove = handler(
  Commands.commands.plugin.commands.remove,
  fn("cli.plugin.remove")(function* (input) {
    const global$1 = yield* Service;
    const configPath = yield* promise(() => resolveConfigPath(global$1.config));
    const server = yield* promise(() => removePluginConfig(configPath, input.package));
    const config = yield* Service$1;
    const info = yield* config.get();
    const tui = configured(info.plugins, input.package);
    if (tui)
      yield* config.update((draft) => {
        draft.plugins = draft.plugins?.filter((entry) => !matches(entry, input.package));
      });
    const removed = [server ? configPath : void 0, tui ? config.path : void 0].filter(
      (file) => file !== void 0
    );
    process.stdout.write(
      removed.length ? `Plugin "${input.package}" removed from ${removed.join(", ")}${EOL}` : `Plugin "${input.package}" is not configured${EOL}`
    );
  })
);
async function removePluginConfig(configPath, spec) {
  const text = await readFile(configPath, "utf8").catch((error) => {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT") return void 0;
    throw error;
  });
  if (text === void 0) return false;
  const errors = [];
  const config = parse(text, errors, { allowTrailingComma: true });
  if (errors.length || typeof config !== "object" || config === null || Array.isArray(config))
    throw new Error(`Invalid global configuration: ${configPath}`);
  const plugins = "plugins" in config ? config.plugins : void 0;
  if (plugins !== void 0 && !Array.isArray(plugins)) throw new Error(`Invalid plugins configuration: ${configPath}`);
  if (!configured(plugins, spec)) return false;
  const updated = applyEdits(
    text,
    modify(
      text,
      ["plugins"],
      plugins?.filter((entry) => !matches(entry, spec)),
      {
        formattingOptions: { tabSize: 2, insertSpaces: true }
      }
    )
  );
  const temporary = configPath + ".tmp";
  await writeFile(temporary, updated.endsWith("\n") ? updated : updated + "\n", { mode: 384 });
  await rename(temporary, configPath);
  return true;
}
function configured(plugins, spec) {
  return plugins?.some((entry) => matches(entry, spec)) ?? false;
}
function matches(entry, spec) {
  return entry === spec || typeof entry === "object" && entry !== null && "package" in entry && entry.package === spec;
}

export { remove as default, removePluginConfig };
