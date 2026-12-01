import { EOL } from 'node:os';
import path__default from 'node:path';
import { readFile, mkdir, writeFile, rename } from 'node:fs/promises';
import { parse, applyEdits, modify } from '../../../../../../node_modules/.bun/jsonc-parser@3.3.1/node_modules/jsonc-parser/lib/esm/main.mjs';
import { Service as Service$1 } from '../../../../../util/src/global.mjs';
import { isInstallablePackage, Service } from '../../../../../util/src/npm.mjs';
import { resolve } from '../../../../../plugin/src/host.mjs';
import { Commands } from '../../commands.mjs';
import { handler } from '../../../framework/runtime.mjs';
import { resolveConfigPath } from '../mcp/add.mjs';
import { Service as Service$2 } from '../../../config/config.mjs';
import { fn, promise, fail } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const add = handler(
  Commands.commands.plugin.commands.add,
  fn("cli.plugin.add")(function* (input) {
    if (!(yield* promise(() => isInstallablePackage(input.package))))
      return yield* fail(new Error("Plugin target must be an npm registry package or Git package specifier"));
    const npm = yield* Service;
    const installed = yield* npm.add(input.package);
    const target = configurationTarget(resolve(installed));
    if (!target)
      return yield* fail(new Error(`Plugin package has no server, GUI, or TUI entrypoint: ${input.package}`));
    if (target === "server") {
      const global$1 = yield* Service$1;
      const configPath = yield* promise(() => resolveConfigPath(global$1.config));
      const changed = yield* promise(() => writePluginConfig(configPath, input.package));
      process.stdout.write(
        changed ? `Plugin "${input.package}" installed and added to ${configPath}${EOL}` : `Plugin "${input.package}" is already configured in ${configPath}${EOL}`
      );
      return;
    }
    const config = yield* Service$2;
    yield* config.update((draft) => {
      if (configured(draft.plugins, input.package)) return;
      draft.plugins = [...draft.plugins ?? [], input.package];
    });
    process.stdout.write(`TUI plugin "${input.package}" installed and added to ${config.path}${EOL}`);
  })
);
function configurationTarget(entrypoints) {
  if (entrypoints.server || entrypoints.gui) return "server";
  if (entrypoints.tui) return "tui";
}
async function writePluginConfig(configPath, spec) {
  const text = await readFile(configPath, "utf8").catch((error) => {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT") return "{}";
    throw error;
  });
  const errors = [];
  const config = parse(text, errors, { allowTrailingComma: true });
  if (errors.length || typeof config !== "object" || config === null || Array.isArray(config))
    throw new Error(`Invalid global configuration: ${configPath}`);
  const plugins = "plugins" in config ? config.plugins : void 0;
  if (plugins !== void 0 && !Array.isArray(plugins)) throw new Error(`Invalid plugins configuration: ${configPath}`);
  if (configured(plugins, spec)) return false;
  const updated = applyEdits(
    text,
    modify(text, ["plugins"], [...plugins ?? [], spec], { formattingOptions: { tabSize: 2, insertSpaces: true } })
  );
  await mkdir(path__default.dirname(configPath), { recursive: true });
  const temporary = configPath + ".tmp";
  await writeFile(temporary, updated.endsWith("\n") ? updated : updated + "\n", { mode: 384 });
  await rename(temporary, configPath);
  return true;
}
function configured(plugins, spec) {
  return plugins?.some(
    (entry) => entry === spec || typeof entry === "object" && entry !== null && "package" in entry && entry.package === spec
  );
}

export { configurationTarget, add as default, writePluginConfig };
