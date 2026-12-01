import * as BrowserTunnel from "./tunnel.mjs";
import { resolveAndConnect } from './egress-policy.mjs';
import { TUNNEL_CHUNK_BYTES } from './rpc.mjs';
import { writeError, socketError, readError, openError, isOpen, transition, initial } from './tunnel-machine.mjs';
import { sync, fn, fail, callback, void as void_, onExit, ensuring, gen, promise, try as try_, timeoutOrElse, onError, tryPromise, succeed } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { isSuccess, hasInterrupts } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Exit.mjs';

function make(policy) {
  let state = initial();
  const sockets = /* @__PURE__ */ new Map();
  const connecting = /* @__PURE__ */ new Map();
  const dispatch = (event) => {
    const next = transition(state, event);
    state = next.state;
    next.effects.forEach((effect) => {
      connecting.get(effect.id)?.abort();
      connecting.delete(effect.id);
      sockets.get(effect.id)?.destroy();
      sockets.delete(effect.id);
    });
  };
  return {
    open: fn("BrowserTunnel.open")(function* (target) {
      const rejected = openError(state);
      if (rejected) return yield* fail(rejected);
      const id = crypto.randomUUID();
      dispatch({ type: "open.started", id });
      if (!policy) {
        return yield* gen(function* () {
          const { createConnection } = yield* promise(() => import('node:net'));
          const socket = yield* try_({
            try: () => createConnection({ ...target, allowHalfOpen: true }),
            catch: (cause) => cause instanceof Error ? cause : new Error(String(cause))
          });
          sockets.set(id, socket);
          socket.on("error", (error) => dispatch({ type: "socket.errored", id, error }));
          socket.once("close", () => dispatch({ type: "socket.closed", id }));
          yield* callback((resume) => {
            const connected = () => {
              cleanup();
              socket.setNoDelay(true);
              resume(void_);
            };
            const failed = (error) => {
              cleanup();
              resume(fail(error));
            };
            const closed = () => failed(new Error("Browser tunnel closed while connecting."));
            const cleanup = () => {
              socket.off("connect", connected);
              socket.off("error", failed);
              socket.off("close", closed);
            };
            socket.once("connect", connected);
            socket.once("error", failed);
            socket.once("close", closed);
            if (socket.destroyed) closed();
            if (!socket.destroyed && !socket.connecting) connected();
            return sync(cleanup);
          }).pipe(
            timeoutOrElse({
              duration: "10 seconds",
              orElse: () => fail(new Error("Browser tunnel target connection timed out."))
            })
          );
          dispatch({ type: "open.connected", id });
          if (!isOpen(state, id)) return yield* fail(new Error("Browser attachment is closed."));
          return id;
        }).pipe(onError(() => sync(() => dispatch({ type: "open.failed", id }))));
      }
      const abort = new AbortController();
      connecting.set(id, abort);
      return yield* gen(function* () {
        const socket = yield* tryPromise({
          try: (signal) => resolveAndConnect(target, policy, {
            signal: AbortSignal.any([abort.signal, signal]),
            timeoutMs: 1e4
          }),
          catch: (cause) => cause instanceof Error ? cause : new Error(String(cause))
        });
        connecting.delete(id);
        sockets.set(id, socket);
        socket.on("error", (error) => dispatch({ type: "socket.errored", id, error }));
        socket.once("close", () => dispatch({ type: "socket.closed", id }));
        dispatch({ type: "open.connected", id });
        if (!isOpen(state, id)) {
          socket.destroy();
          sockets.delete(id);
          return yield* fail(new Error("Browser attachment is closed."));
        }
        return id;
      }).pipe(
        onError(
          () => sync(() => {
            connecting.delete(id);
            dispatch({ type: "open.failed", id });
          })
        )
      );
    }),
    read: fn("BrowserTunnel.read")(function* (id) {
      const socket = sockets.get(id);
      const rejected = readError(state, id);
      if (rejected || !socket) return yield* fail(rejected ?? new Error("Browser tunnel is closed or unknown."));
      dispatch({ type: "read.started", id });
      let outcome = "interrupted";
      return yield* callback((resume) => {
        const done = (value, result) => {
          cleanup();
          outcome = result;
          resume(value);
        };
        const pull = () => {
          const error = socketError(state, id);
          if (error) return done(fail(error), "error");
          const size = Math.min(socket.readableLength, TUNNEL_CHUNK_BYTES);
          if (size > 0) {
            const data = socket.read(size);
            return done(succeed({ data, eof: false }), "chunk");
          }
          if (socket.readableEnded || socket.destroyed) done(succeed({ data: new Uint8Array(), eof: true }), "eof");
        };
        const cleanup = () => {
          socket.off("readable", pull);
          socket.off("end", pull);
          socket.off("error", pull);
          socket.off("close", pull);
        };
        socket.on("readable", pull);
        socket.on("end", pull);
        socket.on("error", pull);
        socket.on("close", pull);
        pull();
        return sync(cleanup);
      }).pipe(
        ensuring(
          sync(() => dispatch({ type: "read.settled", id, outcome, socketClosed: socket.destroyed }))
        )
      );
    }),
    write: fn("BrowserTunnel.write")(function* (id, data, end = false) {
      const socket = sockets.get(id);
      const rejected = writeError(state, id);
      if (rejected || !socket || socket.destroyed || socket.writableEnded)
        return yield* fail(rejected ?? new Error("Browser tunnel is not writable."));
      dispatch({ type: "write.started", id });
      yield* callback((resume) => {
        const done = (error) => {
          cleanup();
          resume(error ? fail(error) : void_);
        };
        const failed = (error) => done(error);
        const closed = () => done(socketError(state, id) ?? new Error("Browser tunnel closed while writing."));
        const cleanup = () => {
          socket.off("error", failed);
          socket.off("close", closed);
        };
        socket.once("error", failed);
        socket.once("close", closed);
        if (end) socket.end(data, done);
        if (!end) socket.write(data, done);
        return sync(cleanup);
      }).pipe(
        onExit(
          (exit) => sync(
            () => dispatch({
              type: "write.settled",
              id,
              end,
              outcome: isSuccess(exit) ? "ok" : hasInterrupts(exit) ? "interrupted" : "error",
              socketClosed: socket.destroyed
            })
          )
        )
      );
    }),
    close: (id) => sync(() => dispatch({ type: "tunnel.closed", id })),
    dispose() {
      dispatch({ type: "disposed" });
    }
  };
}

export { make };
