import { existsSync, realpathSync } from 'node:fs';
import path__default from 'path';
import { lazy } from './lazy.mjs';
import { which } from './which.mjs';

const darwinShim = "/usr/bin/git";
const xcodeSelectLink = "/var/db/xcode_select_link";
const defaultDeveloperDirs = [
  "/Applications/Xcode.app/Contents/Developer",
  "/Library/Developer/CommandLineTools"
];
function readXcodeSelectLink(link) {
  if (!existsSync(link)) return null;
  try {
    return realpathSync(link);
  } catch {
    return null;
  }
}
function darwinDeveloperDirs(developerDir = process.env.DEVELOPER_DIR?.trim(), readLink = readXcodeSelectLink) {
  if (developerDir) return [developerDir];
  const selected = readLink(xcodeSelectLink);
  return selected ? [selected, ...defaultDeveloperDirs] : defaultDeveloperDirs;
}
function resolveGitExecutable(platform, resolved, options) {
  if (platform === "win32") return resolved ? path__default.resolve(resolved) : "git";
  if (platform !== "darwin" || !resolved) return "git";
  const full = path__default.posix.resolve(resolved);
  if (full !== darwinShim) return full;
  const exists = existsSync;
  const dirs = options?.developerDirs ?? darwinDeveloperDirs();
  return dirs.filter((dir) => Boolean(dir) && path__default.posix.isAbsolute(dir)).map((dir) => path__default.posix.join(dir, "usr/bin/git")).find((candidate) => candidate !== darwinShim && exists(candidate)) ?? "git";
}
const gitExecutable = lazy(
  () => resolveGitExecutable(
    process.platform,
    process.platform === "win32" || process.platform === "darwin" ? which("git") : null
  )
);

export { darwinDeveloperDirs, gitExecutable, resolveGitExecutable };
