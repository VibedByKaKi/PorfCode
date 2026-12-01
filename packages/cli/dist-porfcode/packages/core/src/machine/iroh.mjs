import * as Iroh from "./iroh.mjs";
import { Service } from './identity.mjs';
import loadBinding from './iroh-binding.mjs';
import { serve as serve$1, Closed } from './link.mjs';
import { Service as Service$1 } from './machines.mjs';
import { Reference } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { fn, context, tryPromise, fail, acquireRelease, promise, forkScoped, gen, provide, ignore, sync, timeout, scoped, mapError, catchCause } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { isNone } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { makeUnsafe } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Semaphore.mjs';

const ALPN = Array.from(new TextEncoder().encode("opencode-link/1"));
const CHUNK = 64 * 1024;
const MAX_HANDSHAKES = 32;
const DEADLINE = "10 seconds";
const STALL = "60 seconds";
const CLOSE = 1008n;
const Testing = Reference("@opencode/MachineIroh/Testing", { defaultValue: () => ({ offline: false, load: loadBinding, watch: () => {
} }) });
const listen = fn("Iroh.listen")(function* (admit) {
  const testing = yield* Testing;
  const identity = yield* Service;
  const services = yield* context();
  const binding = yield* tryPromise(() => testing.load());
  if (!binding) return yield* fail(new Error("no Iroh build for this platform"));
  const builder = binding.Endpoint.builder();
  if (testing.offline) {
    builder.applyMinimal();
    builder.bindAddr("127.0.0.1:0");
  } else builder.applyN0();
  builder.secretKey(Array.from(yield* identity.seed()));
  builder.alpns([ALPN]);
  const endpoint = yield* acquireRelease(
    tryPromise(() => builder.bind()),
    (endpoint2) => promise(() => endpoint2.close())
  );
  testing.watch(endpoint);
  const handshakes = makeUnsafe(MAX_HANDSHAKES);
  yield* forkScoped(
    gen(function* () {
      while (true) {
        const incoming = yield* tryPromise(() => endpoint.acceptNext());
        if (!incoming) return;
        yield* forkScoped(serve(incoming, handshakes, admit).pipe(provide(services)));
      }
    }).pipe(ignore)
  );
  return endpoint;
});
const serve = (incoming, handshakes, admit) => gen(function* () {
  const on = yield* admit;
  if (!on) return yield* promise(() => incoming.refuse());
  const admitted = yield* handshakes.withPermitsIfAvailable(1)(
    gen(function* () {
      const connection = yield* acquireRelease(
        tryPromise(async (signal) => {
          const connection2 = await (await incoming.accept()).connect();
          if (signal.aborted) connection2.close(CLOSE, []);
          return connection2;
        }).pipe(timeout(DEADLINE)),
        (connection2) => sync(() => connection2.close(CLOSE, []))
      );
      const stream = yield* tryPromise(() => connection.acceptBi()).pipe(timeout(DEADLINE));
      return yield* serve$1({
        ...carrier(stream, () => connection.close(CLOSE, [])),
        describe: () => {
          const paths = connection.paths();
          const path = paths.find((path2) => path2.isSelected) ?? paths.toSorted((a, b) => Number(a.isRelay) - Number(b.isRelay) || a.rttMs - b.rttMs)[0];
          return {
            type: "iroh",
            ...path ? { route: { path: path.isRelay ? "relayed" : "direct", rtt: path.rttMs } } : {}
          };
        }
      });
    })
  );
  if (isNone(admitted)) return yield* promise(() => incoming.refuse());
  const machines = yield* Service$1;
  yield* machines.connect(admitted.value.machine, admitted.value.connection);
}).pipe(scoped, ignore);
const carrier = (stream, drop) => {
  let held = new Uint8Array(0);
  let offset = 0;
  let end = 0;
  const fill = (length) => gen(function* () {
    while (end - offset < length) {
      const read = new Uint8Array(yield* tryPromise(() => stream.recv.read(CHUNK)));
      if (read.length === 0) return yield* new Closed();
      if (held.length - end < read.length) {
        const next = new Uint8Array(Math.max(length, end - offset + read.length));
        next.set(held.subarray(offset, end));
        held = next;
        end -= offset;
        offset = 0;
      }
      held.set(read, end);
      end += read.length;
    }
  });
  return {
    send: (message) => {
      const framed = new Uint8Array(2 + message.length);
      new DataView(framed.buffer).setUint16(0, message.length);
      framed.set(message, 2);
      return tryPromise(() => {
        const bytes = new Array(framed.length);
        for (let i = 0; i < framed.length; i++) bytes[i] = framed[i];
        return stream.send.writeAll(bytes);
      }).pipe(
        timeout(STALL),
        catchCause(() => sync(drop))
      );
    },
    receive: gen(function* () {
      yield* fill(2);
      const length = held[offset] << 8 | held[offset + 1];
      yield* fill(2 + length);
      const message = held.slice(offset + 2, offset + 2 + length);
      offset += 2 + length;
      return message;
    }).pipe(mapError(() => new Closed()))
  };
};

export { Testing, carrier, listen };
