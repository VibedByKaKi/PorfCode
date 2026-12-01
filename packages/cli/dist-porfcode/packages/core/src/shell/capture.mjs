import * as ShellCapture from "./capture.mjs";
import path__default from 'path';
import { createWriteStream } from 'node:fs';
import { unlink, open, stat } from 'node:fs/promises';
import { promise, succeed, acquireUseRelease, tryPromise, orElseSucceed, fnUntraced, gen, forEach, ignore, timeoutOption, asVoid, acquireRelease, sync, callback, void as void_, addFinalizer, suspend, andThen, uninterruptible, tap, catch as catch_, sleep } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { toMillis, seconds } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';
import { makeUnsafe } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Semaphore.mjs';
import { interrupt } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Fiber.mjs';

const OUTPUT_FILE_PATTERN = /^sh_[0-9a-f]{12}.*\.out$/;
const REMOTE_CHUNK_BYTES = 128 * 1024;
const REMOTE_FLUSH_DELAY = seconds(1);
const REMOTE_SWEEP_LIMIT = 100;
const REMOTE_SWEEP_TIMEOUT = seconds(10);
const remoteStoragePath = fnUntraced(function* (target, cwd, projectID, id) {
  const home = target.home ? yield* target.home.pipe(orElseSucceed(() => void 0)) : void 0;
  if (target.path === path__default.win32) {
    if (home) return path__default.win32.join(home, "AppData", "Local", "Temp", "opencode-shell", `${id}.out`);
    const root = path__default.win32.parse(cwd).root;
    return path__default.win32.join(root.length > 2 ? root : "C:\\", `opencode-shell-${projectID}`, `${id}.out`);
  }
  return home ? path__default.posix.join(home, ".cache", "opencode", "shell", `${id}.out`) : `/tmp/opencode-shell-${projectID}/${id}.out`;
});
const sweepRemoteOutputDir = (target, dir, keepNames, retention) => gen(function* () {
  const entries = yield* target.files.list(dir).pipe(orElseSucceed(() => []));
  const candidates = entries.filter((entry) => entry.type === "file" && OUTPUT_FILE_PATTERN.test(entry.name) && !keepNames.has(entry.name)).map((entry) => entry.name).toSorted((a, b) => a.localeCompare(b)).slice(0, REMOTE_SWEEP_LIMIT);
  const cutoff = Date.now() - toMillis(retention);
  yield* forEach(
    candidates,
    (name) => gen(function* () {
      const file = target.path.join(dir, name);
      const info = yield* target.files.stat(file).pipe(orElseSucceed(() => void 0));
      if (!info || info.type !== "file" || info.mtimeMs >= cutoff) return;
      yield* target.files.remove(file).pipe(ignore);
    }),
    { concurrency: 4, discard: true }
  );
}).pipe(timeoutOption(REMOTE_SWEEP_TIMEOUT), ignore, asVoid);
const localFileSize = (file) => promise(
  () => stat(file).then(
    (s) => s.size,
    () => 0
  )
);
const removeLocalFile = (file) => promise(() => unlink(file).catch(() => {
}));
const readLocalRange = (file, start, length) => length <= 0 ? succeed(Buffer.alloc(0)) : acquireUseRelease(
  tryPromise(() => open(file, "r")),
  (handle) => tryPromise(async () => {
    const buffer = Buffer.alloc(length);
    let offset = 0;
    while (offset < length) {
      const chunk = await handle.read(buffer, offset, length - offset, start + offset);
      if (chunk.bytesRead === 0) break;
      offset += chunk.bytesRead;
    }
    return buffer.subarray(0, offset);
  }),
  (handle) => promise(() => handle.close().catch(() => {
  }))
).pipe(orElseSucceed(() => Buffer.alloc(0)));
const closeStream = (stream) => promise(
  () => new Promise((resolve) => {
    if (stream.destroyed || stream.closed) return resolve();
    const done = () => {
      stream.off("close", done);
      stream.off("error", done);
      resolve();
    };
    stream.once("close", done);
    stream.once("error", done);
    if (!stream.writableEnded) stream.end();
  })
);
const createCapture = fnUntraced(function* (target, storagePath, runFork, onFirstRemoteSpill) {
  let size = 0;
  let newlines = 0;
  let outputError;
  const scan = (chunk) => {
    for (let index = chunk.indexOf(10); index !== -1; index = chunk.indexOf(10, index + 1)) newlines++;
    size += chunk.length;
  };
  if (target.local) {
    const stream = yield* acquireRelease(
      sync(() => {
        const next = createWriteStream(storagePath, { mode: 384 });
        next.on("error", (cause) => {
          outputError ??= cause.message;
        });
        return next;
      }),
      closeStream
    );
    yield* callback((resume) => {
      if (stream.pending === false || stream.destroyed || stream.closed) {
        resume(void_);
        return;
      }
      const done = () => {
        stream.off("open", done);
        stream.off("error", done);
        stream.off("close", done);
        resume(void_);
      };
      stream.once("open", done);
      stream.once("error", done);
      stream.once("close", done);
      return sync(() => {
        stream.off("open", done);
        stream.off("error", done);
        stream.off("close", done);
      });
    });
    return {
      size: () => outputError === void 0 ? succeed(size) : localFileSize(storagePath),
      newlines: () => outputError === void 0 ? newlines : void 0,
      error: () => outputError,
      read: (start, length) => readLocalRange(storagePath, start, length),
      ensureFile: () => void_,
      removeFile: () => removeLocalFile(storagePath),
      write: (chunk) => sync(() => {
        if (outputError !== void 0) return;
        stream.write(chunk);
        scan(chunk);
      }),
      finish: () => void_,
      dispose: () => closeStream(stream)
    };
  }
  const lock = makeUnsafe(1);
  let spilled = false;
  let writeAttempted = false;
  let flushedBytes = 0;
  let closed = false;
  let removed = false;
  let flushFiber;
  let pending = [];
  let pendingBytes = 0;
  let tail = [];
  let tailBytes = 0;
  let tailOffset = 0;
  const cancelScheduledFlush = suspend(() => {
    const fiber = flushFiber;
    flushFiber = void 0;
    return fiber ? interrupt(fiber) : void_;
  });
  const dispose = () => sync(() => {
    closed = true;
  }).pipe(andThen(cancelScheduledFlush));
  yield* addFinalizer(() => dispose());
  const flushUnlocked = (force = false) => uninterruptible(
    suspend(() => {
      if (removed || outputError !== void 0 || pendingBytes === 0 && (spilled || !force)) return void_;
      const batch = Buffer.concat(pending, pendingBytes);
      pending = [];
      pendingBytes = 0;
      const first = !spilled;
      if (first) writeAttempted = true;
      return (first ? target.files.write(storagePath, batch) : target.files.append(storagePath, batch)).pipe(
        tap(
          () => sync(() => {
            spilled = true;
            flushedBytes += batch.length;
            if (first) onFirstRemoteSpill(target, storagePath);
          })
        ),
        catch_(
          (error) => sync(() => {
            outputError = error.cause instanceof Error ? error.cause.message : String(error.cause ?? error.message);
          })
        )
      );
    })
  );
  const flush = (force = false) => lock.withPermits(1)(flushUnlocked(force));
  const scheduleFlush = () => {
    if (flushFiber || closed || removed || !spilled || pendingBytes === 0 || outputError !== void 0) return;
    const fiber = runFork(
      sleep(REMOTE_FLUSH_DELAY).pipe(
        andThen(
          sync(() => {
            if (flushFiber === fiber) flushFiber = void 0;
          })
        ),
        andThen(flush())
      )
    );
    flushFiber = fiber;
  };
  const appendTail = (chunk) => {
    if (chunk.length >= REMOTE_CHUNK_BYTES) {
      const kept = chunk.slice(chunk.length - REMOTE_CHUNK_BYTES);
      tail = [kept];
      tailBytes = kept.length;
      tailOffset = size - tailBytes;
      return;
    }
    tail.push(chunk);
    tailBytes += chunk.length;
    while (tail.length > 1 && tailBytes - tail[0].length >= REMOTE_CHUNK_BYTES) {
      const dropped = tail.shift();
      if (!dropped) break;
      tailBytes -= dropped.length;
      tailOffset += dropped.length;
    }
  };
  const readTail = (start, length) => Buffer.concat(tail, tailBytes).subarray(start - tailOffset, start - tailOffset + length);
  return {
    size: () => succeed(size),
    newlines: () => newlines,
    error: () => outputError,
    read: (start, length) => gen(function* () {
      if (length <= 0 || start >= size) return Buffer.alloc(0);
      if (start >= tailOffset) return readTail(start, length);
      const end = Math.min(size, start + length);
      yield* flush();
      if (flushedBytes >= end) {
        const res2 = yield* target.files.read(storagePath, { offset: start, length: end - start });
        return Buffer.from(res2.bytes);
      }
      const split = tailOffset;
      const diskLength = split - start;
      if (diskLength <= 0) return readTail(start, end - start);
      const suffix = readTail(split, end - split);
      const res = yield* target.files.read(storagePath, { offset: start, length: diskLength });
      const prefix = Buffer.from(res.bytes);
      if (prefix.length < diskLength) return prefix;
      return Buffer.concat([prefix, suffix]);
    }).pipe(orElseSucceed(() => Buffer.alloc(0))),
    ensureFile: () => flush(true),
    removeFile: () => gen(function* () {
      removed = true;
      yield* cancelScheduledFlush;
      yield* lock.withPermits(1)(
        suspend(
          () => spilled || writeAttempted ? target.files.remove(storagePath).pipe(ignore) : void_
        )
      );
    }),
    write: (chunk) => gen(function* () {
      let offset = 0;
      while (offset < chunk.length) {
        const stopped = yield* lock.withPermits(1)(
          gen(function* () {
            if (removed || outputError !== void 0) return true;
            const sliceEnd = Math.min(chunk.length, offset + Math.max(1, REMOTE_CHUNK_BYTES - pendingBytes));
            const slice = offset === 0 && sliceEnd === chunk.length ? chunk : chunk.slice(offset, sliceEnd);
            offset = sliceEnd;
            scan(slice);
            appendTail(slice);
            pending.push(slice);
            pendingBytes += slice.length;
            if (pendingBytes >= REMOTE_CHUNK_BYTES) {
              yield* cancelScheduledFlush;
              yield* flushUnlocked();
              return false;
            }
            scheduleFlush();
            return false;
          })
        );
        if (stopped) return;
      }
    }),
    finish: () => gen(function* () {
      closed = true;
      yield* cancelScheduledFlush;
      if (spilled) yield* flush();
    }),
    dispose
  };
});

export { OUTPUT_FILE_PATTERN, createCapture, localFileSize, readLocalRange, remoteStoragePath, removeLocalFile, sweepRemoteOutputDir };
