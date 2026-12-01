import * as Host from "./host.mjs";
import { existsSync, readFileSync } from 'node:fs';
import path__default from 'node:path';
import { resolveModule, importModule } from '../../util/src/runtime/import.node.mjs';
import { getOrUndefined } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { decodeUnknownOption, fromJsonString, Struct, optional, Unknown } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

function resolve(input) {
  const manifest = input.name ? void 0 : packageManifest(input.directory);
  const target = typeof manifest?.name === "string" && manifest.exports !== void 0 ? { ...input, name: manifest.name } : input;
  const entry = (subpaths) => {
    for (const subpath of subpaths) {
      const specifier = target.name ? [target.name, subpath].filter(Boolean).join("/") : path__default.resolve(target.directory, subpath || "index");
      try {
        return resolveModule(specifier, target.directory);
      } catch (error) {
        if (!(error instanceof Error) || !("code" in error) || ![
          "ENOENT",
          "ENOTDIR",
          "MODULE_NOT_FOUND",
          "ERR_MODULE_NOT_FOUND",
          "ERR_PACKAGE_PATH_NOT_EXPORTED",
          "ERR_UNSUPPORTED_DIR_IMPORT"
        ].includes(String(error.code)))
          throw error;
      }
    }
    return void 0;
  };
  return {
    server: entry(["server", ""]),
    tui: entry(["tui"]),
    rpc: entry(["rpc"]),
    // The app evaluates the bundle as CommonJS text, so a TypeScript source or an ES module is never a GUI entry.
    gui: [target.name ? entry(["gui-experimental"]) : entry(["gui-experimental.cjs", "gui-experimental.js"])].find(
      (file) => file && /\.c?js$/.test(file)
    )
  };
}
function load(entrypoint) {
  return importModule(entrypoint);
}
function packageID(target) {
  if (target.name) return target.name;
  const name = packageManifest(target.directory)?.name;
  return typeof name === "string" && name ? name : path__default.basename(target.directory);
}
const Manifest = fromJsonString(
  Struct({ name: optional(Unknown), exports: optional(Unknown) })
);
function packageManifest(directory) {
  const file = path__default.join(directory, "package.json");
  if (!existsSync(file)) return void 0;
  return getOrUndefined(decodeUnknownOption(Manifest)(readFileSync(file, "utf8")));
}

export { load, packageID, resolve };
