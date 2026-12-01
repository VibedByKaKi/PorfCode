import * as SimulationControlServer from "./control-server.mjs";
import { JsonRpc } from '../../protocol/src/simulation.mjs';
import '../../protocol/src/simulation/terminal.mjs';
import '../../protocol/src/simulation/image.mjs';
import { gen, flatMap, matchEffect, catch as catch_, catchCause, logWarning, forkScoped, try as try_, promise, acquireRelease, tryPromise, tapError, sync, orDie, void as void_ } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { bounded, offerUnsafe } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Queue.mjs';
import { fromQueue, runForEach } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { makeRuntimePromise } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/FiberSet.mjs';

const maxOutboundBytes = 64 * 1024 * 1024;
function start(options) {
  return gen(function* () {
    const messages = yield* bounded(256);
    yield* fromQueue(messages).pipe(
      runForEach(
        (message) => options.decode(message.input).pipe(
          flatMap(
            (request) => options.handle(message.socket, request).pipe(
              matchEffect({
                onFailure: (error) => send(message.socket, JsonRpc.failure(request.id, error)),
                onSuccess: (result) => send(message.socket, JsonRpc.success(request.id, result))
              })
            )
          ),
          catch_((error) => send(message.socket, JsonRpc.failure(void 0, error))),
          catchCause((cause) => logWarning(`${options.label}: request failed`, cause))
        )
      ),
      forkScoped
    );
    const url = yield* try_({ try: () => new URL(options.endpoint), catch: (cause) => cause });
    const websocket = yield* promise(() => import('../../../node_modules/.bun/ws@8.21.0/node_modules/ws/wrapper.mjs'));
    const runPromise = yield* makeRuntimePromise();
    const endpoint = yield* acquireRelease(
      tryPromise(
        () => new Promise((resolve, reject) => {
          const server = new websocket.WebSocketServer({ host: url.hostname, port: Number(url.port) });
          const sockets = /* @__PURE__ */ new Map();
          const report = (scope, cause) => void runPromise(logWarning(`${options.label}: ${scope} error`, cause));
          const onServerError = (cause) => report("server", cause);
          const onStartupError = (cause) => {
            server.off("listening", onListening);
            server.on("error", onServerError);
            reject(cause);
          };
          const onListening = () => {
            server.off("error", onStartupError);
            server.on("error", onServerError);
            const address = server.address();
            const port = typeof address === "object" && address !== null ? address.port : Number(url.port);
            resolve({
              url: `ws://${url.hostname}:${port}`,
              close: async () => {
                const accepted = Array.from(sockets.entries());
                accepted.forEach(([connection, record]) => {
                  record.socket.data.closed = true;
                  connection.terminate();
                });
                await Promise.all([
                  new Promise((resolveClose, rejectClose) => {
                    server.close((cause) => cause ? rejectClose(cause) : resolveClose());
                    queueMicrotask(() => {
                      if (server.address() === null) resolveClose();
                    });
                  }),
                  Promise.all(accepted.map(([, record]) => record.cleanup()))
                ]);
                server.off("error", onServerError);
              }
            });
          };
          server.once("listening", onListening);
          server.once("error", onStartupError);
          server.on("connection", (connection) => {
            let pendingBytes = 0;
            let outbound = Promise.resolve();
            let cleanup;
            const socket = {
              data: options.data(),
              send: (message) => tryPromise({
                try: () => {
                  const bytes = Buffer.byteLength(message);
                  if (bytes > maxOutboundBytes || pendingBytes + bytes > maxOutboundBytes)
                    return Promise.reject(new Error(`Simulation outbound queue exceeds ${maxOutboundBytes} bytes`));
                  pendingBytes += bytes;
                  const current = outbound.then(
                    () => new Promise((resolveSend, rejectSend) => {
                      if (connection.readyState !== websocket.WebSocket.OPEN) {
                        rejectSend(new Error("Simulation control socket is not open"));
                        return;
                      }
                      connection.send(message, (cause) => cause ? rejectSend(cause) : resolveSend());
                    })
                  );
                  outbound = current.catch(() => void 0);
                  return current.finally(() => {
                    pendingBytes -= bytes;
                  });
                },
                catch: (cause) => cause instanceof Error ? cause : new Error(String(cause))
              }).pipe(
                tapError(
                  () => sync(() => {
                    connection.terminate();
                  })
                ),
                orDie
              )
            };
            const close = () => {
              socket.data.closed = true;
              cleanup ??= runPromise(options.close?.(socket) ?? void_).finally(() => sockets.delete(connection));
              return cleanup;
            };
            sockets.set(connection, { socket, cleanup: close });
            connection.on("close", () => void close());
            connection.on("error", (cause) => {
              report("socket", cause);
              connection.terminate();
            });
            connection.on("message", (message) => {
              const input = Array.isArray(message) ? Buffer.concat(message).toString() : message instanceof ArrayBuffer ? Buffer.from(message).toString() : message.toString();
              if (offerUnsafe(messages, { socket, input })) return;
              void runPromise(
                socket.send(
                  JSON.stringify(
                    JsonRpc.failure(void 0, new Error("Simulation control queue is full"))
                  )
                ).pipe(
                  catchCause(
                    (cause) => logWarning(`${options.label}: queue rejection failed`, cause)
                  )
                )
              );
            });
          });
        })
      ),
      ({ close }) => promise(close)
    );
    return { url: endpoint.url };
  });
}
function send(socket, response) {
  if (!response) return void_;
  return socket.send(JSON.stringify(response));
}

export { start };
