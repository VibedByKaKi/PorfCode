import * as SyncDecision from "./decide.mjs";
import { groups } from './fingerprint.mjs';

function decide(prompt, record) {
  const saved = record?.history ?? [];
  const groups$1 = groups(prompt, record?.interrupted ? saved : void 0);
  if (saved.length === 0) return { kind: "fresh", start: 0 };
  let matched = 0;
  while (matched < saved.length && matched < groups$1.length) {
    if (saved[matched].hash !== groups$1[matched].hash) break;
    matched++;
  }
  if (matched === 0) return { kind: "fresh", start: 0 };
  if (matched < saved.length) return { kind: "changed", start: 0 };
  while (record?.interrupted && groups$1[matched]?.role === "assistant") {
    const reply = prompt[groups$1[matched].start];
    if (reply.role !== "assistant" || reply.content.some((part) => part.type === "tool-call")) break;
    matched++;
  }
  const start = groups$1[matched]?.start ?? prompt.length;
  if (record?.interrupted && start === prompt.length) return { kind: "changed", start: 0 };
  const missed = groups$1.slice(matched);
  const kind = missed.some((group) => group.role !== "user") ? "catch-up" : "continue";
  return { kind, start };
}
function boundary(prompt, record) {
  const groups$1 = groups(prompt);
  const history = record?.history ?? [];
  const pending = /* @__PURE__ */ new Set();
  let found;
  for (let i = 0; i < groups$1.length; i++) {
    const group = groups$1[i];
    if (i === groups$1.length - 1 && group.role === "user") break;
    const checkpoint = history[i];
    if (!checkpoint || checkpoint.hash !== group.hash) break;
    for (const message of prompt.slice(group.start, group.end)) {
      if (message.role === "system") continue;
      for (const part of message.content) {
        if (part.type === "tool-call") pending.add(part.toolCallId);
        if (part.type === "tool-result") pending.delete(part.toolCallId);
      }
    }
    if (checkpoint.claudeMessageID && pending.size === 0) {
      found = { messageID: checkpoint.claudeMessageID, start: group.end, history: history.slice(0, i + 1) };
    }
  }
  return found;
}

export { boundary, decide };
