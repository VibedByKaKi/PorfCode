import * as OpenResponsesContinuation from "./open-responses-continuation.mjs";
import '../schema/ids.mjs';
import '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import { AIError, TransportError } from '../schema/errors.mjs';
import { eventError } from './shared.mjs';
import { decodeChannelEvent, errorDetail } from './open-responses.mjs';
import { gen, mapError, sync } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { isRecord } from '../utils/record.mjs';
import { encodeJson, Json } from '../utils/json.mjs';
import { getOrElse } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { decodeUnknownOption } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const PROTOCOL = "open-responses.websocket.v1";
const VERSION = 1;
const checkpointValue = (checkpoint) => {
  if (checkpoint?.protocol !== PROTOCOL || !isRecord(checkpoint.value)) return void 0;
  if (checkpoint.value.version !== VERSION) return void 0;
  if (typeof checkpoint.value.responseID !== "string" || checkpoint.value.responseID.trim().length === 0)
    return void 0;
  if (!isRecord(checkpoint.value.request) || !Array.isArray(checkpoint.value.output)) return void 0;
  return {
    version: VERSION,
    responseID: checkpoint.value.responseID,
    request: checkpoint.value.request,
    output: checkpoint.value.output
  };
};
const canonical = (value) => {
  if (value === void 0) return "undefined";
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (!isRecord(value)) return encodeJson(value);
  return `{${Object.keys(value).filter((key) => value[key] !== void 0).sort().map((key) => `${encodeJson(key)}:${canonical(value[key])}`).join(",")}}`;
};
const json = (value) => {
  if (typeof value !== "string") return value;
  return getOrElse(decodeUnknownOption(Json)(value), () => value);
};
const comparable = (value) => {
  if (!isRecord(value)) return value;
  if (value.type === "message" && value.role === "assistant")
    return {
      role: "assistant",
      // Annotations and logprobs describe the response, not the text replayed in model input.
      content: Array.isArray(value.content) ? value.content.map(
        (part) => isRecord(part) && part.type === "output_text" ? { type: part.type, text: part.text } : part
      ) : value.content,
      ...value.phase === void 0 ? {} : { phase: value.phase }
    };
  if (value.type === "function_call")
    return {
      type: value.type,
      call_id: value.call_id,
      name: value.name,
      arguments: json(value.arguments)
    };
  if (value.type === "custom_tool_call")
    return { type: value.type, call_id: value.call_id, name: value.name, input: value.input };
  if (value.type === "reasoning")
    return {
      type: value.type,
      summary: value.summary,
      encrypted_content: value.encrypted_content
    };
  return value;
};
const invariant = (request) => {
  const { type: _type, input: _input, previous_response_id: _previousResponseID, ...rest } = request;
  return rest;
};
const incremental = (request, checkpoint) => {
  const input = request.input;
  const previousInput = checkpoint.request.input;
  if (!Array.isArray(input) || !Array.isArray(previousInput)) return void 0;
  if (canonical(invariant(request)) !== canonical(invariant(checkpoint.request))) return void 0;
  const baseline = [...previousInput, ...checkpoint.output];
  if (input.length <= baseline.length) return void 0;
  if (!baseline.every((item, index) => canonical(comparable(item)) === canonical(comparable(input[index]))))
    return void 0;
  return input.slice(baseline.length);
};
const code = (event) => errorDetail(event).code;
const rejected = (observation, recovery) => ({
  type: "rejected",
  recovery,
  error: new AIError({
    reason: new TransportError({
      message: observation.error.message,
      body: observation.error.reason.body,
      http: observation.error.reason.http,
      cause: observation.error.reason.cause,
      transport: "websocket",
      operation: "read",
      phase: "receive",
      delivery: "rejected",
      recovery
    })
  })
});
const driver = (input) => {
  const { previous_response_id: _previousResponseID, ...request } = input.request;
  const shape = input.continuation ?? ((fields) => fields);
  let output = [];
  return {
    create: (checkpoint) => sync(() => {
      output = [];
      const previous = checkpointValue(checkpoint);
      const fields = previous ? shape(request) : void 0;
      const delta = previous && fields ? incremental(request, previous) : void 0;
      if (!previous || !fields || !delta)
        return { message: encodeJson(request), mode: "full" };
      return {
        message: encodeJson({ ...fields, input: delta, previous_response_id: previous.responseID }),
        mode: "incremental"
      };
    }),
    observe: (create, frame) => gen(function* () {
      const event = yield* decodeChannelEvent(frame).pipe(
        mapError(
          (cause) => eventError(input.id, `Invalid ${input.name} WebSocket event`, frame, cause)
        )
      );
      const observation = yield* input.base(create, frame, event);
      if (event.type === "response.output_item.done" && event.item) output.push(event.item);
      if (observation.type === "provider-failure") {
        const rejection = code(event);
        if (rejection === "previous_response_not_found") return rejected(observation, "retry-full");
        if (rejection === "websocket_connection_limit_reached") return rejected(observation, "rotate-and-retry-full");
        if (create.mode === "incremental" && observation.error.reason._tag === "InvalidRequest" && observation.error.reason.classification === void 0)
          return rejected(observation, "retry-full");
      }
      if (observation.type !== "completed") return observation;
      if (Array.isArray(request.input) && request.input.some((item) => isRecord(item) && item.type === "compaction_trigger"))
        return observation;
      const responseID = event.response?.id;
      if (!responseID || responseID.trim().length === 0) return observation;
      return {
        ...observation,
        checkpoint: {
          protocol: PROTOCOL,
          value: {
            version: VERSION,
            responseID,
            request,
            // Completion can re-encrypt reasoning. Callers replay the item already emitted by output_item.done.
            output: event.response?.output?.length ? event.response.output.map(
              (item) => item.type === "reasoning" && item.id !== void 0 ? output.find((done) => done.type === item.type && done.id === item.id) ?? item : item
            ) : output.slice()
          }
        }
      };
    })
  };
};

export { driver };
