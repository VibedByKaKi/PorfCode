import * as Heap from "./heap.mjs";
import { Service } from '../../util/src/global.mjs';
import { write } from '../../util/src/heap-snapshot.mjs';
import { gen, acquireRelease, andThen, catchCause, logError, forever, forkScoped, sync } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { dropping, take, offerUnsafe } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Queue.mjs';

const listen = gen(function* () {
  const global$1 = yield* Service;
  if (process.platform === "win32") return;
  const signals = yield* dropping(1);
  yield* acquireRelease(
    sync(() => {
      const handler = () => offerUnsafe(signals, void 0);
      process.on("SIGUSR1", handler);
      return handler;
    }),
    (handler) => sync(() => process.off("SIGUSR1", handler))
  );
  yield* take(signals).pipe(
    andThen(
      write(global$1.log).pipe(
        catchCause((cause) => logError("failed to write heap snapshot", { cause }))
      )
    ),
    forever,
    forkScoped({ startImmediately: true })
  );
});

export { listen };
