import * as ResponsesHostedTools from "./responses-hosted-tools.mjs";
import '../../schema/ids.mjs';
import '../../schema/options.mjs';
import '../../schema/messages.mjs';
import { LLMEvent } from '../../schema/events.mjs';
import '../../schema/errors.mjs';
import { terminal, protocol, normalize, step, initial, providerMetadata } from '../open-responses.mjs';
import { start } from './lifecycle.mjs';
import { fnUntraced } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const common = {
  web_search_call: { name: "web_search", input: (item) => item.action ?? {} },
  file_search_call: { name: "file_search", input: (item) => ({ queries: item.queries ?? [] }) },
  code_interpreter_call: {
    name: "code_interpreter",
    input: (item) => ({ code: item.code, container_id: item.container_id })
  },
  mcp_call: {
    name: "mcp",
    input: (item) => ({ server_label: item.server_label, name: item.name, arguments: item.arguments })
  }
};
const isItem = (item, tools) => item.type in tools;
const stream = (adapter, tools, override) => ({
  event: protocol.stream.event,
  initial: (request) => initial(request, adapter),
  step: (state, input) => {
    const event = normalize(state, input);
    const handled = override?.(state, event);
    if (handled) return handled;
    if (event.type === "response.output_item.done" && event.item && isItem(event.item, tools))
      return onDone(state, event.item, tools);
    return step(state, event);
  },
  terminal: terminal
});
const onDone = fnUntraced(function* (state, item, tools) {
  const tool = tools[item.type];
  if (!tool) return [state, []];
  const providerMetadata$1 = providerMetadata(state, { itemId: item.id });
  const events = [];
  const lifecycle = start(state.lifecycle);
  events.push(
    LLMEvent.toolCall({
      id: item.id,
      name: tool.name,
      input: tool.input(item),
      providerExecuted: true,
      providerMetadata: providerMetadata$1
    }),
    LLMEvent.toolResult({
      id: item.id,
      name: tool.name,
      result: tool.result ? yield* tool.result(item) : item.error !== void 0 && item.error !== null ? { type: "error", value: item.error } : { type: "json", value: item },
      providerExecuted: true,
      providerMetadata: providerMetadata$1
    })
  );
  return [{ ...state, lifecycle }, events];
});

export { common, isItem, onDone, stream };
