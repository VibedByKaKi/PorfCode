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

export { parseTodos, todoMarker };
