import * as ResponsesCheckpoint from "./responses-checkpoint.mjs";
import { Route } from '../../route/client.mjs';
import { make as make$1 } from '../../route/protocol.mjs';
import '../../schema/ids.mjs';
import '../../schema/options.mjs';
import '../../schema/messages.mjs';
import { CompactionCheckpointResponse, LLMEvent } from '../../schema/events.mjs';
import '../../schema/errors.mjs';
import { protocol, terminal, providerFailure, mapUsage, metadataKey, normalize } from '../open-responses.mjs';
import { eventError } from '../shared.mjs';
import { fn, fnUntraced } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { runDrain } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';

const onOutputItem = fnUntraced(function* (state, input) {
  const event = normalize(state.parser, input);
  const item = event.item;
  if (!item) return state;
  const parser = event.output_index === void 0 || state.parser.outputItems[event.output_index] === item.id ? state.parser : { ...state.parser, outputItems: { ...state.parser.outputItems, [event.output_index]: item.id } };
  const next = parser === state.parser ? state : { ...state, parser };
  if (event.type === "response.output_item.added" || item.type !== "compaction") return next;
  if (event.output_index !== void 0 && Object.entries(state.parser.outputItems).some(
    ([index, id]) => id === item.id && Number(index) !== event.output_index
  ))
    return yield* eventError(parser.id, "Compaction checkpoint appeared in multiple output slots");
  if (!item.encrypted_content)
    return yield* eventError(parser.id, "Compaction output is missing its encrypted content");
  const previous = state.checkpoints[item.id];
  if (previous && previous.encrypted !== item.encrypted_content)
    return yield* eventError(parser.id, "Compaction output changed after completion");
  if (previous) return next;
  return {
    ...next,
    checkpoints: {
      ...state.checkpoints,
      [item.id]: { type: "compaction", provider: parser.provider, id: item.id, encrypted: item.encrypted_content }
    }
  };
});
const make = (body) => fn("ResponsesCheckpoint.execute")(function* (request, executor, options) {
  const source = request.model.route;
  let result;
  const event = protocol.stream.event;
  const protocol$1 = make$1({
    id: source.protocol,
    body,
    stream: {
      event,
      initial: (request2) => ({
        parser: { id: source.id, provider: request2.model.provider, outputItems: {} },
        checkpoints: {}
      }),
      terminal: terminal,
      step: fnUntraced(function* (state, event2) {
        if (event2.response?.id && state.responseID && event2.response.id !== state.responseID)
          return yield* eventError(source.id, "Compaction response ID changed during execution");
        if (event2.type === "response.created") return [{ ...state, responseID: event2.response?.id }, []];
        if (event2.type === "error" || event2.type === "response.failed")
          return yield* providerFailure(event2, "Compaction request failed");
        if (event2.type === "response.incomplete")
          return yield* eventError(source.id, "Compaction response was incomplete");
        if (event2.type === "response.output_item.added" || event2.type === "response.output_item.done")
          return [yield* onOutputItem(state, event2), []];
        if (event2.type !== "response.completed") return [state, []];
        const responseID = event2.response?.id;
        if (!responseID?.trim())
          return yield* eventError(source.id, "Compaction response is missing its response ID");
        if (event2.response?.status !== void 0 && event2.response.status !== "completed")
          return yield* eventError(source.id, "Compaction response did not complete successfully");
        let next = state;
        for (const [index, item] of (event2.response?.output ?? []).entries()) {
          next = yield* onOutputItem(next, { type: "response.output_item.done", output_index: index, item });
        }
        const checkpoints = Object.values(next.checkpoints);
        const checkpoint = checkpoints[0];
        if (checkpoints.length !== 1 || !checkpoint)
          return yield* eventError(
            source.id,
            "Compaction response must contain exactly one checkpoint"
          );
        result = new CompactionCheckpointResponse({
          checkpoint,
          responseID,
          usage: mapUsage(event2.response?.usage, metadataKey(request.model))
        });
        return [next, [LLMEvent.finish({ reason: "stop" })]];
      })
    }
  });
  const route = Route.make({
    id: source.id,
    provider: source.provider,
    providerMetadataKey: source.providerMetadataKey,
    protocol: protocol$1,
    endpoint: source.endpoint,
    auth: source.auth,
    transport: source.transport
  });
  const native = yield* body.from(request);
  const prepared = yield* route.prepareTransport(native, request, options);
  yield* route.streamPrepared(prepared, request, { http: executor }, options).pipe(runDrain);
  if (!result) return yield* eventError(source.id, "Compaction response ended without a checkpoint");
  return result;
});

export { make };
