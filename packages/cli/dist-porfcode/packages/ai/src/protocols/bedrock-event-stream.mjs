import * as BedrockEventStream from "./bedrock-event-stream.mjs";
import '../schema/ids.mjs';
import '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import { AIError, InvalidProviderOutputError, AIErrorReason } from '../schema/errors.mjs';
import { JsonObject, eventError, parseJson } from './shared.mjs';
import { EventStreamCodec } from '../../../../node_modules/.bun/@smithy_eventstream-codec@4.2.14/node_modules/@smithy/eventstream-codec/dist-es/EventStreamCodec.mjs';
import { toUtf8 } from '../../../../node_modules/.bun/@smithy_util-utf8@4.2.2/node_modules/@smithy/util-utf8/dist-es/toUtf8.mjs';
import { fromUtf8 } from '../../../../node_modules/.bun/@smithy_util-utf8@4.2.2/node_modules/@smithy/util-utf8/dist-es/fromUtf8.mjs';
import { map, concat, succeed, mapAccumEffect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { StructWithRest, Struct, String as String$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { gen, try as try_, mapError } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { encode } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/encoding/Base64.mjs';
import { encodeJson } from '../utils/json.mjs';
import { isRecord } from '../utils/record.mjs';

const eventCodec = new EventStreamCodec(toUtf8, fromUtf8);
const utf8 = new TextDecoder();
const initialFrameBuffer = { buffer: new Uint8Array(0), offset: 0 };
const Frame = StructWithRest(Struct({ rawBody: String$1 }), [JsonObject]);
const endOfStream = { _tag: "End" };
const appendChunk = (state, chunk) => {
  const remaining = state.buffer.length - state.offset;
  const next = new Uint8Array(remaining + chunk.length);
  next.set(state.buffer.subarray(state.offset), 0);
  next.set(chunk, remaining);
  return { buffer: next, offset: 0 };
};
const consumeFrames = (route) => (state, input) => gen(function* () {
  if (input._tag === "End") {
    const remaining = state.buffer.subarray(state.offset);
    if (remaining.length > 0)
      return yield* new AIError({
        reason: new InvalidProviderOutputError({
          route,
          classification: "incomplete-stream",
          message: `Incomplete Bedrock Converse event-stream frame: ${remaining.length} buffered bytes remain at end of stream`,
          body: encode(remaining)
        })
      });
    return [state, []];
  }
  let cursor = appendChunk(state, input.bytes);
  const out = [];
  while (cursor.buffer.length - cursor.offset >= 4) {
    const view = cursor.buffer.subarray(cursor.offset);
    const totalLength = new DataView(view.buffer, view.byteOffset, view.byteLength).getUint32(0, false);
    if (view.length < totalLength) break;
    const decoded = yield* try_({
      try: () => eventCodec.decode(view.subarray(0, totalLength)),
      catch: (error) => eventError(
        route,
        `Failed to decode Bedrock Converse event-stream frame: ${error instanceof Error ? error.message : String(error)}`,
        encode(view.subarray(0, totalLength)),
        error
      )
    });
    cursor = { buffer: cursor.buffer, offset: cursor.offset + totalLength };
    const payload = utf8.decode(decoded.body);
    const body = encodeJson({ headers: decoded.headers, body: payload });
    const messageType = decoded.headers[":message-type"]?.value;
    if (messageType === "error") {
      const code = decoded.headers[":error-code"]?.value;
      const message = decoded.headers[":error-message"]?.value;
      return yield* eventError(
        route,
        [code, message].filter((value) => typeof value === "string").join(": ") || "Bedrock Converse event-stream error",
        body
      );
    }
    const eventType = messageType === "event" ? decoded.headers[":event-type"]?.value : messageType === "exception" ? decoded.headers[":exception-type"]?.value : void 0;
    if (typeof eventType !== "string") continue;
    if (!payload) continue;
    const parsed = yield* parseJson(
      route,
      payload,
      "Failed to parse Bedrock Converse event-stream payload"
    ).pipe(
      mapError(
        (error) => new AIError({
          reason: AIErrorReason.make({ ...error.reason, message: error.message, cause: error.reason.cause, body })
        })
      )
    );
    if (!isRecord(parsed))
      return yield* eventError(route, "Failed to parse Bedrock Converse event-stream payload", body);
    const { p: _, ...event } = parsed;
    out.push({
      ...messageType === "exception" ? { exception: { type: eventType, details: event } } : { [eventType]: event },
      rawBody: body
    });
  }
  return [cursor, out];
});
const framing = (route) => ({
  id: "aws-event-stream",
  body: (frame) => frame.rawBody,
  raw: ({ rawBody: _, ...event }) => event,
  frame: (bytes) => bytes.pipe(
    map((bytes2) => ({ _tag: "Chunk", bytes: bytes2 })),
    concat(succeed(endOfStream)),
    mapAccumEffect(() => initialFrameBuffer, consumeFrames(route))
  )
});

export { Frame, framing };
