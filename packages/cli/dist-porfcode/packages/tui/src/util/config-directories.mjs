import path__default from 'node:path';
import { stat } from 'node:fs/promises';

function configDirectories(config, cwd) {
  return [.../* @__PURE__ */ new Set([config, ...ancestors(cwd).map((directory) => path__default.join(directory, ".opencode"))])];
}
function projectConfigDirectories(project, cwd) {
  const directories = ancestors(cwd);
  return directories.slice(directories.indexOf(path__default.resolve(project))).map((directory) => path__default.join(directory, ".opencode"));
}
async function localProjectDirectory(cwd) {
  const directories = ancestors(cwd);
  const repositories = await Promise.all(
    directories.map(
      (directory) => Promise.all(
        [".git", ".hg"].map(
          (name) => stat(path__default.join(directory, name)).then(
            () => true,
            (error) => isMissingPath(error) ? false : Promise.reject(error)
          )
        )
      ).then((matches) => matches.some(Boolean))
    )
  );
  return directories.findLast((_, index) => repositories[index]) ?? path__default.resolve(cwd);
}
function isMissingPath(error) {
  if (!error || typeof error !== "object") return false;
  const code = "code" in error ? error.code : void 0;
  return code === "ENOENT" || code === "ENOTDIR";
}
function ancestors(cwd) {
  const directories = [];
  for (let current = path__default.resolve(cwd); ; current = path__default.dirname(current)) {
    directories.push(current);
    if (path__default.dirname(current) === current) break;
  }
  return directories.reverse();
}

export { configDirectories, isMissingPath, localProjectDirectory, projectConfigDirectories };
