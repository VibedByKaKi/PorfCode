import './schema/messages.mjs';

const effortUpdate = (message) => {
  if (message.role !== "system" || message.content.length !== 1) return void 0;
  const part = message.content[0];
  return part.type === "effort" ? part : void 0;
};
const stripEffortUpdates = (request) => {
  const messages = request.messages.filter((message) => effortUpdate(message) === void 0);
  return messages.length === request.messages.length ? request : { ...request, messages };
};
const applyEffortUpdates = (request) => request.model.route.supportsEffortUpdates?.(request) ? request : stripEffortUpdates(request);
const resolveEffortUpdates = (request, current) => {
  const updates = request.messages.flatMap((message) => effortUpdate(message) ?? []);
  if (updates.length === 0) return { request, effort: current };
  if (updates.at(-1)?.effort !== current) return { request: stripEffortUpdates(request), effort: current };
  return { request, effort: updates[0]?.previous };
};

export { applyEffortUpdates, effortUpdate, resolveEffortUpdates, stripEffortUpdates };
