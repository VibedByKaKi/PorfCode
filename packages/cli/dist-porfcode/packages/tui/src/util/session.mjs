import '../../../schema/src/worktree.mjs';
import '../../../schema/src/session-id.mjs';
import '../../../schema/src/session-message.mjs';
import '../../../client/src/solid/pty.mjs';
import { lastAssistantWithUsage } from '../../../client/src/solid/usage.mjs';
import { number } from './locale.mjs';

function sessionFamily(sessions, sessionID) {
  const byID = new Map(sessions.map((session) => [session.id, session]));
  const current = byID.get(sessionID);
  if (!current) return [];
  const children = /* @__PURE__ */ new Map();
  sessions.forEach((session) => {
    if (!session.parentID) return;
    const group = children.get(session.parentID);
    if (group) group.push(session);
    else children.set(session.parentID, [session]);
  });
  function root(session) {
    const parent = session.parentID ? byID.get(session.parentID) : void 0;
    return parent ? root(parent) : session;
  }
  function walk(parentID, ancestors) {
    const group = children.get(parentID) ?? [];
    return group.flatMap((session, index) => {
      const last = index === group.length - 1;
      const prefix = ancestors.length === 0 ? "" : ancestors.slice(1).map((ancestor) => ancestor ? "   " : "│  ").join("") + (last ? "└─ " : "├─ ");
      return [{ session, prefix }, ...walk(session.id, [...ancestors, last])];
    });
  }
  return walk(root(current).id, []);
}
function contextUsage(messages, models, boundary) {
  const last = lastAssistantWithUsage(messages, boundary);
  if (!last) return;
  const tokens = last.tokens.input + last.tokens.output + last.tokens.reasoning + last.tokens.cache.read + last.tokens.cache.write;
  if (tokens <= 0) return;
  const model = models?.find((model2) => model2.providerID === last.model.providerID && model2.id === last.model.id);
  return {
    tokens,
    percent: model?.limit.context ? Math.round(tokens / model.limit.context * 100) : void 0
  };
}
function formatContextUsage(tokens, percent) {
  const value = number(tokens);
  return percent === void 0 ? value : `${value} (${percent}%)`;
}
function ownedJobs(jobs, sessionID, parentID) {
  return jobs.filter((job) => {
    const seen = /* @__PURE__ */ new Set();
    let current = job.kind === "subagent" ? job.childSessionID : job.sessionID;
    while (current && !seen.has(current)) {
      if (current === sessionID) return true;
      seen.add(current);
      current = parentID(current) ?? (job.kind === "subagent" && current === job.childSessionID ? job.sessionID : void 0);
    }
    return false;
  });
}
function scriptLabel(messages, job) {
  const code = messages.flatMap((message) => message.type === "assistant" ? message.content : []).flatMap(
    (part) => part.type === "tool" && part.name === "execute" && part.state.status === "completed" && part.state.metadata?.jobID === job.id && typeof part.state.input.code === "string" ? [part.state.input.code] : []
  ).at(-1);
  const line = code?.split("\n").map((item) => item.trim()).find((item) => item.length > 0);
  return line ?? job.title ?? "Script";
}

export { contextUsage, formatContextUsage, ownedJobs, scriptLabel, sessionFamily };
