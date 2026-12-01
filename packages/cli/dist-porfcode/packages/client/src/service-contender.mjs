import { spawn } from 'node:child_process';

const stderrLimit = 8 * 1024;
function spawnServiceContender(command, args, env) {
  const child = spawn(command, args, {
    detached: true,
    windowsHide: true,
    stdio: ["ignore", "ignore", "pipe"],
    env: { ...process.env, ...env }
  });
  let error;
  let closed = false;
  let stderr = Buffer.alloc(0);
  const onStderr = (chunk) => {
    const tail = chunk.subarray(-stderrLimit);
    stderr = tail.length === stderrLimit ? Buffer.from(tail) : Buffer.concat([stderr.subarray(-(stderrLimit - tail.length)), tail]);
  };
  child.stderr?.on("data", onStderr);
  if (child.stderr !== null && "unref" in child.stderr && typeof child.stderr.unref === "function") child.stderr.unref();
  child.once("error", (cause) => {
    error = new Error("Failed to start server", { cause });
  });
  child.once("close", () => {
    closed = true;
  });
  child.unref();
  return {
    child,
    error: () => error,
    closed: () => closed,
    stderr: () => stderr.toString("utf8").trim(),
    release: () => {
      child.stderr?.off("data", onStderr);
      child.stderr?.resume();
      stderr = Buffer.alloc(0);
    }
  };
}
function contenderPool(timing) {
  const contenders = /* @__PURE__ */ new Set();
  let failure;
  let spawnDelay = timing.spawnDelay;
  let lastSpawn = 0;
  return {
    /** The first startup failure seen since the last eviction. */
    failure: () => failure,
    /** A registered service answered, so the next attempt waits the base delay again. */
    serviceAnswered() {
      spawnDelay = timing.spawnDelay;
    },
    /**
     * The owner `pid` was replaced. Drop its attempt and any finished ones, forget their
     * failure, and restart the spawn clock.
     */
    evict(pid) {
      for (const item of contenders) {
        if (item.child.pid === pid || contenderFinished(item)) {
          item.release();
          contenders.delete(item);
        }
      }
      failure = void 0;
      lastSpawn = 0;
    },
    /** Let the next attempt start without waiting a spawn delay. */
    recruitNow() {
      lastSpawn = Date.now() - spawnDelay;
    },
    /** Collect finished attempts. Returns the startup failure once no attempt is left alive. */
    reap() {
      const finished = [...contenders].filter(contenderFinished);
      failure ??= finished.map(contenderFailure).find((error) => error !== void 0);
      if (finished.some((item) => item.child.exitCode === 0))
        spawnDelay = Math.min(spawnDelay * 2, timing.maxSpawnDelay);
      finished.forEach((item) => contenders.delete(item));
      return contenders.size === 0 ? failure : void 0;
    },
    /**
     * Whether to start another attempt now. A registration that has not answered yet gets one
     * spawn delay before an attempt competes with it.
     */
    shouldRecruit(registered) {
      if (lastSpawn === 0 && registered) lastSpawn = Date.now();
      return failure === void 0 && contenders.size < 2 && Date.now() - lastSpawn >= spawnDelay;
    },
    add(contender) {
      contenders.add(contender);
      lastSpawn = Date.now();
    },
    releaseAll() {
      contenders.forEach((contender) => contender.release());
    }
  };
}
function contenderFailure(contender) {
  const error = contender.error();
  if (error !== void 0) return error;
  if (contender.child.exitCode !== null && contender.child.exitCode !== 0)
    return startupError(`Server process exited with code ${contender.child.exitCode}`, contender.stderr());
  if (contender.child.signalCode !== null)
    return startupError(`Server process terminated by ${contender.child.signalCode}`, contender.stderr());
  return void 0;
}
function contenderFinished(contender) {
  return contender.error() !== void 0 || contender.closed();
}
function startupError(message, stderr) {
  return new Error(stderr ? `${message}
${stderr}` : message);
}

export { contenderFinished, contenderPool, spawnServiceContender };
