import { SystemMessage } from './schema/messages.mjs';
import { flattenTools } from './protocols/shared.mjs';

const toolsUpdate = (message) => message.role === "system" ? message.tools : void 0;
const addsTools = (request) => request.messages.some((message) => (toolsUpdate(message)?.add.length ?? 0) > 0);
const toolUpdateKinds = (request) => {
  const encoding = request.model.route.toolUpdates;
  return (request.model.capabilities?.tools?.updates ?? []).filter((kind) => encoding?.kinds.includes(kind));
};
const foldTools = (tools, add, remove) => {
  const added = new Map(add.map((tool) => [tool.name, tool]));
  const kept = tools.filter((tool) => !remove.includes(tool.name)).map((tool) => added.get(tool.name) ?? tool);
  const names = new Set(kept.map((tool) => tool.name));
  return [...kept, ...[...added.values()].filter((tool) => !names.has(tool.name))];
};
const planToolUpdates = (request) => plan(request, toolUpdateKinds(request));
const foldToolUpdates = (request) => plan(request, []);
const plan = (request, supported) => {
  const changes = request.messages.flatMap(
    (message, index) => message.role === "system" && message.tools !== void 0 ? [{ index, ...message.tools }] : []
  );
  if (changes.length === 0) return request;
  const encoding = request.model.route.toolUpdates;
  const declarable = (tool) => encoding?.declarable?.(tool) ?? true;
  const firstTurn = request.messages.findIndex((message) => message.role !== "system");
  const steps = changes.reduce(
    (state, change) => {
      const added = change.add.map((tool) => tool.name);
      const removed = state.tools.filter((tool) => change.remove.includes(tool.name) && !added.includes(tool.name));
      const tools = foldTools(state.tools, change.add, change.remove);
      const kinds = [
        ...removed.length > 0 || withdrawnTools(state.tools, tools).length > 0 ? ["remove"] : [],
        ...added.map((name) => state.declared.has(name) ? "replace" : "add")
      ];
      const native = firstTurn !== -1 && change.index > firstTurn && kinds.every((kind) => supported.includes(kind)) && [...change.add, ...removed].every(declarable) && (encoding?.placeable?.(request, change.index) ?? true);
      const step = {
        index: change.index,
        native,
        tools,
        changes: { add: change.add, remove: removed.map((tool) => tool.name) }
      };
      return { tools, declared: /* @__PURE__ */ new Set([...state.declared, ...added]), steps: [...state.steps, step] };
    },
    { tools: request.tools, declared: new Set(request.tools.map((tool) => tool.name)), steps: [] }
  ).steps;
  const cut = steps.findLastIndex((step) => !step.native);
  const kept = new Map(steps.slice(cut + 1).map((step) => [step.index, step.changes]));
  return {
    ...request,
    tools: cut === -1 ? request.tools : steps[cut].tools,
    messages: request.messages.flatMap((message, index) => {
      if (message.role !== "system" || message.tools === void 0) return [message];
      const tools = kept.get(index);
      if (tools !== void 0 && (tools.add.length > 0 || tools.remove.length > 0))
        return [new SystemMessage({ ...message, tools })];
      if (message.content.length === 0) return [];
      return [new SystemMessage({ id: message.id, role: "system", content: message.content })];
    })
  };
};
const withdrawnTools = (before, after) => {
  const kept = new Set(toolNames(after));
  return toolNames(before).filter((name) => !kept.has(name));
};
const toolNames = (tools) => flattenTools(tools).map((tool) => tool.name);
const mapToolUpdates = (request, f) => {
  if (!request.messages.some((message) => toolsUpdate(message) !== void 0)) return request;
  return {
    ...request,
    messages: request.messages.map(
      (message) => message.role === "system" && message.tools !== void 0 ? new SystemMessage({ ...message, tools: { ...message.tools, add: f(message.tools.add) } }) : message
    )
  };
};

export { addsTools, foldToolUpdates, foldTools, mapToolUpdates, planToolUpdates, toolUpdateKinds, toolsUpdate, withdrawnTools };
