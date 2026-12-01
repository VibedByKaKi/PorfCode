import { stat, readdir } from 'node:fs/promises';
import path__default from 'node:path';
import { localSource } from '../../../plugin/src/source.mjs';
import { localProjectDirectory, projectConfigDirectories, isMissingPath } from '../util/config-directories.mjs';

async function localPluginDirectories(cwd, configDirectory) {
  const projectDirectory = await localProjectDirectory(cwd);
  const projectConfig = path__default.join(projectDirectory, ".opencode");
  const directories = [configDirectory, ...projectConfigDirectories(projectDirectory, cwd)];
  const exists = await Promise.all(
    directories.map(async (directory) => {
      if (directory === configDirectory || directory === projectConfig) return true;
      return await stat(directory).then(
        (info) => info.isDirectory(),
        (error) => isMissingPath(error) ? false : Promise.reject(error)
      );
    })
  );
  return directories.filter((_, index) => exists[index]).map((directory) => path__default.join(directory, "plugins"));
}
async function discoverPluginTargets(directories) {
  return (await Promise.all(
    directories.map(async (directory) => {
      const entries = await readdir(directory, { withFileTypes: true }).catch((error) => {
        if (isMissingPath(error)) return [];
        return Promise.reject(error);
      });
      return (await Promise.all(
        entries.filter((entry) => entry.isDirectory() || entry.isSymbolicLink()).sort((a, b) => a.name.localeCompare(b.name)).map(async (entry) => {
          const plugin = path__default.join(directory, entry.name);
          const isDirectory = entry.isDirectory() || await stat(plugin).then(
            (info) => info.isDirectory(),
            (error) => isMissingPath(error) ? false : Promise.reject(error)
          );
          if (!isDirectory) return void 0;
          return plugin;
        })
      )).filter((entry) => entry !== void 0);
    })
  )).flat();
}
function mergePluginTargets(targets, directory) {
  return [
    ...targets.reduce((result, target) => {
      const value = typeof target.entry === "string" ? target.entry : target.entry.package;
      return result.set(localSource(value, directory)?.href ?? value, target);
    }, /* @__PURE__ */ new Map()).values()
  ];
}

export { discoverPluginTargets, localPluginDirectories, localSource, mergePluginTargets };
