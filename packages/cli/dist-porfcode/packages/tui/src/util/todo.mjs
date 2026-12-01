import { isRecord } from './record.mjs';

const statuses = /* @__PURE__ */ new Set(["pending", "in_progress", "completed", "cancelled"]);
function parseTodos(value) {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!isRecord(item) || typeof item.content !== "string" || !item.content) return [];
    return [{ content: item.content, status: statuses.has(item.status) ? item.status : "pending" }];
  });
}
function todoMarker(status, ascii = false) {
  if (status === "completed") return ascii ? "[x]" : "[✓]";
  if (status === "in_progress") return ascii ? "[>]" : "[•]";
  if (status === "cancelled") return "[-]";
  return "[ ]";
}
function sessionTodos(messages, boundary) {
  const boundaryIndex = boundary ? messages.findIndex((message) => message.id === boundary) : -1;
  const tool = messages.slice(0, boundaryIndex === -1 ? messages.length : boundaryIndex).flatMap((message) => message.type === "assistant" ? message.content : []).findLast(
    (item) => item.type === "tool" && item.name === "todowrite" && item.state.status === "completed"
  );
  return parseTodos(tool?.state.input.todos);
}

export { parseTodos, sessionTodos, todoMarker };
