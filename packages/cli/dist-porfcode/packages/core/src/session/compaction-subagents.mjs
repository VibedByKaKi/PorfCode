import * as SessionCompactionSubagents from "./compaction-subagents.mjs";
import { isRunSession } from '../../../schema/src/automation.mjs';
import { sessionMarker } from '../codemode/agents.mjs';
import { outstanding } from './background.mjs';
import { ID } from '../../../schema/src/session.mjs';
import { truncate, clean } from './subagent-completion.mjs';
import { fnUntraced, forEach } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { toEpochMillis } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/DateTime.mjs';
import { getOrElse } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { decodeUnknownOption, Array as ArraySchema, Struct, Literals, optionalKey, String } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const MAX_IDLE = 10;
const MAX = 20;
const MAX_TITLE_CHARS = 120;
const Entry = Struct({
  id: ID,
  agent: optionalKey(String),
  title: optionalKey(String),
  status: Literals(["running", "idle"])
});
const Entries = ArraySchema(Entry);
const decodeEntries = decodeUnknownOption(Entries);
const collect = fnUntraced(function* (store, jobs, sessionID) {
  const children = yield* store.list({ parentID: sessionID, archived: false, order: "desc" });
  if (children.length === 0) return [];
  const outstanding$1 = yield* outstanding(jobs, store, sessionID);
  const working = new Set(
    yield* forEach(
      outstanding$1,
      (item) => directChild(store, item.kind === "subagent" ? item.childSessionID : item.sessionID, sessionID)
    )
  );
  const delegated = new Set(outstanding$1.flatMap((item) => item.kind === "subagent" ? [item.childSessionID] : []));
  const entries = children.filter(
    (child) => !isRunSession(child.id) && sessionMarker(child.id, child.metadata) === void 0 || delegated.has(child.id)
  ).map((child) => {
    const title = child.title ? truncate(clean(child.title), MAX_TITLE_CHARS) : "";
    return {
      id: child.id,
      ...child.agent ? { agent: child.agent } : {},
      ...title ? { title } : {},
      status: working.has(child.id) || isBusy(child) ? "running" : "idle"
    };
  });
  const running = entries.filter((entry) => entry.status === "running");
  const idle = entries.filter((entry) => entry.status === "idle").slice(0, MAX_IDLE);
  return [...running, ...idle].slice(0, MAX);
});
const NOTE = "<subagents> lists this session's direct subagent sessions, with their status when this checkpoint was written; a subagent whose own background work is still going counts as running.";
const format = (message) => {
  const entries = getOrElse(decodeEntries(message.metadata?.subagents), () => []);
  if (entries.length === 0) return "";
  return ["<subagents>", ...entries.map(formatEntry), "</subagents>"].join("\n");
};
const directChild = fnUntraced(function* (store, from, root) {
  const seen = /* @__PURE__ */ new Set();
  let current = from;
  while (current !== root && !seen.has(current)) {
    seen.add(current);
    const parentID = (yield* store.get(current))?.parentID;
    if (parentID === root) return current;
    if (parentID === void 0) return void 0;
    current = parentID;
  }
  return void 0;
});
const isBusy = (session) => session.time.busy !== void 0 && (session.time.idle === void 0 || toEpochMillis(session.time.busy) > toEpochMillis(session.time.idle));
const formatEntry = (entry) => {
  const details = [entry.agent, entry.status].filter(Boolean).join(", ");
  const head = `- ${entry.id} (${details})`;
  return entry.title ? `${head}: ${entry.title}` : head;
};

export { MAX, MAX_IDLE, NOTE, collect, format };
