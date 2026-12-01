import * as HeapSnapshot from "./heap-snapshot.mjs";
import { mkdir, open } from 'node:fs/promises';
import path__default from 'node:path';
import { fn, tryPromise, sync, logInfo, try as try_ } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { currentTimeMillis } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';
import { makeUnsafe } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Semaphore.mjs';

const lock = makeUnsafe(1);
const write = fn("HeapSnapshot.write")(
  function* (directory) {
    const v8 = yield* tryPromise(() => import('node:v8'));
    const time = new Date(yield* currentTimeMillis).toISOString().replace(/[:.]/g, "");
    const file = path__default.join(directory, `heap-${process.pid}-${time}.heapsnapshot`);
    yield* tryPromise(async () => {
      await mkdir(directory, { recursive: true });
      const handle = await open(file, "wx", 384);
      await handle.close();
    });
    const memory = yield* sync(() => process.memoryUsage());
    yield* logInfo("writing heap snapshot", { path: file, rss: memory.rss, heapUsed: memory.heapUsed });
    yield* try_(() => v8.writeHeapSnapshot(file));
    yield* logInfo("heap snapshot written", { path: file });
    return {
      path: file,
      pid: process.pid,
      memory: {
        rss: memory.rss,
        heapTotal: memory.heapTotal,
        heapUsed: memory.heapUsed,
        external: memory.external,
        arrayBuffers: memory.arrayBuffers
      }
    };
  },
  (effect) => lock.withPermit(effect)
);

export { write };
