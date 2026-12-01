import * as Lifecycle from "./lifecycle.mjs";
import '../../schema/ids.mjs';
import '../../schema/options.mjs';
import '../../schema/messages.mjs';
import { LLMEvent } from '../../schema/events.mjs';
import '../../schema/errors.mjs';

const initial = () => ({ started: false, text: /* @__PURE__ */ new Set(), reasoning: /* @__PURE__ */ new Set() });
const start = (state) => state.started ? state : { ...state, started: true };
const textStart = (state, events, id, providerMetadata) => {
  if (state.text.has(id)) return state;
  const stepped = start(state);
  events.push(LLMEvent.textStart({ id, providerMetadata }));
  return { ...stepped, text: /* @__PURE__ */ new Set([...stepped.text, id]) };
};
const textDelta = (state, events, id, text, providerMetadata) => {
  const started = textStart(state, events, id);
  events.push(LLMEvent.textDelta({ id, text, providerMetadata }));
  return started;
};
const reasoningStart = (state, events, id, providerMetadata) => {
  if (state.reasoning.has(id)) return state;
  const stepped = start(state);
  events.push(LLMEvent.reasoningStart({ id, providerMetadata }));
  return { ...stepped, reasoning: /* @__PURE__ */ new Set([...stepped.reasoning, id]) };
};
const reasoningDelta = (state, events, id, text, providerMetadata) => {
  const started = reasoningStart(state, events, id, providerMetadata);
  events.push(LLMEvent.reasoningDelta({ id, text, providerMetadata }));
  return started;
};
const reasoningEnd = (state, events, id, providerMetadata, text) => {
  if (!state.reasoning.has(id)) return state;
  const stepped = start(state);
  events.push(LLMEvent.reasoningEnd({ id, text, providerMetadata }));
  const reasoning = new Set(stepped.reasoning);
  reasoning.delete(id);
  return { ...stepped, reasoning };
};
const textEnd = (state, events, id, providerMetadata, text) => {
  if (!state.text.has(id)) return state;
  const stepped = start(state);
  events.push(LLMEvent.textEnd({ id, text, providerMetadata }));
  const open = new Set(stepped.text);
  open.delete(id);
  return { ...stepped, text: open };
};
const closeOpenBlocks = (state, events) => {
  for (const id of state.reasoning) events.push(LLMEvent.reasoningEnd({ id }));
  for (const id of state.text) events.push(LLMEvent.textEnd({ id }));
  return { ...state, text: /* @__PURE__ */ new Set(), reasoning: /* @__PURE__ */ new Set() };
};
const finish = (state, events, input) => {
  const closed = closeOpenBlocks(state, events);
  events.push(LLMEvent.finish(input));
  return { ...closed, started: false };
};

export { finish, initial, reasoningDelta, reasoningEnd, reasoningStart, start, textDelta, textEnd, textStart };
