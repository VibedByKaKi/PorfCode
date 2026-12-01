import '../../schema/ids.mjs';
import '../../schema/options.mjs';
import '../../schema/messages.mjs';
import '../../schema/events.mjs';
import { AIError, AIErrorReason, TransportError } from '../../schema/errors.mjs';
import { try as try_, gen, sync, andThen, suspend, fail, acquireRelease, mapError, void as void_, map as map$1, provideService, callback, succeed } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { unbounded, shutdown, failCauseUnsafe, offerUnsafe } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Queue.mjs';
import { fromQueue, map, mapError as mapError$1, mapEffect, takeUntil } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { fail as fail$1 } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';
import { WebSocketConstructor } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/socket/Socket.mjs';

const MAX_FRAME_BYTES = 16 * 1024 * 1024;
const transportError = (message, input) => new AIError({
  reason: new TransportError({
    message,
    body: input.body,
    cause: input.cause,
    transport: "websocket",
    operation: input.operation,
    url: input.url,
    code: input.code,
    phase: input.phase,
    delivery: input.delivery
  })
});
const annotateTransportError = (error, input) => error.reason._tag === "Transport" ? new AIError({
  reason: new TransportError({
    ...error.reason,
    message: error.reason.message,
    cause: error.reason.cause,
    phase: input.phase,
    delivery: input.delivery
  })
}) : error;
const eventMessage = (event) => {
  if ("message" in event && typeof event.message === "string") return event.message;
  return event.type ?? "error";
};
const systemCode = (cause) => typeof cause === "object" && cause !== null && "code" in cause && typeof cause.code === "string" ? cause.code : void 0;
const binaryMessage = (data) => {
  if (data instanceof Uint8Array) return data;
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (ArrayBuffer.isView(data)) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  return void 0;
};
const waitOpen = (ws, input) => {
  if (ws.readyState === globalThis.WebSocket.OPEN) return void_;
  if (ws.readyState === globalThis.WebSocket.CLOSING || ws.readyState === globalThis.WebSocket.CLOSED) {
    return fail(
      transportError(`WebSocket closed before opening (state ${ws.readyState})`, {
        url: input.url,
        operation: "request",
        code: "closed",
        phase: "connect",
        delivery: "not-sent"
      })
    );
  }
  return callback((resume, signal) => {
    const cleanup = () => {
      ws.removeEventListener("open", onOpen);
      ws.removeEventListener("error", onError);
      ws.removeEventListener("close", onClose);
      signal.removeEventListener("abort", onAbort);
    };
    const onAbort = () => {
      cleanup();
      if (ws.readyState === globalThis.WebSocket.CLOSED || ws.readyState === globalThis.WebSocket.CLOSING) return;
      ws.addEventListener("error", () => {
      }, { once: true });
      ws.close(1e3);
    };
    const onOpen = () => {
      cleanup();
      resume(void_);
    };
    const onError = (event) => {
      cleanup();
      const cause = "error" in event ? event.error ?? event : event;
      resume(
        fail(
          transportError(`Failed to open WebSocket: ${eventMessage(event)}`, {
            cause,
            url: input.url,
            operation: "request",
            // Bun puts the system code (ENOTFOUND, ECONNREFUSED) on the event's error; lift it like HTTP failures do.
            code: systemCode(cause),
            phase: "connect",
            delivery: "not-sent"
          })
        )
      );
    };
    const onClose = (event) => {
      cleanup();
      resume(
        fail(
          transportError(`WebSocket closed before opening with code ${event.code}`, {
            body: event.reason,
            cause: event,
            url: input.url,
            operation: "request",
            code: String(event.code),
            phase: "connect",
            delivery: "not-sent"
          })
        )
      );
    };
    ws.addEventListener("open", onOpen, { once: true });
    ws.addEventListener("error", onError, { once: true });
    ws.addEventListener("close", onClose, { once: true });
    signal.addEventListener("abort", onAbort, { once: true });
  });
};
const toWebSocketUrl = (value) => try_({
  try: () => {
    const url = new URL(value);
    if (url.protocol === "https:") {
      url.protocol = "wss:";
      return url.toString();
    }
    if (url.protocol === "http:") {
      url.protocol = "ws:";
      return url.toString();
    }
    throw new Error(`Unsupported WebSocket URL protocol ${url.protocol}`);
  },
  catch: (error) => transportError(error instanceof Error ? error.message : "Invalid WebSocket URL", {
    cause: error,
    url: value,
    operation: "request",
    code: "invalid-url",
    phase: "prepare",
    delivery: "not-sent"
  })
});
const open = (input) => gen(function* () {
  const constructor = yield* WebSocketConstructor;
  const ws = yield* try_({
    try: () => constructor(input.url, { headers: input.headers }),
    catch: (error) => transportError(error instanceof Error ? error.message : "Failed to construct WebSocket", {
      cause: error,
      url: input.url,
      operation: "request",
      phase: "connect",
      delivery: "not-sent"
    })
  });
  return yield* fromWebSocket(ws, input);
});
const fromWebSocket = (ws, input) => gen(function* () {
  yield* waitOpen(ws, input);
  const messages = yield* unbounded();
  const oversized = (message) => typeof message === "string" ? new Blob([message]).size > MAX_FRAME_BYTES : message.byteLength > MAX_FRAME_BYTES;
  const rejectOversized = (message) => {
    if (!oversized(message)) return false;
    failCauseUnsafe(
      messages,
      fail$1(
        transportError("WebSocket message exceeds the 16 MiB limit", {
          body: typeof message === "string" ? message : new TextDecoder().decode(message),
          url: input.url,
          operation: "read",
          code: "message-too-large",
          phase: "receive"
        })
      )
    );
    if (ws.readyState === globalThis.WebSocket.OPEN) ws.close(1009, "Message too large");
    return true;
  };
  const offer = (message) => {
    if (rejectOversized(message)) return;
    offerUnsafe(messages, message);
  };
  const onMessage = (event) => {
    if (typeof event.data === "string") return offer(event.data);
    const binary = binaryMessage(event.data);
    if (binary) return offer(binary);
    failCauseUnsafe(
      messages,
      fail$1(
        transportError("Unsupported WebSocket message payload", {
          cause: event,
          url: input.url,
          operation: "read",
          code: "message",
          phase: "receive"
        })
      )
    );
  };
  const onError = (event) => {
    failCauseUnsafe(
      messages,
      fail$1(
        transportError(`WebSocket error: ${eventMessage(event)}`, {
          cause: "error" in event ? event.error ?? event : event,
          url: input.url,
          operation: "read",
          code: "message",
          phase: "receive"
        })
      )
    );
  };
  const onClose = (event) => {
    failCauseUnsafe(
      messages,
      fail$1(
        transportError(`WebSocket closed with code ${event.code}`, {
          body: event.reason,
          cause: event,
          url: input.url,
          operation: "read",
          code: String(event.code),
          phase: "close"
        })
      )
    );
  };
  const cleanup = sync(() => {
    ws.removeEventListener("message", onMessage);
    ws.removeEventListener("error", onError);
    ws.removeEventListener("close", onClose);
  }).pipe(andThen(shutdown(messages)));
  ws.addEventListener("message", onMessage);
  ws.addEventListener("error", onError);
  ws.addEventListener("close", onClose);
  return {
    sendText: (message) => suspend(() => {
      if (ws.readyState !== globalThis.WebSocket.OPEN)
        return fail(
          transportError(`WebSocket is not open (state ${ws.readyState})`, {
            url: input.url,
            operation: "write",
            phase: "send",
            delivery: "not-sent"
          })
        );
      return try_({
        try: () => ws.send(message),
        catch: (error) => transportError(error instanceof Error ? error.message : "Failed to send WebSocket message", {
          cause: error,
          url: input.url,
          operation: "write",
          phase: "send",
          delivery: "not-sent"
        })
      });
    }),
    messages: fromQueue(messages),
    close: cleanup.pipe(
      andThen(
        sync(() => {
          if (ws.readyState === globalThis.WebSocket.CLOSED || ws.readyState === globalThis.WebSocket.CLOSING) return;
          ws.close(1e3);
        })
      )
    )
  };
});
const messageText = (message, decoder) => typeof message === "string" ? message : decoder.decode(message);
const observationFrame = (observation) => {
  if (observation.type === "frame" || observation.type === "completed" || observation.type === "incomplete")
    return succeed(observation.frame);
  return fail(observation.error);
};
const observationTerminal = (observation) => observation.type !== "frame";
const makeDirect = (connector) => ({
  execute: (exchange) => gen(function* () {
    const connection = yield* acquireRelease(
      connector.open(exchange.connect).pipe(mapError((error) => annotateTransportError(error, { phase: "connect", delivery: "not-sent" }))),
      (connection2) => connection2.close
    );
    const create = yield* exchange.driver.create(void 0);
    yield* connection.sendText(create.message).pipe(
      mapError(
        (error) => new AIError({
          reason: AIErrorReason.make({
            ...error.reason,
            message: error.reason.message,
            cause: error.reason.cause,
            http: error.reason.http ?? connection.http
          })
        })
      )
    );
    const decoder = new TextDecoder();
    let observed = false;
    return {
      http: connection.http,
      frames: connection.messages.pipe(
        map((message) => {
          observed = true;
          return messageText(message, decoder);
        }),
        mapError$1(
          (error) => annotateTransportError(error, {
            phase: error.reason._tag === "Transport" && error.reason.phase === "close" ? "close" : "receive",
            delivery: observed ? "accepted" : "ambiguous"
          })
        ),
        mapEffect(
          (frame) => exchange.driver.observe(create, frame).pipe(
            mapError(
              (error) => new AIError({
                reason: AIErrorReason.make({
                  ...error.reason,
                  message: error.reason.message,
                  cause: error.reason.cause,
                  body: frame
                })
              })
            ),
            map$1(
              (observation) => "error" in observation ? {
                ...observation,
                error: new AIError({
                  reason: AIErrorReason.make({
                    ...observation.error.reason,
                    message: observation.error.reason.message,
                    cause: observation.error.reason.cause,
                    body: frame
                  })
                })
              } : observation
            )
          )
        ),
        takeUntil(observationTerminal),
        mapEffect(observationFrame),
        mapError$1(
          (error) => new AIError({
            reason: AIErrorReason.make({
              ...error.reason,
              message: error.reason.message,
              cause: error.reason.cause,
              http: error.reason.http ?? connection.http
            })
          })
        )
      ),
      complete: void_
    };
  })
});
const direct = gen(
  function* () {
    const constructor = yield* WebSocketConstructor;
    return makeDirect({
      open: (input) => open(input).pipe(provideService(WebSocketConstructor, constructor))
    });
  }
);
const WebSocketTransport = {
  direct,
  makeDirect,
  open,
  fromWebSocket,
  messageText,
  toWebSocketUrl
};

export { WebSocketTransport, direct, fromWebSocket, makeDirect, messageText, open, toWebSocketUrl };
