import { contenderPool, spawnServiceContender } from '../service-contender.mjs';
import { ensureTiming, defaultEnsureTiming } from '../service-timing.mjs';
import { matchesVersion } from '../service-version.mjs';
import { prepare, clear, environment, complete } from '../pty-handoff.mjs';
import { headers, fallback, same, decide, probeResult } from '../service-probe.mjs';
import { fn, tryPromise, catch as catch_, logWarning, gen, fail, try as try_, ignore, repeat, ensuring, sync, promise, fnUntraced, option, map, retry, orElseSucceed } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Struct, String, optional, Int, isGreaterThan, decodeUnknownEffect, fromJsonString } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { some, none, isSome, isNone, getOrUndefined } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { spaced, upTo, max, recurs } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schedule.mjs';
import { FileSystem } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/FileSystem.mjs';

const discover = fn("service.discover")(function* (options = {}) {
  const found = (yield* registered(options.file)).service;
  if (found?.state !== "ready") return void 0;
  if (!found.compatible) return void 0;
  if (!matchesVersion(found.version, options)) return void 0;
  return found.endpoint;
});
const incumbent = fn("service.incumbent")(function* (options) {
  const info = yield* read(options.file);
  if (info === void 0) return void 0;
  const found = (yield* promise(() => probeResult({ ...info, url: options.url }))).service;
  if (!found?.compatible) return void 0;
  if (!matchesVersion(found.version, options)) return void 0;
  return { endpoint: found.endpoint, state: found.state };
});
const ensure = fn("service.ensure")(function* (options = {}) {
  const timing = ensureTiming(options);
  const pool = contenderPool(timing);
  let timeouts;
  let announced = false;
  const announce = (reason, previousVersion) => sync(() => {
    if (announced) return;
    announced = true;
    options.onStart?.(reason, previousVersion);
  });
  const spawnContender = gen(function* () {
    const [command, ...args] = options.command ?? ["opencode", "serve", "--service"];
    if (command === void 0) return yield* fail(new Error("Missing service command"));
    const env = yield* tryPromise(() => environment(options.file ?? fallback(), options.env));
    return yield* try_({
      try: () => {
        return spawnServiceContender(command, args, env);
      },
      catch: (cause) => new Error("Failed to start server", { cause })
    });
  });
  const found = yield* gen(function* () {
    const registration = yield* registered(options.file, timing.requestTimeout);
    const info = registration.info;
    const service = registration.service;
    if (registration.timedOut && info !== void 0) {
      timeouts = {
        info,
        count: timeouts !== void 0 && same(timeouts.info, info) ? timeouts.count + 1 : 1
      };
      if (timeouts.count >= 3) {
        yield* announce("missing");
        yield* logWarning("Background service is unresponsive; recovery cannot preserve persistent terminals");
        yield* tryPromise(() => clear(options.file ?? fallback()));
        yield* terminate(info, options, timing);
        pool.evict(info.pid);
        pool.recruitNow();
        timeouts = void 0;
      }
    } else timeouts = void 0;
    if (service !== void 0) {
      pool.serviceAnswered();
      const decision = decide(service, options);
      if (decision._tag === "fail") return yield* fail(decision.error);
      if (decision._tag === "reuse") {
        yield* tryPromise(() => complete(options.file ?? fallback(), service.info));
        return some(service);
      }
      if (decision._tag === "replace") {
        yield* announce("version-mismatch", service.version);
        if (service.state !== "ready")
          yield* logWarning("Background service is not ready; replacement cannot preserve persistent terminals");
        yield* stop({ file: options.file, pty: decision.pty }).pipe(ignore);
        pool.evict(service.info.pid);
      }
      return none();
    }
    const failed = pool.reap();
    if (failed !== void 0) return yield* fail(failed);
    if (pool.shouldRecruit(info !== void 0)) {
      yield* announce("missing");
      pool.add(yield* spawnContender);
    }
    return none();
  }).pipe(
    repeat({
      until: isSome,
      // Probes run sequentially, so a slow probe stretches each iteration; bound the loop by wall clock
      // like the Promise variant rather than by attempt count.
      schedule: spaced(timing.pollInterval).pipe(upTo({ duration: timing.promiseTimeout }))
    }),
    ensuring(sync(() => pool.releaseAll()))
  );
  if (isNone(found))
    return yield* fail(pool.failure() ?? new Error("Timed out waiting for the background service to start"));
  return found.value.endpoint;
});
const stop = fn("service.stop")(function* (options = {}) {
  const info = yield* read(options.file);
  yield* tryPromise(
    () => options.pty === "handoff" && info !== void 0 ? prepare(options.file ?? fallback(), info, defaultEnsureTiming.requestTimeout) : clear(options.file ?? fallback())
  ).pipe(catch_((cause) => logWarning("Failed to prepare persistent terminals for replacement", cause)));
  if (info !== void 0) yield* terminate(info, options, ensureTiming(options));
});
const Info = Struct({
  id: optional(String),
  version: optional(String),
  url: String,
  pid: Int.check(isGreaterThan(0)),
  password: optional(String)
});
const decode = decodeUnknownEffect(fromJsonString(Info));
const read = fnUntraced(function* (file) {
  const fs = yield* FileSystem;
  const text = yield* fs.readFileString(file ?? fallback()).pipe(option);
  if (isNone(text)) return void 0;
  return yield* decode(text.value).pipe(option, map(getOrUndefined));
});
const registered = fnUntraced(function* (file, timeout) {
  const info = yield* read(file);
  if (info === void 0) return { info: void 0, service: void 0, timedOut: false };
  return { info, ...yield* promise(() => probeResult(info, timeout)) };
});
const poll = (timing) => max([spaced(timing.stopPollInterval), recurs(timing.stopPollAttempts)]);
const signal = (pid, name) => try_({ try: () => process.kill(pid, name), catch: (cause) => cause }).pipe(ignore);
const stopped = fnUntraced(function* (pid) {
  const running = yield* try_({ try: () => process.kill(pid, 0), catch: () => false }).pipe(
    orElseSucceed(() => false)
  );
  if (!running) return true;
  return yield* fail(new Error(`Server process ${pid} is still running`));
});
const terminate = fnUntraced(function* (info, options, timing) {
  const current = yield* read(options.file);
  if (current === void 0 || !same(current, info)) return;
  yield* signal(info.pid, "SIGTERM");
  const done = yield* stopped(info.pid).pipe(retry(poll(timing)), option);
  if (isNone(done)) {
    yield* signal(info.pid, "SIGKILL");
    yield* stopped(info.pid).pipe(retry(poll(timing)));
  }
  const latest = yield* read(options.file);
  if (latest === void 0 || !same(latest, info)) return;
  const fs = yield* FileSystem;
  yield* fs.remove(options.file ?? fallback()).pipe(ignore);
});
const Service = { discover, incumbent, ensure, stop, headers, Info };

export { Info, Service, discover, ensure, headers, incumbent, stop };
