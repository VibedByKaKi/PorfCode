import path__default from 'path';
import os__default from 'os';
import { randomUUID } from 'crypto';
import { FSUtil } from './fs-util.mjs';
import { Service, node } from './global.mjs';
import { makeGlobalNode } from './effect/app-node.mjs';
import { Hash } from './hash.mjs';
import { TaggedError, String, optional, Defect, fromJsonString, Struct, Number, decodeUnknownSync, encodeSync } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { Service as Service$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fnUntraced, orDie, fn, acquireRelease, suspend, ignore, repeat, forkScoped, scoped, isEffect, catchIf, void as void_, retry, catchTag, fail, timeoutOrElse, as, succeed, ensuring, withSpan, catch as catch_, die, try as try_ } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { spaced, min, exponential, jittered, while as while_ } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schedule.mjs';
import { dual } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Function.mjs';
import { getOrElse } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

var EffectFlock;
((EffectFlock2) => {
  class LockTimeoutError extends TaggedError()("LockTimeoutError", {
    key: String
  }) {
  }
  EffectFlock2.LockTimeoutError = LockTimeoutError;
  class LockCompromisedError extends TaggedError()("LockCompromisedError", {
    detail: String
  }) {
  }
  EffectFlock2.LockCompromisedError = LockCompromisedError;
  class ReleaseError extends TaggedError()("ReleaseError", {
    detail: String,
    cause: optional(Defect())
  }) {
    get message() {
      return this.detail;
    }
  }
  class NotAcquired extends TaggedError()("NotAcquired", {}) {
  }
  const DEFAULT_STALE_MS = 6e4;
  const DEFAULT_TIMEOUT_MS = 5 * 6e4;
  const BASE_DELAY_MS = 100;
  const MAX_DELAY_MS = 2e3;
  const retrySchedule = (timeoutMs) => min([
    exponential(BASE_DELAY_MS, 1.7),
    spaced(Math.min(MAX_DELAY_MS, Math.max(BASE_DELAY_MS, Math.floor(timeoutMs / 10))))
  ]).pipe(
    jittered,
    while_((meta) => meta.elapsed < timeoutMs)
  );
  const LockMetaJson = fromJsonString(
    Struct({
      token: String,
      pid: Number,
      hostname: String,
      createdAt: String
    })
  );
  const decodeMeta = decodeUnknownSync(LockMetaJson);
  const encodeMeta = encodeSync(LockMetaJson);
  let Service$2 = class Service extends Service$1()("EffectFlock") {
  };
  EffectFlock2.Service = Service$2;
  function wall() {
    return performance.timeOrigin + performance.now();
  }
  const mtimeMs = (info) => getOrElse(info.mtime, () => /* @__PURE__ */ new Date(0)).getTime();
  const isPathGone = (e) => e.reason._tag === "NotFound" || e.reason._tag === "Unknown";
  const layer = effect(
    Service$2,
    gen(function* () {
      const global$1 = yield* Service;
      const fs = yield* FSUtil.Service;
      const lockRoot = path__default.join(global$1.state, "locks");
      const hostname = os__default.hostname();
      const ensuredDirs = /* @__PURE__ */ new Set();
      const safeStat = (file) => fs.stat(file).pipe(
        catchIf(isPathGone, () => void_),
        orDie
      );
      const forceRemove = (target) => fs.remove(target, { recursive: true }).pipe(ignore);
      const atomicMkdir = (dir) => fs.makeDirectory(dir, { mode: 448 }).pipe(
        as(true),
        catchIf(
          (e) => e.reason._tag === "AlreadyExists",
          () => succeed(false)
        ),
        orDie
      );
      const exclusiveWrite = (filePath, content, lockDir, detail) => fs.writeFileString(filePath, content, { flag: "wx" }).pipe(
        catch_(
          () => gen(function* () {
            yield* forceRemove(lockDir);
            return yield* new LockCompromisedError({ detail });
          })
        )
      );
      const cleanStaleBreaker = fnUntraced(function* (breakerPath, staleMs) {
        const bs = yield* safeStat(breakerPath);
        if (bs && wall() - mtimeMs(bs) > staleMs) yield* forceRemove(breakerPath);
        return false;
      });
      const ensureDir = fnUntraced(function* (dir) {
        if (ensuredDirs.has(dir)) return;
        yield* fs.makeDirectory(dir, { recursive: true }).pipe(orDie);
        ensuredDirs.add(dir);
      });
      const isStale = fnUntraced(function* (lockDir, heartbeatPath, metaPath, staleMs) {
        const now = wall();
        const hb = yield* safeStat(heartbeatPath);
        if (hb) return now - mtimeMs(hb) > staleMs;
        const meta = yield* safeStat(metaPath);
        if (meta) return now - mtimeMs(meta) > staleMs;
        const dir = yield* safeStat(lockDir);
        if (!dir) return false;
        return now - mtimeMs(dir) > staleMs;
      });
      const tryAcquireLockDir = (lockDir, key, staleMs) => gen(function* () {
        const token = randomUUID();
        const metaPath = path__default.join(lockDir, "meta.json");
        const heartbeatPath = path__default.join(lockDir, "heartbeat");
        const created = yield* atomicMkdir(lockDir);
        if (!created) {
          if (!(yield* isStale(lockDir, heartbeatPath, metaPath, staleMs))) return yield* new NotAcquired();
          const breakerPath = lockDir + ".breaker";
          const claimed = yield* fs.makeDirectory(breakerPath, { mode: 448 }).pipe(
            as(true),
            catchIf(
              (e) => e.reason._tag === "AlreadyExists",
              () => cleanStaleBreaker(breakerPath, staleMs)
            ),
            catchIf(isPathGone, () => succeed(false)),
            orDie
          );
          if (!claimed) return yield* new NotAcquired();
          const recreated = yield* gen(function* () {
            if (!(yield* isStale(lockDir, heartbeatPath, metaPath, staleMs))) return false;
            yield* forceRemove(lockDir);
            return yield* atomicMkdir(lockDir);
          }).pipe(ensuring(forceRemove(breakerPath)));
          if (!recreated) return yield* new NotAcquired();
        }
        yield* exclusiveWrite(heartbeatPath, "", lockDir, "heartbeat already existed");
        const metaJson = encodeMeta({ token, pid: process.pid, hostname, createdAt: (/* @__PURE__ */ new Date()).toISOString() });
        yield* exclusiveWrite(metaPath, metaJson, lockDir, "meta.json already existed");
        return { token, metaPath, heartbeatPath, lockDir };
      }).pipe(
        withSpan("EffectFlock.tryAcquire", {
          attributes: { key }
        })
      );
      const acquireHandle = (lockfile, key, options) => tryAcquireLockDir(lockfile, key, options.staleMs).pipe(
        retry({
          while: (err) => err._tag === "NotAcquired",
          schedule: retrySchedule(options.timeoutMs)
        }),
        catchTag("NotAcquired", () => fail(new LockTimeoutError({ key }))),
        timeoutOrElse({
          duration: options.timeoutMs,
          orElse: () => fail(new LockTimeoutError({ key }))
        })
      );
      const release = (handle) => gen(function* () {
        const raw = yield* fs.readFileString(handle.metaPath).pipe(
          catch_((err) => {
            if (isPathGone(err)) return die(new ReleaseError({ detail: "metadata missing" }));
            return die(err);
          })
        );
        const parsed = yield* try_({
          try: () => decodeMeta(raw),
          catch: (cause) => new ReleaseError({ detail: "metadata invalid", cause })
        }).pipe(orDie);
        if (parsed.token !== handle.token) return yield* die(new ReleaseError({ detail: "token mismatch" }));
        yield* forceRemove(handle.lockDir);
      });
      const acquire = fn("EffectFlock.acquire")(function* (key, dir, options = {}) {
        const lockDir = dir ?? lockRoot;
        const staleMs = options.staleMs ?? DEFAULT_STALE_MS;
        const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
        yield* ensureDir(lockDir);
        const lockfile = path__default.join(lockDir, Hash.fast(key) + ".lock");
        const handle = yield* acquireRelease(
          acquireHandle(lockfile, key, { staleMs, timeoutMs }),
          (handle2) => release(handle2)
        );
        yield* suspend(() => {
          const now = /* @__PURE__ */ new Date();
          return fs.utimes(handle.heartbeatPath, now, now);
        }).pipe(
          ignore,
          repeat(spaced(Math.max(100, Math.floor(staleMs / 3)))),
          forkScoped
        );
      });
      const withLock = dual(
        (args) => isEffect(args[0]),
        (body, key, dir) => scoped(
          gen(function* () {
            yield* acquire(key, dir);
            return yield* body;
          })
        )
      );
      return Service$2.of({ acquire, withLock });
    })
  );
  EffectFlock2.node = makeGlobalNode({ service: Service$2, layer, deps: [node, FSUtil.node] });
})(EffectFlock || (EffectFlock = {}));

export { EffectFlock };
