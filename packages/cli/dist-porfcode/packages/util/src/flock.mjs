import path__default from 'path';
import os__default from 'os';
import { randomUUID, randomBytes } from 'crypto';
import { mkdir, rm, writeFile, stat, readFile, utimes } from 'fs/promises';
import { Hash } from './hash.mjs';

var Flock;
((Flock2) => {
  let global;
  function setGlobal(g) {
    global = g;
  }
  Flock2.setGlobal = setGlobal;
  const root = () => {
    if (!global) throw new Error("Flock global not set");
    return path__default.join(global.state, "locks");
  };
  const defaultOpts = {
    staleMs: 6e4,
    timeoutMs: 5 * 6e4,
    baseDelayMs: 100,
    maxDelayMs: 2e3
  };
  function code(err) {
    if (typeof err !== "object" || err === null || !("code" in err)) return;
    const value = err.code;
    if (typeof value !== "string") return;
    return value;
  }
  function sleep(ms, signal) {
    return new Promise((resolve, reject) => {
      if (signal?.aborted) {
        reject(signal.reason ?? new Error("Aborted"));
        return;
      }
      let timer;
      const done = () => {
        signal?.removeEventListener("abort", abort);
        resolve();
      };
      const abort = () => {
        if (timer) {
          clearTimeout(timer);
        }
        signal?.removeEventListener("abort", abort);
        reject(signal?.reason ?? new Error("Aborted"));
      };
      signal?.addEventListener("abort", abort, { once: true });
      timer = setTimeout(done, ms);
    });
  }
  function jitter(ms) {
    const j = Math.floor(ms * 0.3);
    const d = Math.floor(Math.random() * (2 * j + 1)) - j;
    return Math.max(0, ms + d);
  }
  function mono() {
    return performance.now();
  }
  function wall() {
    return performance.timeOrigin + mono();
  }
  async function stats(file) {
    try {
      return await stat(file);
    } catch (err) {
      const errCode = code(err);
      if (errCode === "ENOENT" || errCode === "ENOTDIR") return;
      throw err;
    }
  }
  async function stale(lockDir, heartbeatPath, metaPath, staleMs) {
    const now = wall();
    const heartbeat = await stats(heartbeatPath);
    if (heartbeat) {
      return now - heartbeat.mtimeMs > staleMs;
    }
    const meta = await stats(metaPath);
    if (meta) {
      return now - meta.mtimeMs > staleMs;
    }
    const dir = await stats(lockDir);
    if (!dir) {
      return false;
    }
    return now - dir.mtimeMs > staleMs;
  }
  async function tryAcquireLockDir(lockDir, opts) {
    const token = randomUUID?.() ?? randomBytes(16).toString("hex");
    const metaPath = path__default.join(lockDir, "meta.json");
    const heartbeatPath = path__default.join(lockDir, "heartbeat");
    try {
      await mkdir(lockDir, { mode: 448 });
    } catch (err) {
      if (code(err) !== "EEXIST") {
        throw err;
      }
      if (!await stale(lockDir, heartbeatPath, metaPath, opts.staleMs)) {
        return { acquired: false };
      }
      const breakerPath = lockDir + ".breaker";
      try {
        await mkdir(breakerPath, { mode: 448 });
      } catch (claimErr) {
        const errCode = code(claimErr);
        if (errCode === "EEXIST") {
          const breaker = await stats(breakerPath);
          if (breaker && wall() - breaker.mtimeMs > opts.staleMs) {
            await rm(breakerPath, { recursive: true, force: true }).catch(() => void 0);
          }
          return { acquired: false };
        }
        if (errCode === "ENOENT" || errCode === "ENOTDIR") {
          return { acquired: false };
        }
        throw claimErr;
      }
      try {
        if (!await stale(lockDir, heartbeatPath, metaPath, opts.staleMs)) {
          return { acquired: false };
        }
        await rm(lockDir, { recursive: true, force: true });
        try {
          await mkdir(lockDir, { mode: 448 });
        } catch (retryErr) {
          const errCode = code(retryErr);
          if (errCode === "EEXIST" || errCode === "ENOTEMPTY") {
            return { acquired: false };
          }
          throw retryErr;
        }
      } finally {
        await rm(breakerPath, { recursive: true, force: true }).catch(() => void 0);
      }
    }
    const meta = {
      token,
      pid: process.pid,
      hostname: os__default.hostname(),
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    await writeFile(heartbeatPath, "", { flag: "wx" }).catch(async () => {
      await rm(lockDir, { recursive: true, force: true });
      throw new Error("Lock acquired but heartbeat already existed (possible compromise).");
    });
    await writeFile(metaPath, JSON.stringify(meta, null, 2), { flag: "wx" }).catch(async () => {
      await rm(lockDir, { recursive: true, force: true });
      throw new Error("Lock acquired but meta.json already existed (possible compromise).");
    });
    let timer;
    const startHeartbeat = (intervalMs = Math.max(100, Math.floor(opts.staleMs / 3))) => {
      if (timer) return;
      timer = setInterval(() => {
        const t = /* @__PURE__ */ new Date();
        void utimes(heartbeatPath, t, t).catch(() => void 0);
      }, intervalMs);
      timer.unref?.();
    };
    const release = async () => {
      if (timer) {
        clearInterval(timer);
        timer = void 0;
      }
      const current = await readFile(metaPath, "utf8").then((raw) => {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== "object") return {};
        return {
          token: "token" in parsed && typeof parsed.token === "string" ? parsed.token : void 0
        };
      }).catch((err) => {
        const errCode = code(err);
        if (errCode === "ENOENT" || errCode === "ENOTDIR") {
          throw new Error("Refusing to release: lock is compromised (metadata missing).");
        }
        if (err instanceof SyntaxError) {
          throw new Error("Refusing to release: lock is compromised (metadata invalid).");
        }
        throw err;
      });
      if (current.token !== token) {
        throw new Error("Refusing to release: lock token mismatch (not the owner).");
      }
      await rm(lockDir, { recursive: true, force: true });
    };
    return {
      acquired: true,
      startHeartbeat,
      release
    };
  }
  async function acquireLockDir(lockDir, input, opts) {
    const stop = mono() + opts.timeoutMs;
    let attempt = 0;
    let waited = 0;
    let delay = opts.baseDelayMs;
    while (true) {
      input.signal?.throwIfAborted();
      const res = await tryAcquireLockDir(lockDir, opts);
      if (res.acquired) {
        return res;
      }
      if (mono() > stop) {
        throw new Error(`Timed out waiting for lock: ${input.key}`);
      }
      attempt += 1;
      const ms = jitter(delay);
      await input.onWait?.({
        key: input.key,
        attempt,
        delay: ms,
        waited
      });
      await sleep(ms, input.signal);
      waited += ms;
      delay = Math.min(opts.maxDelayMs, Math.floor(delay * 1.7));
    }
  }
  async function acquire(key, input = {}) {
    input.signal?.throwIfAborted();
    const cfg = {
      staleMs: input.staleMs ?? defaultOpts.staleMs,
      timeoutMs: input.timeoutMs ?? defaultOpts.timeoutMs,
      baseDelayMs: input.baseDelayMs ?? defaultOpts.baseDelayMs,
      maxDelayMs: input.maxDelayMs ?? defaultOpts.maxDelayMs
    };
    const dir = input.dir ?? root();
    await mkdir(dir, { recursive: true });
    const lockfile = path__default.join(dir, Hash.fast(key) + ".lock");
    const lock = await acquireLockDir(
      lockfile,
      {
        key,
        onWait: input.onWait,
        signal: input.signal
      },
      cfg
    );
    lock.startHeartbeat();
    const release = () => lock.release();
    return {
      release,
      [Symbol.asyncDispose]() {
        return release();
      }
    };
  }
  Flock2.acquire = acquire;
  async function withLock(key, fn, input = {}) {
    await using _ = await acquire(key, input);
    input.signal?.throwIfAborted();
    return await fn();
  }
  Flock2.withLock = withLock;
})(Flock || (Flock = {}));

export { Flock };
