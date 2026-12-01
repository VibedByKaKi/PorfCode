import * as CpuProfile from "./cpu-profile.mjs";
import { Service } from '../../util/src/global.mjs';
import { Session } from 'node:inspector';
import path__default from 'node:path';
import { gen, acquireRelease, catchCause, logError, forever, forkScoped, acquireUseRelease, logInfo, tryPromise, sync, andThen, sleep } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { dropping, take, poll, offerUnsafe } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Queue.mjs';
import { FileSystem } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/FileSystem.mjs';

const listen = gen(function* () {
  const global$1 = yield* Service;
  if (process.platform === "win32") return;
  const signals = yield* dropping(1);
  yield* acquireRelease(
    sync(() => {
      const handler = () => offerUnsafe(signals, void 0);
      process.on("SIGPROF", handler);
      return handler;
    }),
    (handler) => sync(() => process.off("SIGPROF", handler))
  );
  yield* gen(function* () {
    yield* take(signals);
    const file = path__default.join(
      global$1.log,
      `cpu-${process.pid}-${(/* @__PURE__ */ new Date()).toISOString().replace(/[:.]/g, "")}.cpuprofile`
    );
    yield* run(file, sleep("10 seconds")).pipe(
      catchCause((cause) => logError("Failed to capture CPU profile", { path: file, cause }))
    );
    yield* poll(signals);
  }).pipe(forever, forkScoped({ startImmediately: true }));
});
function run(file, effect) {
  const target = path__default.resolve(file);
  return acquireUseRelease(
    gen(function* () {
      const fs = yield* FileSystem;
      yield* fs.makeDirectory(path__default.dirname(target), { recursive: true });
      const session = new Session();
      session.connect();
      yield* command(session, "Profiler.enable");
      yield* command(session, "Profiler.start");
      yield* logInfo("CPU profile started", { path: target });
      return session;
    }),
    () => effect,
    (session) => tryPromise(
      () => new Promise((resolve, reject) => {
        session.post("Profiler.stop", (error, result) => {
          session.disconnect();
          if (error) return reject(error);
          Bun.write(target, JSON.stringify(result.profile)).then(() => resolve(), reject);
        });
      })
    ).pipe(
      andThen(logInfo("CPU profile written", { path: target })),
      catchCause((cause) => logError("Failed to write CPU profile", { path: target, cause }))
    )
  );
}
function command(session, method) {
  return tryPromise(
    () => new Promise((resolve, reject) => {
      session.post(method, (error) => error ? reject(error) : resolve());
    })
  );
}

export { listen };
