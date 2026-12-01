import { groupEntries, splitGroups, mergeGroups } from './tree.mjs';

const defaultVerbosity = "low";
function projectEntries(entries) {
  const nodes = groupEntries(entries, (item) => item.path ?? []);
  return nodes.map((node, index) => {
    if (node.type === "entry") return node.entry.entry;
    const next = nodes[index + 1];
    const completed = next !== void 0 && (next.type === "group" || next.entry.closesPrevious !== false) || node.kind === "reasoning" && node.children.every(
      (child) => child.type === "entry" && child.entry.part?.type === "reasoning" && child.entry.part.time?.completed !== void 0
    );
    return sessionGroup({ ...node, children: node.children.map(unwrap) }, completed);
  });
}
function sessionGroup(node, completed) {
  if (node.kind === "exploration" || node.kind === "activity")
    return { ...node, kind: node.kind, pending: [], completed };
  return { ...node, kind: node.kind, completed };
}
function unwrap(node) {
  if (node.type === "entry") return { ...node, entry: node.entry.entry };
  return { ...node, children: node.children.map(unwrap) };
}
const explorationTools = /* @__PURE__ */ new Set(["read", "glob", "grep", "webfetch", "websearch"]);
function partPath(part, verbosity) {
  if (part.type === "tool" && part.name.toLowerCase() === "question") return [];
  const activity = verbosity === "low" && part.type !== "text" ? ["activity"] : [];
  if (part.type === "reasoning") return [...activity, "reasoning"];
  if (part.type === "tool" && explorationTools.has(part.name.toLowerCase())) return [...activity, "exploration"];
  return activity;
}
function messagePath(message, verbosity) {
  if (instructionPaths(message).length === 0) return [];
  return verbosity === "low" ? ["activity", "instructions"] : ["instructions"];
}
function instructionPaths(message) {
  if (message?.type !== "synthetic") return [];
  const instruction = message.metadata?.instruction;
  if (typeof instruction !== "object" || instruction === null || Array.isArray(instruction)) return [];
  return Array.isArray(instruction.paths) ? instruction.paths.filter((path) => typeof path === "string") : [];
}
function append(rows, ref, part, index = rows.length, verbosity = defaultVerbosity) {
  const [node] = groupEntries([{ type: "part", ref }], () => partPath(part, verbosity));
  if (node.type === "entry") {
    completePrevious(rows, index);
    rows.splice(index, 0, node.entry);
    return;
  }
  const previous = rows[index - 1];
  if (previous?.type === "group" && previous.kind === node.kind) {
    const pending = previous.kind === "exploration" ? previous.pending.length : 0;
    const [left, right] = splitGroups([previous], previous.size - pending);
    const [merged] = mergeGroups(mergeGroups(left, [node]), right);
    if (merged.type !== "group") throw new Error("Expected merged session group");
    previous.children = merged.children;
    previous.size = merged.size;
    if (part.type === "reasoning") previous.completed &&= part.time?.completed !== void 0;
    return;
  }
  completePrevious(rows, index);
  rows.splice(
    index,
    0,
    sessionGroup(node, node.kind === "reasoning" && part.type === "reasoning" && part.time?.completed !== void 0)
  );
}
function completePrevious(rows, index = rows.length) {
  const previous = rows[index - 1];
  if (previous?.type === "group") previous.completed = true;
}
function groupRefs(row, includePending = false) {
  const pending = !includePending && (row.kind === "exploration" || row.kind === "activity") ? row.pending : [];
  const visit = (nodes) => nodes.flatMap((node) => {
    if (node.type === "group") return visit(node.children);
    if (node.entry.type !== "part") return [];
    const ref = node.entry.ref;
    if (pending.some((item) => item.messageID === ref.messageID && item.partID === ref.partID)) return [];
    return [ref];
  });
  return visit(row.children);
}
function partitionPending(rows, pending) {
  rows.forEach((row) => {
    if (row.type !== "group" || row.kind !== "exploration" && row.kind !== "activity") return;
    if (row.kind === "exploration") {
      const blocked = (node) => node.type === "entry" && node.entry.type === "part" && pending.has(node.entry.ref.partID);
      row.children = [...row.children.filter((node) => !blocked(node)), ...row.children.filter(blocked)];
    }
    row.pending = groupRefs(row, true).filter((ref) => pending.has(ref.partID));
  });
}
function hasPart(rows, ref) {
  return rows.some((row) => {
    if (row.type === "part") return row.ref.messageID === ref.messageID && row.ref.partID === ref.partID;
    if (row.type !== "group") return false;
    return groupRefs(row, true).some((item) => item.messageID === ref.messageID && item.partID === ref.partID);
  });
}

export { append, completePrevious, defaultVerbosity, groupRefs, hasPart, instructionPaths, messagePath, partPath, partitionPending, projectEntries };
