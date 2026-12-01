import { Service, MAX_WS_FRAME_BYTES } from '../../../../core/src/experimental/browser-tunnel.mjs';
import { Service as Service$2 } from '../../../../core/src/location-lifecycle.mjs';
import { Service as Service$1, canonical } from '../../../../core/src/location-service-map.mjs';
import { BROWSER_TUNNEL_TICKET_HEADER, BROWSER_TUNNEL_SESSION_HEADER, BROWSER_TUNNEL_CONNECTION_HEADER, BROWSER_TUNNEL_PROTOCOL_HEADER, BROWSER_TUNNEL_PROTOCOL_VERSION } from '../../../../protocol/src/groups/experimental/browser-tunnel.mjs';
import { isWebSocketUpgrade } from '../../../../protocol/src/groups/machine.mjs';
import { ID } from '../../../../schema/src/session.mjs';
import { IncomingMessage } from 'node:http';
import { CorsConfig, isAllowedRequestOrigin } from '../../cors.mjs';
import { requestRef, locationErrors } from '../../location.mjs';
import WebSocketServer from '../../../../../_virtual/websocket-server.mjs';
import '../../../../../_virtual/stream.mjs';
import '../../../../../_virtual/extension.mjs';
import '../../../../../_virtual/permessage-deflate.mjs';
import '../../../../../_virtual/receiver.mjs';
import '../../../../../_virtual/sender.mjs';
import '../../../../../_virtual/subprotocol.mjs';
import '../../../../../_virtual/websocket.mjs';
import { gen, scope, cached, acquireRelease, callback, void as void_, timeoutOption, sync, fn, option, andThen, forkChild, scoped, provide as provide$1, orElseSucceed, succeed, fail } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { isNone, getOrUndefined } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { provide } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Scope.mjs';
import { empty } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpServerResponse.mjs';
import { toIncomingMessage } from '../../../../../node_modules/.bun/@effect_platform-node@4.1.0_cdfe17b7ee0d326d/node_modules/@effect/platform-node/dist/NodeHttpServerRequest.mjs';
import { decodeUnknownOption } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { withLoggerDisabled } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpMiddleware.mjs';

