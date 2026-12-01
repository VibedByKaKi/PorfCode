import * as ToolStream from "./tool-stream.mjs";
import '../../schema/ids.mjs';
import '../../schema/options.mjs';
import '../../schema/messages.mjs';
import { LLMEvent } from '../../schema/events.mjs';
import { AIError } from '../../schema/errors.mjs';
import { eventError, parseToolInput } from '../shared.mjs';
import { parse } from './partial-json.mjs';
import { gen, forEach, map, catch as catch_, fail, succeed } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { getOrElse, liftThrowable } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const parsePartialInput = liftThrowable(parse);
const empty = () => ({});
const withTool = (tools, key, tool) => {
  return { ...tools, [key]: tool };
};
const withoutTool = (tools, key) => {
  const next = { ...tools };
  delete next[key];
  return next;
};
const inputStart = (tool) => LLMEvent.toolInputStart({
  id: tool.id,
  name: tool.name,
  namespace: tool.namespace,
  providerExecuted: tool.providerExecuted ? true : void 0,
  providerMetadata: tool.providerMetadata
});
const inputDelta = (tool, text) => {
  const raw = tool.input;
  let parsed;
  return {
    ...LLMEvent.toolInputDelta({
      id: tool.id,
      name: tool.name,
      namespace: tool.namespace,
      text
    }),
    get input() {
      return parsed ??= getOrElse(parsePartialInput(raw), () => ({}));
    }
  };
};
const toolCall = (route, tool, inputOverride) => {
  const raw = inputOverride ?? tool.input;
  return parseToolInput(route, tool.name, raw).pipe(
    map(
      (input) => LLMEvent.toolCall({
        id: tool.id,
        name: tool.name,
        namespace: tool.namespace,
        input,
        providerExecuted: tool.providerExecuted ? true : void 0,
        providerMetadata: tool.providerMetadata
      })
    ),
    catch_(
      (error) => tool.providerExecuted ? fail(error) : succeed(LLMEvent.toolInputError({ id: tool.id, name: tool.name, namespace: tool.namespace, raw }))
    )
  );
};
const finishEvents = (tool, event) => [
  LLMEvent.toolInputEnd({
    id: tool.id,
    name: tool.name,
    namespace: tool.namespace,
    providerMetadata: tool.providerMetadata
  }),
  event
];
const appendTool = (tools, key, tool, text) => {
  const events = [];
  if (!tools[key]) events.push(inputStart(tool));
  if (text.length > 0) events.push(inputDelta(tool, text));
  return {
    tools: withTool(tools, key, tool),
    tool,
    events
  };
};
const isError = (result) => result instanceof AIError;
const start = (tools, key, tool) => withTool(tools, key, { ...tool, input: tool.input ?? "" });
const appendOrStart = (route, tools, key, delta, missingToolMessage) => {
  const current = tools[key];
  const id = current?.id ?? delta.id;
  const name = current?.name ?? delta.name;
  if (!id || !name) return eventError(route, missingToolMessage);
  const tool = {
    id,
    name,
    namespace: current?.namespace,
    input: `${current?.input ?? ""}${delta.text}`,
    providerExecuted: current?.providerExecuted,
    providerMetadata: current?.providerMetadata ?? delta.providerMetadata
  };
  if (current && delta.text.length === 0 && current.id === id && current.name === name)
    return { tools, tool: current, events: [] };
  return appendTool(tools, key, tool, delta.text);
};
const append = (tools, key, text) => {
  const current = tools[key];
  if (!current) return void 0;
  if (text.length === 0) return { tools, tool: current, events: [] };
  return appendTool(tools, key, { ...current, input: `${current.input}${text}` }, text);
};
const appendExisting = (route, tools, key, text, missingToolMessage) => append(tools, key, text) ?? eventError(route, missingToolMessage);
const finish = (route, tools, key, input) => gen(function* () {
  const tool = tools[key];
  if (!tool) return { tools };
  return {
    tools: withoutTool(tools, key),
    events: finishEvents(tool, yield* toolCall(route, tool, input))
  };
});
const finishAll = (route, tools) => gen(function* () {
  const pending = Object.values(tools).filter(
    (tool) => tool !== void 0
  );
  return {
    tools: empty(),
    events: yield* forEach(
      pending,
      (tool) => toolCall(route, tool).pipe(map((event) => finishEvents(tool, event)))
    ).pipe(map((events) => events.flat()))
  };
});

export { append, appendExisting, appendOrStart, empty, finish, finishAll, isError, start };
