import * as SessionSearchBuild from "./search-build.mjs";
import { makeGlobalNode } from '../../../util/src/effect/app-node.mjs';
import { node as node$1, Service as Service$2 } from '../database/database.mjs';
import { state, ChunkLimit, fail, ensure, retry, buildChunk, isBusy } from './search-index.mjs';
import { Service as Service$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, logInfo, exit, sleep, failCause, logError, logWarning, catchCauseIf, catchCause, andThen } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { make } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Latch.mjs';
import { currentTimeMillis } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';
import { isSuccess } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Exit.mjs';
import { hasInterrupts, pretty } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';

class Service extends Service$1()("@opencode/SessionSearchBuild") {
}
const PAUSE = "5 millis";
const BUSY = "1 second";
const MAX_FAILURES = 3;
const retryOnBusy = (effect) => effect.pipe(
  catchCause(
    (cause) => isBusy(cause) ? sleep(BUSY).pipe(andThen(() => retryOnBusy(effect))) : failCause(cause)
  )
);
const layer = effect(
  Service,
  gen(function* () {
    const db = (yield* Service$2).db;
    const started = yield* make();
    const chunk = (options) => retryOnBusy(
      gen(function* () {
        const now = yield* currentTimeMillis;
        const result = yield* buildChunk(db, options);
        return { ...result, ms: (yield* currentTimeMillis) - now };
      })
    );
    const build = gen(function* () {
      const started2 = yield* currentTimeMillis;
      const stats = { chunks: 0, slowest: 0, single: 0, failures: 0 };
      yield* logInfo("session search build started");
      while (true) {
        const exit$1 = yield* chunk({ limit: stats.single > 0 ? 1 : void 0 }).pipe(exit);
        if (isSuccess(exit$1)) {
          stats.chunks++;
          stats.slowest = Math.max(stats.slowest, exit$1.value.ms);
          stats.single = Math.max(0, stats.single - 1);
          stats.failures = 0;
          if (exit$1.value.done) {
            const state$1 = yield* retryOnBusy(state(db));
            yield* logInfo("session search build finished", {
              ms: (yield* currentTimeMillis) - started2,
              chunks: stats.chunks,
              slowestChunkMs: stats.slowest,
              skipped: state$1 && "skipped" in state$1 ? state$1.skipped : 0
            });
            return "done";
          }
          yield* sleep(PAUSE);
          continue;
        }
        if (hasInterrupts(exit$1.cause)) return yield* failCause(exit$1.cause);
        if (stats.single === 0) {
          stats.single = ChunkLimit;
          continue;
        }
        stats.failures++;
        if (stats.failures >= MAX_FAILURES) {
          yield* retryOnBusy(fail(db, pretty(exit$1.cause)));
          yield* logError("session search build failed", { cause: exit$1.cause });
          return "failed";
        }
        yield* logWarning("session search skipped a row it could not index", { cause: exit$1.cause });
        yield* chunk({ limit: 1, skip: true });
      }
    });
    const run = gen(function* () {
      yield* started.await;
      const ensured = yield* retryOnBusy(ensure(db));
      if (ensured.status === "unsupported") {
        yield* logWarning("session search is not supported by this SQLite", { reason: ensured.reason });
        return;
      }
      if (ensured.status !== "ready" || ensured.state.status === "done") return;
      if (ensured.state.status === "failed") yield* retryOnBusy(retry(db));
      yield* build;
    }).pipe(
      catchCauseIf(
        (cause) => !hasInterrupts(cause),
        (cause) => logError("session search build stopped", { cause })
      )
    );
    return Service.of({ run, start: started.open });
  })
);
const node = makeGlobalNode({
  service: Service,
  layer,
  deps: [node$1]
});

export { Service, layer, node };
