import * as SessionBackground from "./background.mjs";
import { fnUntraced, filter, fn } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const outstanding = fnUntraced(function* (jobs, store, sessionID, active) {
  const parents = /* @__PURE__ */ new Map();
  const owned = yield* filter(
    yield* jobs.runningBackground,
    (recovery) => descends(store, parents, recovery.kind === "subagent" ? recovery.parentSessionID : recovery.sessionID, sessionID)
  );
  const items = owned.map((recovery) => {
    if (recovery.kind === "codemode") return recovery;
    if (recovery.kind === "shell")
      return {
        kind: "shell",
        sessionID: recovery.sessionID,
        shellID: recovery.shellID,
        command: recovery.command
      };
    if (recovery.kind === "image")
      return { kind: "image", sessionID: recovery.sessionID, path: recovery.path, model: recovery.model };
    if (recovery.kind === "video") return { kind: "video", sessionID: recovery.sessionID, path: recovery.path };
    return {
      kind: "subagent",
      sessionID: recovery.parentSessionID,
      childSessionID: recovery.childSessionID,
      agent: recovery.agent,
      description: recovery.description
    };
  });
  if (!active || active.size === 0) return items;
  const children = new Set(items.flatMap((item) => item.kind === "subagent" ? [item.childSessionID] : []));
  for (const activeID of active) {
    if (activeID === sessionID || children.has(activeID)) continue;
    const tracked = jobs.get ? yield* jobs.get(activeID) : void 0;
    if (tracked?.status === "cancelled") continue;
    if (!(yield* descends(store, parents, activeID, sessionID))) continue;
    const info = yield* store.get(activeID);
    if (!info?.parentID) continue;
    items.push({
      kind: "subagent",
      sessionID: info.parentID,
      childSessionID: activeID,
      agent: info.agent ?? "subagent",
      description: info.title ?? "Subagent"
    });
  }
  return items;
});
const list = fn("SessionBackground.list")(function* (jobs, store, filter$1 = {}) {
  const items = (yield* jobs.backgroundJobs).filter(
    (item) => (filter$1.kind === void 0 || item.kind === filter$1.kind) && (filter$1.status === void 0 || item.status === filter$1.status)
  );
  if (filter$1.sessionID === void 0) return items;
  const sessionID = filter$1.sessionID;
  if (!filter$1.descendants) return items.filter((item) => item.sessionID === sessionID);
  const parents = /* @__PURE__ */ new Map();
  return yield* filter(items, (item) => descends(store, parents, item.sessionID, sessionID));
});
const descends = fnUntraced(function* (store, parents, from, ancestor) {
  const seen = /* @__PURE__ */ new Set();
  let current = from;
  while (current !== void 0 && !seen.has(current)) {
    if (current === ancestor) return true;
    seen.add(current);
    const cached = parents.get(current);
    if (cached !== void 0) {
      current = cached ?? void 0;
      continue;
    }
    const parentID = (yield* store.get(current))?.parentID;
    parents.set(current, parentID ?? null);
    current = parentID;
  }
  return false;
});

export { list, outstanding };
