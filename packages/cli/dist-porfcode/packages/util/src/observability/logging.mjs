import * as Logging from "./logging.mjs";
import path__default from 'path';
import { Path } from '../global.mjs';
import { runID } from './shared.mjs';
import { fn, acquireRelease, as, catchIf, scoped, gen, option, ignore, repeat, forkScoped, void as void_ } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { FileSystem } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/FileSystem.mjs';
import { runFoldEffect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { flatMap, isNone } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { make, map, formatStructured, toFile } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Logger.mjs';
import { format as format$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Formatter.mjs';
import { spaced } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schedule.mjs';

const LOG_MAX_BYTES = 50 * 1024 * 1024;
const LOG_KEEP_BYTES = 25 * 1024 * 1024;
const LOG_TRIM_INTERVAL = "1 hour";
const LOG_TRIM_LOCK_STALE_MS = 5 * 60 * 1e3;
const LOG_TRIM_CHUNK = 64 * 1024;
function formatter(id = runID()) {
  return map(formatStructured, (output) => {
    const messages = Array.isArray(output.message) ? output.message : [output.message];
    return [
      ["timestamp", output.timestamp],
      ["level", output.level],
      ["run", id],
      ...messages.flatMap((value) => plain(value) ? flatten(value) : [["message", value]]),
      ...output.cause === void 0 ? [] : [["cause", output.cause]],
      ...flatten(output.spans),
      ...flatten(output.annotations)
    ].map(([key, value]) => `${key}=${format(value)}`).join(" ");
  });
}
function flatten(input, prefix = "", seen = /* @__PURE__ */ new WeakSet()) {
  if (seen.has(input)) return [[prefix, "[Circular]"]];
  seen.add(input);
  const entries = Object.entries(input);
  if (entries.length === 0 && prefix) return [[prefix, input]];
  return entries.flatMap(([key, value]) => {
    const path2 = prefix ? `${prefix}.${key}` : key;
    return plain(value) ? flatten(value, path2, seen) : [[path2, value]];
  });
}
function plain(input) {
  if (input === null || typeof input !== "object" || Array.isArray(input)) return false;
  const prototype = Object.getPrototypeOf(input);
  return prototype === Object.prototype || prototype === null;
}
function format(input) {
  const value = typeof input === "string" ? input : format$1(input);
  return /^[^\s="\\]+$/.test(value) ? value : JSON.stringify(value);
}
function file(local = true, channel = "local") {
  if (!local) return path__default.join(Path.log, "opencode.log");
  return path__default.join(Path.log, `opencode-${channel.replace(/[^a-zA-Z0-9._-]/g, "-")}.log`);
}
function fileLogger(target = file(), id = runID()) {
  return gen(function* () {
    const fs = yield* FileSystem;
    yield* fs.makeDirectory(path__default.dirname(target), { recursive: true });
    const logger = yield* toFile(formatter(id), target, { flag: "a" });
    yield* trim(target).pipe(
      ignore,
      repeat(spaced(LOG_TRIM_INTERVAL)),
      forkScoped({ startImmediately: true })
    );
    return logger;
  });
}
const trim = fn("Logging.trim")(function* (target, options = {}) {
  const max = options.max ?? LOG_MAX_BYTES;
  const keep = options.keep ?? LOG_KEEP_BYTES;
  const fs = yield* FileSystem;
  const lock = `${target}.trim`;
  const acquired = yield* acquireRelease(
    fs.makeDirectory(lock).pipe(
      as(true),
      catchIf(
        (error) => error.reason._tag === "AlreadyExists",
        () => breakStaleLock(fs, lock)
      )
    ),
    (acquired2) => acquired2 ? fs.remove(lock, { recursive: true }).pipe(ignore) : void_
  );
  if (!acquired) return;
  const size = Number((yield* fs.stat(target)).size);
  if (size <= max) return;
  const handle = yield* fs.open(target, { flag: "r+" });
  const start = yield* lineStart(handle, size - keep);
  yield* handle.seek(0n, "start");
  const written = yield* fs.stream(target, { offset: start, chunkSize: LOG_TRIM_CHUNK }).pipe(
    runFoldEffect(
      () => 0,
      (total, chunk) => handle.writeAll(chunk).pipe(as(total + chunk.length))
    )
  );
  yield* handle.truncate(written);
}, scoped);
function breakStaleLock(fs, lock) {
  return gen(function* () {
    const info = yield* fs.stat(lock).pipe(option);
    const modified = flatMap(info, (value) => value.mtime);
    if (isNone(modified)) return false;
    if (Date.now() - modified.value.getTime() < LOG_TRIM_LOCK_STALE_MS) return false;
    yield* fs.remove(lock, { recursive: true }).pipe(ignore);
    return false;
  });
}
function lineStart(handle, from) {
  return gen(function* () {
    let cursor = from;
    while (true) {
      yield* handle.seek(BigInt(cursor), "start");
      const chunk = yield* handle.readAlloc(LOG_TRIM_CHUNK);
      if (isNone(chunk)) return cursor;
      const newline = chunk.value.indexOf(10);
      if (newline !== -1) return cursor + newline + 1;
      cursor += chunk.value.length;
    }
  });
}
const stderrLogger = make((options) => {
  if (process.env.OPENCODE_PRINT_LOGS !== "1") return;
  process.stderr.write(formatter().log(options) + "\n");
});
function minimumLogLevel() {
  const value = process.env.OPENCODE_LOG_LEVEL?.toUpperCase();
  const levels = {
    DEBUG: "Debug",
    INFO: "Info",
    WARN: "Warn",
    ERROR: "Error"
  };
  return value && value in levels ? levels[value] : levels.INFO;
}
function loggers(local = true, channel = "local") {
  return [fileLogger(file(local, channel)), stderrLogger];
}

export { LOG_KEEP_BYTES, LOG_MAX_BYTES, LOG_TRIM_INTERVAL, LOG_TRIM_LOCK_STALE_MS, file, fileLogger, loggers, minimumLogLevel, trim };
