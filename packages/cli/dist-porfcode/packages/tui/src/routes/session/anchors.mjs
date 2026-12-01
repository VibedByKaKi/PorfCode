function anchorKey(target) {
  return target.type === "part" ? JSON.stringify(["part", target.ref.messageID, target.ref.partID]) : JSON.stringify(["group", target.groupID]);
}
function entryRef(entry) {
  if (entry.type === "part") return { messageID: entry.ref.messageID, partID: entry.ref.partID };
  if (entry.type === "message") return { messageID: entry.messageID, partID: "message" };
}
function groupID(node, level) {
  const ref = firstRef(node.children);
  return ref && JSON.stringify([ref.messageID, ref.partID, node.kind, level]);
}
function firstRef(nodes) {
  for (const node of nodes) {
    const ref = node.type === "entry" ? entryRef(node.entry) : firstRef(node.children);
    if (ref) return ref;
  }
}
function containsAnchor(node, target, level = 0) {
  if (node.type === "group") {
    if (target.type === "group" && groupID(node, level) === target.groupID) return true;
    return node.children.some(
      (child) => containsAnchor(child.type === "entry" ? child.entry : child, target, level + 1)
    );
  }
  const ref = entryRef(node);
  return target.type === "part" && ref?.messageID === target.ref.messageID && ref.partID === target.ref.partID;
}
function createTimelineAnchors() {
  const entries = /* @__PURE__ */ new Map();
  const list = () => [...entries.values()].filter((anchor) => !anchor.node.isDestroyed && anchor.node.height > 0).sort((a, b) => a.node.y - b.node.y);
  return {
    register(anchor) {
      const key = anchorKey(anchor.target);
      entries.set(key, anchor);
      return () => {
        if (entries.get(key) === anchor) entries.delete(key);
      };
    },
    get(target) {
      const anchor = entries.get(anchorKey(target));
      return anchor && !anchor.node.isDestroyed && anchor.node.height > 0 ? anchor : void 0;
    },
    forMessage(messageID) {
      return list().find((anchor) => anchor.target.type === "part" && anchor.target.ref.messageID === messageID);
    },
    messagePositions() {
      const seen = /* @__PURE__ */ new Set();
      return list().flatMap((anchor) => {
        if (anchor.target.type !== "part" || seen.has(anchor.target.ref.messageID)) return [];
        const id = anchor.target.ref.messageID;
        seen.add(id);
        return [{ id, y: anchor.node.y }];
      });
    },
    list
  };
}

export { anchorKey, containsAnchor, createTimelineAnchors, entryRef, groupID };
