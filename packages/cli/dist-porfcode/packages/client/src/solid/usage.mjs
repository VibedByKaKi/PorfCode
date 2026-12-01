function lastAssistantWithUsage(messages, boundary) {
  const boundaryIndex = boundary ? messages.findIndex((message) => message.id === boundary) : -1;
  if (boundary && boundaryIndex === -1) return void 0;
  const end = boundaryIndex === -1 ? messages.length : boundaryIndex;
  const compactionIndex = messages.findLastIndex(
    (message, index) => message.type === "compaction" && message.status === "completed" && index < end
  );
  return messages.findLast(
    (message, index) => message.type === "assistant" && message.tokens !== void 0 && index > compactionIndex && index < end
  );
}

export { lastAssistantWithUsage };
