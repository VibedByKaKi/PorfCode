function groupEntries(entries, path) {
  const result = [];
  entries.forEach((entry) => {
    appendEntry(result, entry, path(entry));
  });
  return result;
}
function appendEntry(nodes, entry, path, depth = 0) {
  const kind = path[depth];
  if (kind === void 0) {
    nodes.push({ type: "entry", entry, size: 1 });
    return;
  }
  const previous = nodes.at(-1);
  if (previous?.type === "group" && previous.kind === kind) {
    previous.size++;
    appendEntry(previous.children, entry, path, depth + 1);
    return;
  }
  const children = [];
  appendEntry(children, entry, path, depth + 1);
  nodes.push({ type: "group", kind, children, size: 1 });
}
function mergeGroups(left, right) {
  if (!left.length) return right;
  if (!right.length) return left;
  const a = left[left.length - 1];
  const b = right[0];
  if (a.type !== "group" || b.type !== "group" || a.kind !== b.kind) return [...left, ...right];
  return [
    ...left.slice(0, -1),
    {
      type: "group",
      kind: a.kind,
      size: a.size + b.size,
      children: mergeGroups(a.children, b.children)
    },
    ...right.slice(1)
  ];
}
function splitGroups(nodes, count) {
  if (!Number.isInteger(count) || count < 0) throw new RangeError("Group split requires a non-negative integer");
  if (count === 0) return [[], nodes];
  let offset = 0;
  for (const [index, node] of nodes.entries()) {
    const end = offset + node.size;
    if (count === end) return [nodes.slice(0, index + 1), nodes.slice(index + 1)];
    if (count < end) {
      if (node.type !== "group") throw new RangeError("Cannot split inside an entry");
      const size = count - offset;
      const [left, right] = splitGroups(node.children, size);
      return [
        [...nodes.slice(0, index), { ...node, children: left, size }],
        [{ ...node, children: right, size: node.size - size }, ...nodes.slice(index + 1)]
      ];
    }
    offset = end;
  }
  throw new RangeError("Group split exceeds entry count");
}

export { groupEntries, mergeGroups, splitGroups };
