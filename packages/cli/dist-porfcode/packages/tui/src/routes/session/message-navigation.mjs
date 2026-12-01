function messageNavigationSlack(input) {
  const contentHeight = input.scrollHeight - input.currentSlack;
  return Math.max(0, Math.ceil(input.top + input.viewportHeight - contentHeight));
}
function findMessageBoundary(input) {
  const messages = new Map(input.messages.map((message) => [message.id, message]));
  const visible = input.children.flatMap((child) => {
    if (!child.id) return [];
    const message = messages.get(child.id);
    if (!message) return [];
    if (message.type === "user" && message.text.trim()) {
      const y2 = input.scrollTop + child.y - input.viewportY;
      return [{ id: child.id, y: y2, top: y2 }];
    }
    if (input.userOnly || message.type !== "assistant") return [];
    if (!message.content.some((content) => content.type === "text" && content.text.trim())) return [];
    const y = input.scrollTop + child.y - input.viewportY;
    return [{ id: child.id, y, top: Math.max(0, y - 1) }];
  }).sort((a, b) => a.y - b.y);
  const current = visible.findIndex((child) => child.id === input.currentID);
  if (current !== -1) return visible[current + (input.direction === "next" ? 1 : -1)] ?? null;
  if (input.direction === "next") return visible.find((child) => child.y > input.scrollTop) ?? null;
  return visible.findLast((child) => child.y < input.scrollTop) ?? null;
}

export { findMessageBoundary, messageNavigationSlack };
