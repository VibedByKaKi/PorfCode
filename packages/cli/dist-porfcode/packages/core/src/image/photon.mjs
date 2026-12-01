import * as Photon from "./photon.mjs";
import { ResizerUnavailableError, SizeError, DecodeError } from '../image.mjs';
import { available, load, normalize } from './photon-normalize.mjs';
import { TaggedError, Defect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { succeed, fn, catchTag, logWarning, andThen, tryPromise, uninterruptibleMask, gen, flatMap, onExit, sync, map, callback, die } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { isFailure } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Exit.mjs';
import { makeUnsafe } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Semaphore.mjs';

const WORKER_IDLE_MILLIS = 1e4;
class WorkerUnavailableError extends TaggedError()(
  "Image.Photon.WorkerUnavailableError",
  { cause: Defect() }
) {
}
const spawnWorker = (url) => tryPromise({
  try: async (signal) => {
    const { Worker } = await import('node:worker_threads');
    const worker = new Worker(url ?? new URL("./photon-worker.js", import.meta.url));
    const abort = () => void worker.terminate();
    if (signal.aborted) abort();
    signal.addEventListener("abort", abort, { once: true });
    try {
      await new Promise((resolve, reject) => {
        worker.once("message", () => resolve());
        worker.once("error", reject);
        worker.once("exit", (code) => reject(new Error(`photon worker exited with code ${code}`)));
      });
    } catch (cause) {
      void worker.terminate();
      throw cause;
    }
    return worker;
  },
  catch: (cause) => new WorkerUnavailableError({ cause })
});
const request = (worker, content, limits) => callback((resume) => {
  const settle = (effect) => {
    cleanup();
    resume(effect);
  };
  const reply = (reply2) => {
    if (reply2._tag === "Done") settle(succeed(reply2.result));
  };
  const error = (error2) => settle(die(new Error(error2.message)));
  const exit = (code) => settle(die(new Error(`photon worker exited with code ${code}`)));
  const cleanup = () => {
    worker.off("message", reply).off("messageerror", error).off("error", error).off("exit", exit);
    worker.unref();
  };
  worker.on("message", reply).on("messageerror", error).on("error", error).on("exit", exit);
  worker.ref();
  worker.postMessage({ content, limits });
  return sync(cleanup);
});
function makeWith(spawn, idleMillis = WORKER_IDLE_MILLIS) {
  const permit = makeUnsafe(1);
  let current;
  let idle;
  let useWorker = true;
  let photon;
  const discard = (worker) => {
    if (current === worker) current = void 0;
    void worker.terminate();
  };
  const track = (worker) => sync(() => {
    current = worker;
    worker.unref();
    const forget = () => {
      if (current === worker) current = void 0;
    };
    worker.on("error", forget).once("exit", forget);
    return worker;
  });
  const inWorker = (content, limits) => uninterruptibleMask(
    (restore) => gen(function* () {
      clearTimeout(idle);
      const worker = current ?? (yield* restore(spawn).pipe(flatMap(track)));
      return yield* restore(request(worker, content, limits)).pipe(
        onExit(
          (exit) => sync(() => {
            if (isFailure(exit)) return discard(worker);
            idle = setTimeout(() => discard(worker), idleMillis);
            idle.unref();
          })
        )
      );
    })
  ).pipe(permit.withPermits(1));
  const inProcess = (content, limits) => tryPromise({
    try: () => photon ??= load(),
    catch: () => new ResizerUnavailableError()
  }).pipe(map((photon2) => normalize(photon2, content, limits)));
  return fn("Image.Photon.normalize")(function* (resource, content, limits) {
    if (!available) return yield* new ResizerUnavailableError();
    const result = useWorker ? yield* inWorker(content, limits).pipe(
      catchTag("Image.Photon.WorkerUnavailableError", (error) => {
        if (!useWorker) return inProcess(content, limits);
        useWorker = false;
        return logWarning("photon worker unavailable, resizing images on the main thread", {
          cause: error.cause
        }).pipe(andThen(inProcess(content, limits)));
      })
    ) : yield* inProcess(content, limits);
    switch (result._tag) {
      case "Unchanged":
        return content;
      case "Content":
        return result.content;
      case "DecodeError":
        return yield* new DecodeError({ resource });
      case "SizeError": {
        const { _tag, ...size } = result;
        return yield* new SizeError({ resource, ...size });
      }
    }
  });
}
const make = succeed(makeWith(spawnWorker()));

export { photon as Photon, WorkerUnavailableError, make, makeWith, spawnWorker };
