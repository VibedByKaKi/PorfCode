import { readdirSync, readFileSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import path__default from 'node:path';
import { Hash } from '../../util/src/hash.mjs';

function createPluginSources(watch) {
  const sources = /* @__PURE__ */ new Map();
  const cleanups = [];
  const watching = /* @__PURE__ */ new Set();
  return {
    read: async (entrypoint) => {
      await Promise.all(watching);
      const previous = sources.get(entrypoint);
      if (previous && [...previous.files].every(([file, item]) => item.digest === digest(file, item.directory)))
        return previous.loaded;
      const files = /* @__PURE__ */ new Map();
      const track = (file, directory = false) => {
        if (files.has(file)) return;
        files.set(file, { digest: digest(file, directory), directory });
        const pending = watch(file).finally(() => watching.delete(pending));
        watching.add(pending);
        void pending.catch(() => {
        });
      };
      track(fileURLToPath(entrypoint));
      const { prepareSource } = await import('./source.node.mjs');
      const prepared = await prepareSource(
        entrypoint,
        track
      );
      if (prepared.dispose) cleanups.push(prepared.dispose);
      const loaded = prepared.load().then((module) => ({ version: prepared.version, module }));
      sources.set(entrypoint, { loaded, files });
      return loaded.finally(() => Promise.all(watching));
    },
    dispose: () => {
      for (const cleanup of cleanups.splice(0)) cleanup();
      sources.clear();
    }
  };
}
function digest(file, directory) {
  try {
    return Hash.sha256(directory ? JSON.stringify(readdirSync(file).sort()) : readFileSync(file));
  } catch {
    return "missing";
  }
}
function localSource(spec, directory) {
  if (spec.startsWith("file://")) return new URL(spec);
  if (spec.startsWith("./") || spec.startsWith("../") || path__default.isAbsolute(spec))
    return pathToFileURL(path__default.resolve(directory, spec));
  return void 0;
}

export { createPluginSources, localSource };
