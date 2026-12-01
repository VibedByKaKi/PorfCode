import { sse } from '../route/framing.mjs';
import '../schema/ids.mjs';
import '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import '../schema/errors.mjs';
import { jsonRequestParts, sseJson } from '../route/transport/http.mjs';
import { WebSocketTransport } from '../route/transport/websocket.mjs';
import { jsonPostEffect, invalidRequest, eventError, validateWith } from './shared.mjs';
import { providerFailure } from './open-responses.mjs';
import { driver } from './open-responses-continuation.mjs';
import { gen, map, logWarning, fnUntraced } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { unwrap } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { remove } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/Headers.mjs';
import { isRecord } from '../utils/record.mjs';
import { decodeUnknownEffect, StructWithRest, Record, Unknown, String, Struct, tag } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const WebSocketResponseCreate = StructWithRest(Struct({ type: tag("response.create") }), [
  Record(String, Unknown)
]);
const decodeMessage = validateWith(decodeUnknownEffect(WebSocketResponseCreate));
const message = (body) => gen(function* () {
  if (!isRecord(body))
    return yield* invalidRequest("Open Responses WebSocket body must be a JSON object");
  const { stream: _stream, stream_options: _streamOptions, background: _background, ...request } = body;
  return yield* decodeMessage({ ...request, type: "response.create" });
});
const observer = (options) => {
  let responseID;
  let terminal = false;
  return fnUntraced(function* (_create, frame, event) {
    if (terminal)
      return yield* eventError(
        options.id,
        `${options.name} emitted ${event.type} after a terminal event`,
        frame
      );
    if (event.type === "error") {
      terminal = true;
      return {
        type: "provider-failure",
        error: providerFailure(event, `${options.name} stream error`, frame)
      };
    }
    if (event.type === "response.failed") {
      terminal = true;
      if (responseID && event.response?.id && event.response.id !== responseID)
        return yield* eventError(
          options.id,
          `${options.name} response ID changed during execution`,
          frame
        );
      return {
        type: "provider-failure",
        error: providerFailure(event, `${options.name} response failed`, frame)
      };
    }
    if (event.type === "response.created") {
      const created = event.response?.id;
      if (responseID)
        return yield* eventError(options.id, `${options.name} emitted duplicate response.created`, frame);
      if (!created)
        return yield* eventError(
          options.id,
          `${options.name} response.created is missing response.id`,
          frame
        );
      responseID = created;
      return { type: "frame", frame };
    }
    if (!event.type.startsWith("response.")) return { type: "frame", frame };
    if (!responseID)
      return yield* eventError(
        options.id,
        `${options.name} emitted ${event.type} before response.created`,
        frame
      );
    if (event.response?.id && event.response.id !== responseID)
      return yield* eventError(options.id, `${options.name} response ID changed during execution`, frame);
    if (event.type === "response.completed") {
      terminal = true;
      return { type: "completed", frame };
    }
    if (event.type === "response.incomplete") {
      terminal = true;
      return { type: "incomplete", frame };
    }
    return { type: "frame", frame };
  });
};
const transport = (options) => {
  const http = sseJson.with();
  return {
    id: http.id,
    prepare: (input) => gen(function* () {
      const parts = yield* jsonRequestParts(input);
      const headers = remove(options.headers?.(parts.headers) ?? parts.headers, "content-length");
      const channel = input.webSocket && (options.enabled?.(parts.url) ?? true) ? yield* gen(function* () {
        const request2 = yield* message(parts.jsonBody);
        return {
          url: yield* WebSocketTransport.toWebSocketUrl(options.url?.(parts.url) ?? parts.url),
          headers,
          rotateAfterMs: options.rotateAfterMs,
          driver: driver({
            id: options.id,
            name: options.name,
            request: request2,
            base: observer(options),
            continuation: options.continuation
          })
        };
      }) : void 0;
      if (input.webSocket && !channel)
        yield* logWarning(`${options.name} does not offer WebSocket for this endpoint; using HTTP`, {
          url: parts.url
        });
      const request = yield* jsonPostEffect({
        url: parts.url,
        body: parts.bodyText,
        headers: parts.headers,
        encoding: input.request.http?.encoding
      });
      return {
        http: {
          request,
          framing: sse,
          middleware: input.middleware
        },
        channel
      };
    }),
    execute: (prepared, request, runtime, executeOptions) => gen(function* () {
      if (!executeOptions?.webSocket || !prepared.channel) return yield* http.execute(prepared.http, request, runtime);
      let fallbackHttp;
      const exchange = {
        connect: {
          url: prepared.channel.url,
          headers: prepared.channel.headers,
          rotateAfterMs: prepared.channel.rotateAfterMs
        },
        fallback: () => unwrap(
          http.execute(prepared.http, request, runtime).pipe(
            map((execution2) => {
              fallbackHttp = execution2.http;
              return execution2.frames;
            })
          )
        ),
        driver: prepared.channel.driver
      };
      const execution = yield* executeOptions.webSocket.execute(exchange);
      return {
        frames: execution.frames,
        complete: execution.complete,
        get http() {
          return fallbackHttp ?? execution.http;
        }
      };
    })
  };
};
const OpenResponsesChannel = { transport };

export { OpenResponsesChannel, transport };
