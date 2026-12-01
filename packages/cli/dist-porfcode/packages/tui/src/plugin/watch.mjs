import path__default from 'path';
import { existsSync } from 'fs';
import { stat, lstat, realpath } from 'fs/promises';
import { safeWatch } from '../util/watch.mjs';

function createSourceWatcher(onChange) {
  const watchers = /* @__PURE__ */ new Map();
  const watched = /* @__PURE__ */ new Map();
  const missing = /* @__PURE__ */ new Set();
  const arming = /* @__PURE__ */ new Map();
  let disposed = false;
  const notify = () => {
    if (!disposed) onChange();
  };
  const forget = (dir) => {
    watchers.get(dir)?.close();
    watchers.delete(dir);
    watched.delete(dir);
  };
  const arm = (target, retry) => {
    const active = arming.get(target);
    if (active) return active;
    const result = stat(target).then((info) => {
      if (disposed) return;
      const appeared = missing.delete(target);
      const dir = info.isDirectory() ? target : path__default.dirname(target);
      const name = info.isDirectory() ? null : path__default.basename(target);
      const existing = watched.get(dir);
      if (existing !== void 0) {
        if (name === null) watched.set(dir, null);
        else existing?.add(name);
        if (appeared) notify();
        return;
      }
      const watcher = safeWatch(dir, (_event, filename) => {
        if (!existsSync(dir)) {
          forget(dir);
          notify();
          return;
        }
        const accept = watched.get(dir);
        if (filename && accept && !accept.has(filename.toString())) return;
        notify();
      });
      if (!watcher) return;
      watched.set(dir, name === null ? null : /* @__PURE__ */ new Set([name]));
      watcher.on("error", () => {
        forget(dir);
        notify();
      });
      watchers.set(dir, watcher);
      if (appeared) notify();
    }).catch((error) => {
      if (!disposed && retry && isMissing(error)) missing.add(target);
    }).finally(() => arming.delete(target));
    arming.set(target, result);
    return result;
  };
  const add = async (target, retry) => {
    await arm(target, retry);
    await lstat(target).then((info) => {
      if (!info.isSymbolicLink()) return;
      return realpath(target).then((target2) => arm(target2, retry));
    }).catch(() => void 0);
  };
  const dispose = () => {
    disposed = true;
    clearInterval(poll);
    for (const watcher of watchers.values()) watcher.close();
    watchers.clear();
    watched.clear();
    missing.clear();
  };
  const poll = setInterval(() => missing.forEach((target) => arm(target, true)), 500);
  poll.unref();
  return {
    add: (target) => add(target, false),
    wait: (target) => add(target, true),
    dispose
  };
}
function isMissing(error) {
  if (!error || typeof error !== "object") return false;
  const code = "code" in error ? error.code : void 0;
  return code === "ENOENT" || code === "ENOTDIR";
}

export { createSourceWatcher };
