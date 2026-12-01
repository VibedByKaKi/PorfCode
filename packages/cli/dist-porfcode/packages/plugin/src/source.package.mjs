import { existsSync } from 'node:fs';
import path__default from 'node:path';

function missingPackageTarget(specifier, importer) {
  if (specifier.startsWith("#")) return void 0;
  const parts = specifier.split("/");
  const name = specifier.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0];
  const start = path__default.dirname(importer);
  for (let directory = start; ; directory = path__default.dirname(directory)) {
    if (existsSync(path__default.join(directory, "package.json"))) return path__default.join(directory, "node_modules", name);
    if (path__default.dirname(directory) === directory) return path__default.join(start, "node_modules", name);
  }
}

export { missingPackageTarget };
