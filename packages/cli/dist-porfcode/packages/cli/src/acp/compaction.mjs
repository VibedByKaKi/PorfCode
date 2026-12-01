import * as ACPCompaction from "./compaction.mjs";
import { ID } from '../../../schema/src/session-message.mjs';

const MarkerMeta = "opencode/compaction";
const Cancelled = /* @__PURE__ */ new Set(["aborted", "compaction.interrupted"]);
function usesStandardUpdates(ctx, child) {
  return ctx.compaction && (!child || ctx.childUpdates);
}
function apply(event, tracked, standardUpdates) {
  const sessionID = event.data.sessionID;
  if (event.type === "session.compaction.started") {
    const started2 = open(event);
    return { tracked: new Map(tracked).set(sessionID, started2), updates: [update(started2, standardUpdates)] };
  }
  const current = tracked.get(sessionID);
  const remaining = new Map(tracked);
  remaining.delete(sessionID);
  if (event.type === "session.compaction.ended") {
    if (!current) return { tracked: remaining, updates: [] };
    const completed = {
      ...current,
      status: "completed",
      reason: event.data.reason,
      summary: event.data.text
    };
    return { tracked: remaining, updates: [update(completed, standardUpdates)] };
  }
  const started = current ?? open(event);
  const failed = { ...started, status: "failed", reason: event.data.reason, error: event.data.error };
  return {
    tracked: remaining,
    updates: [
      ...current || !standardUpdates ? [] : [update(started, standardUpdates)],
      update(failed, standardUpdates)
    ]
  };
}
function chunk(started, text, standardUpdates) {
  if (!started || !standardUpdates) return void 0;
  return { sessionUpdate: "compaction_summary_chunk", compactionId: started.messageId, content: { type: "text", text } };
}
function abandon(started, standardUpdates) {
  return update(
    { ...started, status: "failed", error: { type: "aborted", message: "Compaction cancelled" } },
    standardUpdates
  );
}
function replay(message, standardUpdates) {
  if (message.status === "running") return void 0;
  const base = { messageId: message.id, reason: message.reason };
  return update(
    message.status === "failed" ? { ...base, status: "failed", error: message.error } : { ...base, status: "completed", summary: message.summary },
    standardUpdates
  );
}
function open(event) {
  return {
    status: "started",
    messageId: event.data.inputID ?? ID.fromEvent(event.id),
    reason: event.data.reason
  };
}
function update(compaction, standardUpdates) {
  if (!standardUpdates) {
    const marker = {
      status: compaction.status,
      messageId: compaction.messageId,
      reason: compaction.reason,
      ...compaction.status === "failed" ? { error: compaction.error } : {}
    };
    return { sessionUpdate: "session_info_update", _meta: { [MarkerMeta]: marker } };
  }
  const compactionId = compaction.messageId;
  if (compaction.status === "started")
    return { sessionUpdate: "compaction_update", compactionId, status: "in_progress" };
  if (compaction.status === "completed") {
    const summary = compaction.summary ? [{ type: "text", text: compaction.summary }] : null;
    return { sessionUpdate: "compaction_update", compactionId, status: "completed", summary };
  }
  if (Cancelled.has(compaction.error.type))
    return { sessionUpdate: "compaction_update", compactionId, status: "cancelled", summary: null };
  return {
    sessionUpdate: "compaction_update",
    compactionId,
    status: "failed",
    summary: null,
    error: displayError(compaction.error)
  };
}
function displayError(error) {
  if (!error.message || error.type === "compaction.failed" && error.message.includes("\n")) return "Compaction failed";
  return error.message;
}

export { abandon, apply, chunk, replay, usesStandardUpdates };
