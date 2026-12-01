import * as Frames from "./frames.mjs";
import { gen, fromResult, fail, andThen, addFinalizer, forkScoped, forever, flatMap, ignore, ensuring, suspend, onError, forEach } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { unbounded, shutdown, take, offerUnsafe } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Queue.mjs';
import { make, succeed, isDoneUnsafe, await as _await } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Deferred.mjs';
import { fromEffectRepeat, interruptWhen, ignore as ignore$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { map } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Result.mjs';

const FINAL = 0;
const MORE = 1;
const MIN_FRAME = 16;
const MAX_FRAME = 65535;
const PIECE = MAX_FRAME - MIN_FRAME - 1;
const MAX_MESSAGE = 160 * 1024 * 1024;
const continues = (frame) => frame[0] === MORE;
const read = (carrier, cipher) => gen(function* () {
  const pieces = [];
  let size = 0;
  while (true) {
    const frame = yield* fromResult(cipher.decrypt(yield* carrier.receive));
    const tag = frame[0];
    if (tag !== FINAL && (tag !== MORE || frame.length !== PIECE + 1)) return yield* fail("BadFrame");
    size += frame.length - 1;
    if (size > MAX_MESSAGE) return yield* fail("TooLong");
    pieces.push(frame.subarray(1));
    if (tag === FINAL) return pieces.length === 1 ? pieces[0] : new Uint8Array(Buffer.concat(pieces));
  }
});
const write = (carrier, cipher, message) => message.length > MAX_MESSAGE ? fail("TooLong") : forEach(
  Array.from({ length: Math.max(1, Math.ceil(message.length / PIECE)) }, (_, index) => index * PIECE),
  (offset) => {
    const last = offset + PIECE >= message.length;
    const frame = new Uint8Array(
      Buffer.concat([Uint8Array.of(last ? FINAL : MORE), message.subarray(offset, offset + PIECE)])
    );
    return flatMap(fromResult(cipher.encrypt(frame)), carrier.send);
  },
  { discard: true }
);
const open = (carrier, ciphers, codec) => gen(function* () {
  const outbox = yield* unbounded();
  const ended = yield* make();
  const end = andThen(succeed(ended, void 0), shutdown(outbox));
  yield* addFinalizer(() => end);
  yield* forkScoped(
    forever(
      flatMap(
        take(outbox),
        (message) => flatMap(codec.encode(message), (bytes) => write(carrier, ciphers.send, bytes))
      )
    ).pipe(ignore, ensuring(end))
  );
  return {
    send: (message) => {
      offerUnsafe(outbox, message);
    },
    // Checked before each read, since `interruptWhen` would start the read first and deliver a frame already waiting.
    messages: fromEffectRepeat(
      suspend(
        () => isDoneUnsafe(ended) ? fail("Ended") : flatMap(read(carrier, ciphers.receive), codec.decode)
      ).pipe(onError(() => end))
    ).pipe(interruptWhen(_await(ended)), ignore$1)
  };
});
const rekeying = (transport, interval, counted = { sent: 0, received: 0 }) => {
  let sent = counted.sent;
  let received = counted.received;
  return {
    send: {
      encrypt: (plaintext) => map(transport.send.encrypt(plaintext), (ciphertext) => {
        if (++sent % interval === 0) transport.send.rekey();
        return ciphertext;
      })
    },
    receive: {
      decrypt: (ciphertext) => map(transport.receive.decrypt(ciphertext), (plaintext) => {
        if (++received % interval === 0) transport.receive.rekey();
        return plaintext;
      })
    }
  };
};

export { MAX_FRAME, MAX_MESSAGE, MIN_FRAME, continues, open, read, rekeying, write };
