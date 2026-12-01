import { readdir, readFile } from 'node:fs/promises';
import path__default from 'node:path';

async function discoverThemes(directories) {
  const result = {};
  for (const directory of directories) {
    const themeDirectory = path__default.join(directory, "themes");
    const entries = await readdir(themeDirectory, { withFileTypes: true }).catch((error) => {
      if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") return [];
      return Promise.reject(error);
    });
    const files = entries.filter((entry) => (entry.isFile() || entry.isSymbolicLink()) && path__default.extname(entry.name) === ".json").map((entry) => path__default.join(themeDirectory, entry.name)).sort();
    for (const file of files) {
      result[path__default.basename(file, ".json")] = JSON.parse(await readFile(file, "utf8"));
    }
  }
  return result;
}

export { discoverThemes };
