import { existsSync, realpathSync } from 'node:fs';
import path__default from 'node:path';
import { pathToFileURL } from 'node:url';

const runtimePackages = ["effect", "@opencode/plugin"];
function resolveHostPackageRoots(from = import.meta.dir, packages = runtimePackages) {
  return packages.flatMap((pkgName) => {
    const dir = path__default.dirname(Bun.resolveSync(`${pkgName}/package.json`, from));
    return [dir, findNodeModulesDir(pkgName, from, dir)];
  });
}
function loadRuntimeModules() {
  const entries = discoverPluginRuntimeSpecifiers();
  const effectEntry = entries.get("effect");
  if (effectEntry) require(effectEntry);
  return Object.fromEntries(
    [...entries.entries()].map(([specifier, resolved]) => [specifier, createLoader(resolved)])
  );
}
function discoverPluginRuntimeSpecifiers(from = import.meta.dir, packages = runtimePackages) {
  const entries = /* @__PURE__ */ new Map();
  for (const pkgName of packages) {
    const realDir = path__default.dirname(Bun.resolveSync(`${pkgName}/package.json`, from));
    const loadDir = findNodeModulesDir(pkgName, from, realDir);
    const toLoadPath = (resolved) => loadDir === realDir ? resolved : path__default.join(loadDir, path__default.relative(realDir, resolved));
    const rootEntry = Bun.resolveSync(pkgName, from);
    const relParts = path__default.relative(realDir, rootEntry).replaceAll("\\", "/").split("/");
    const scanDir = relParts.length > 1 ? path__default.join(realDir, relParts[0]) : realDir;
    const ext = path__default.extname(rootEntry) || ".js";
    entries.set(pkgName, toLoadPath(rootEntry));
    for (const file of new Bun.Glob(`**/*${ext}`).scanSync({ cwd: scanDir })) {
      const normalized = file.replaceAll("\\", "/");
      if (normalized.startsWith("internal/") || normalized.includes("/internal/") || normalized.startsWith("source.") || normalized.startsWith("runtime") || normalized.startsWith("gui/")) {
        continue;
      }
      const base = normalized.slice(0, -ext.length);
      if (base === "index") continue;
      const candidates = base.endsWith("/index") ? [`${pkgName}/${base.slice(0, -"/index".length)}`, `${pkgName}/${base}`] : [`${pkgName}/${base}`];
      for (const specifier of candidates) {
        if (entries.has(specifier)) continue;
        try {
          entries.set(specifier, toLoadPath(Bun.resolveSync(specifier, from)));
        } catch {
        }
      }
    }
  }
  return entries;
}
function createLoader(resolved) {
  let cached;
  let pending;
  return () => {
    if (cached) return cached;
    if (pending) return pending;
    try {
      return cached = require(resolved);
    } catch {
      return pending = import(pathToFileURL(resolved).href).then(
        (mod) => cached = mod,
        (error) => {
          pending = void 0;
          throw error;
        }
      );
    }
  };
}
function findNodeModulesDir(pkgName, from, realDir) {
  if (/[/\\]node_modules[/\\]/.test(realDir)) return realDir;
  for (let dir = path__default.resolve(from); ; dir = path__default.dirname(dir)) {
    const candidate = path__default.join(dir, "node_modules", pkgName);
    if (existsSync(candidate) && realpathSync(candidate) === realDir) return candidate;
    if (path__default.dirname(dir) === dir) return realDir;
  }
}

export { createLoader, discoverPluginRuntimeSpecifiers, loadRuntimeModules, resolveHostPackageRoots };
