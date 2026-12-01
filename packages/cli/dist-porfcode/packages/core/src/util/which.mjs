import whichPkg from '../../../../_virtual/index77.mjs';
import path__default from 'path';
import { lstatSync, existsSync } from 'fs';

function which(cmd, env, bin) {
  const base = process.env.PATH ?? process.env.Path ?? "";
  const full = base && bin ? base + path__default.delimiter + bin : base || bin;
  return whichPkg.sync(cmd, {
    nothrow: true,
    path: full,
    pathExt: process.env.PATHEXT ?? process.env.PathExt
  }) ?? appExecutionAlias(cmd, full);
}
function isAppExecutionAlias(file) {
  return process.platform === "win32" && lstatSync(file, { throwIfNoEntry: false })?.isSymbolicLink() === true && existsSync(file);
}
function appExecutionAlias(cmd, search) {
  if (process.platform !== "win32" || !search || path__default.win32.dirname(cmd) !== ".") return null;
  const name = path__default.win32.extname(cmd).toLowerCase() === ".exe" ? cmd : cmd + ".exe";
  return search.split(path__default.win32.delimiter).filter(Boolean).map((dir) => path__default.win32.join(dir.replace(/^"(.*)"$/, "$1"), name)).find(isAppExecutionAlias) ?? null;
}

export { isAppExecutionAlias, which };
