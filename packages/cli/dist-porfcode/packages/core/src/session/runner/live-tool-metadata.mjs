import * as LiveToolMetadata from "./live-tool-metadata.mjs";
const live = /* @__PURE__ */ new Map();
function set(messageID, callID, metadata) {
  const calls = live.get(messageID) ?? /* @__PURE__ */ new Map();
  calls.set(callID, metadata);
  live.set(messageID, calls);
}
function clear(messageID, callID) {
  if (callID === void 0) return void live.delete(messageID);
  const calls = live.get(messageID);
  if (!calls) return;
  calls.delete(callID);
  if (calls.size === 0) live.delete(messageID);
}
function overlay(message) {
  if (message.type !== "assistant") return message;
  const calls = live.get(message.id);
  if (!calls) return message;
  return { ...message, content: message.content.map((part) => overlayPart(part, calls)) };
}
function overlayPart(part, calls) {
  if (part.type !== "tool" || part.state.status !== "running") return part;
  const metadata = calls.get(part.id);
  if (metadata === void 0) return part;
  return { ...part, state: { ...part.state, metadata: { ...part.state.metadata, ...metadata } } };
}

export { clear, overlay, set };
