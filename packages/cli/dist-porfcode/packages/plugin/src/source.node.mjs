import { registerHooks } from 'node:module';
import path__default from 'node:path';
import { fileURLToPath } from 'node:url';
import { localSource } from './source.mjs';
import { missingPackageTarget } from './source.package.mjs';
import { load } from './host.mjs';

let generation = Date.now();
async function prepareSource(entrypoint, track) {
  const version = String(++generation);
  const fresh = (specifier2) => {
    const url = new URL(specifier2);
    url.searchParams.set("__opencode_reload", version);
    return url.href;
  };
  const hook = registerHooks({
    resolve(specifier2, context, nextResolve) {
      if (!context.parentURL || new URL(context.parentURL).searchParams.get("__opencode_reload") !== version)
        return nextResolve(specifier2, context);
      const local = specifier2.startsWith("./") || specifier2.startsWith("../") ? new URL(specifier2, context.parentURL) : localSource(specifier2, path__default.dirname(fileURLToPath(context.parentURL)));
      if (!local) {
        try {
          return nextResolve(specifier2, context);
        } catch (error) {
          const target = missingPackageTarget(specifier2, fileURLToPath(context.parentURL));
          if (target) track(target, true);
          throw error;
        }
      }
      if (fileURLToPath(local).split(path__default.sep).includes("node_modules")) return nextResolve(specifier2, context);
      const resolved = (() => {
        try {
          return nextResolve(specifier2, context);
        } catch (error) {
          track(path__default.dirname(fileURLToPath(local)), true);
          throw error;
        }
      })();
      if (!resolved.url.startsWith("file:")) return resolved;
      const file = fileURLToPath(resolved.url);
      if (file.split(path__default.sep).includes("node_modules")) return resolved;
      track(file);
      return { ...resolved, url: fresh(resolved.url) };
    }
  });
  const specifier = fresh(entrypoint);
  return { version: specifier, load: () => load(specifier), dispose: () => hook.deregister() };
}

export { prepareSource };