const STOPPING = "1 second";
const CLOSING = "5 seconds";
function toUint8Array(data) {
  if (data instanceof Uint8Array) return data;
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (Array.isArray(data)) {
    const buffers = data.map((part) => part instanceof Uint8Array ? part : new Uint8Array(part));
    return Buffer.concat(buffers);
  }
  return new Uint8Array();
}
function adaptWebSocket(ws) {
  return {
    get readyState() {
      return ws.readyState;
    },
    get bufferedAmount() {
      return ws.bufferedAmount;
    },
    send(data, onWritten) {
      ws.send(data, { binary: true, compress: false }, (error) => onWritten?.(error ?? void 0));
    },
    ping() {
      if (ws.readyState === ws.OPEN) ws.ping();
    },
    close(code, reason) {
      if (ws.readyState === ws.OPEN || ws.readyState === ws.CONNECTING) {
        ws.close(code, reason);
      }
    },
    terminate() {
      ws.terminate();
    },
    onMessage(listener) {
      const handler = (raw, isBinary) => {
        if (!isBinary) {
          listener(String(raw));
          return;
        }
        listener(toUint8Array(raw));
      };
      ws.on("message", handler);
      ws.resume();
      return () => {
        ws.off("message", handler);
      };
    },
    onClose(listener) {
      const handler = (code, reason) => listener(code, reason.toString("utf8"));
      ws.on("close", handler);
      return () => {
        ws.off("close", handler);
      };
    },
    onError(listener) {
      ws.on("error", listener);
      return () => {
        ws.off("error", listener);
      };
    },
    onPong(listener) {
      ws.on("pong", listener);
      return () => {
        ws.off("pong", listener);
      };
    }
  };
}
const upgradeSocket = (sockets, incoming) => acquireRelease(
  callback((resume) => {
    const refused = () => resume(fail(new Error("WebSocket upgrade closed before completion.")));
    if (incoming.socket.destroyed) return refused();
    incoming.socket.once("close", refused);
    sockets.handleUpgrade(incoming, incoming.socket, Buffer.alloc(0), (ws) => {
      incoming.socket.off("close", refused);
      incoming.socket.setNoDelay(true);
      ws.pause();
      resume(succeed(ws));
    });
  }),
  (ws) => gen(function* () {
    if (ws.readyState === ws.CLOSED) return;
    const gone = callback((resume) => {
      if (ws.readyState === ws.CLOSED) return resume(void_);
      ws.once("close", () => resume(void_));
    });
    ws.close(1001, "server closing");
    if (isNone(yield* timeoutOption(gone, CLOSING))) ws.terminate();
  })
);
const makeBrowserTunnel = gen(function* () {
  const gateway = yield* Service;
  const locations = yield* Service$1;
  const cors = yield* CorsConfig;
  const scope$1 = yield* scope;
  const server = yield* cached(
    acquireRelease(
      sync(
        () => new WebSocketServer({
          noServer: true,
          perMessageDeflate: false,
          maxPayload: MAX_WS_FRAME_BYTES
        })
      ),
      (sockets) => gen(function* () {
        sockets.clients.forEach((ws) => ws.close(1012, "server stopping"));
        const empty = callback((resume) => sockets.close(() => resume(void_)));
        if (isNone(yield* timeoutOption(empty, STOPPING))) {
          sockets.clients.forEach((ws) => ws.terminate());
        }
      })
    ).pipe(provide(scope$1))
  );
  return fn("BrowserTunnelHandler.connect")(function* (request) {
    if (!isAllowedRequestOrigin(request.headers.origin, request.headers.host, cors)) {
      return empty({ status: 403 });
    }
    const incoming = toIncomingMessage(request);
    if (!(incoming instanceof IncomingMessage) || !isWebSocketUpgrade(request)) {
      return empty({ status: 400 });
    }
    const url = new URL(request.url, "http://localhost");
    if (url.searchParams.has("ticket")) {
      return empty({ status: 403 });
    }
    const ticket = request.headers[BROWSER_TUNNEL_TICKET_HEADER]?.trim();
    if (!ticket) {
      return empty({ status: 403 });
    }
    const rawSession = request.headers[BROWSER_TUNNEL_SESSION_HEADER]?.trim() ?? url.searchParams.get("sessionID")?.trim();
    const connectionID = request.headers[BROWSER_TUNNEL_CONNECTION_HEADER]?.trim() ?? url.searchParams.get("connectionID")?.trim();
    const rawProtocol = request.headers[BROWSER_TUNNEL_PROTOCOL_HEADER]?.trim() ?? url.searchParams.get("protocol")?.trim();
    const protocol = rawProtocol ? Number(rawProtocol) : NaN;
    const sessionID = rawSession ? getOrUndefined(decodeUnknownOption(ID)(rawSession)) : void 0;
    if (!sessionID || !connectionID || protocol !== BROWSER_TUNNEL_PROTOCOL_VERSION) {
      return empty({ status: 403 });
    }
    const ref = canonical(requestRef(request));
    const binding = yield* gateway.consumeTicket({
      ticket,
      location: ref,
      sessionID,
      connectionID,
      protocol
    });
    if (!binding) {
      return empty({ status: 403 });
    }
    if (isNone(yield* option(request.upgrade))) {
      return empty({ status: 400 });
    }
    return yield* gen(function* () {
      const sockets = yield* server;
      const ws = yield* upgradeSocket(sockets, incoming);
      yield* withLoggerDisabled(void_);
      const lifecycle = yield* Service$2;
      yield* lifecycle.retain;
      yield* lifecycle.awaitShutdown.pipe(
        andThen(sync(() => ws.close(1012, "location shut down"))),
        forkChild
      );
      yield* binding.onUpgrade(adaptWebSocket(ws));
      return empty();
    }).pipe(
      scoped,
      provide$1(locations.get(ref)),
      locationErrors,
      orElseSucceed(() => empty())
    );
  });
});

export { makeBrowserTunnel };
