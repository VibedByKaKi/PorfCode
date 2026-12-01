import { Service } from '../../../core/src/location-lifecycle.mjs';
import { fnUntraced, andThen, forkChild, gen, forEach, raceFirst, ensuring, sync, catchReason, void as void_, orDie } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { offer, take } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Queue.mjs';
import { CloseEvent } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/socket/Socket.mjs';

function runPtySocket(input) {
  const drain = gen(function* () {
    const writer = yield* input.socket.writer;
    while (true) {
      const item = yield* take(input.outbox);
      yield* writer.write(item);
      if (item instanceof CloseEvent) return;
    }
  });
  const read = gen(function* () {
    const reader = yield* input.socket.reader;
    if (input.onOpen) yield* input.onOpen;
    while (true) yield* forEach(yield* reader.pull, input.onMessage, { discard: true });
  });
  return raceFirst(drain, read).pipe(
    ensuring(sync(input.detach)),
    catchReason("SocketError", "SocketCloseError", () => void_),
    orDie
  );
}
const holdLocation = fnUntraced(function* (outbox) {
  const lifecycle = yield* Service;
  yield* lifecycle.retain;
  yield* lifecycle.awaitShutdown.pipe(
    andThen(offer(outbox, new CloseEvent(1012, "location shut down"))),
    forkChild
  );
});

export { holdLocation, runPtySocket };
