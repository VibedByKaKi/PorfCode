import { readFileSync } from 'node:fs';
import path__default from 'node:path';
import { brotliDecompressSync } from 'node:zlib';
import { decode } from './app-archive.mjs';
import { OPENCODE_LOCAL } from './version.mjs';
import { fn, tryPromise, map, option, fail, fnUntraced, forEach } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { isSome } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { FileSystem } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/FileSystem.mjs';

const load = fn("cli.app-assets.load")(function* () {
  const embedded = yield* tryPromise(() => import('../../../_virtual/_virtual_opencode-app-assets.mjs')).pipe(
    map((module) => decode(module.default())),
    option
  );
  if (isSome(embedded) && (Object.keys(embedded.value).length > 0 || !OPENCODE_LOCAL))
    return {
      files: lazy(embedded.value, (key) => brotliDecompressSync(embedded.value[key])),
      brotli: embedded.value
    };
  return yield* fail(new Error("Web UI assets are missing from the CLI build"));
});
fnUntraced(function* () {
  const fs = yield* FileSystem;
  const root = path__default.resolve(import.meta.dirname, "../../app/dist");
  const files = yield* fs.readDirectory(root, { recursive: true });
  const assets = Object.fromEntries(
    (yield* forEach(
      files.filter((file) => !file.endsWith(".map")),
      fnUntraced(function* (file) {
        const target = path__default.join(root, file);
        if ((yield* fs.stat(target)).type === "Directory") return;
        return [file, target];
      }),
      { concurrency: "unbounded" }
    )).filter((asset) => asset !== void 0)
  );
  return lazy(assets, (key) => readFileSync(assets[key]));
});
function lazy(assets, load2) {
  return new Proxy(
    {},
    {
      get: (_, key) => {
        if (typeof key !== "string" || assets[key] === void 0) return;
        const body = load2(key);
        return isText(key) ? Buffer.from(body).toString() : body;
      }
    }
  );
}
function isText(file) {
  return file === "_headers" || /\.(?:css|html|js|json|svg|txt|webmanifest|xml)$/.test(file);
}

export { load };
