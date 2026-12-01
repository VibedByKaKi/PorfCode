import * as EnvironmentLocal from "./local.mjs";
import fs__default from 'node:fs/promises';
import path__default from 'node:path';
import { paginate, NotFound, WrongKind, Failed } from './files.mjs';
import { empty, unwrap } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { map, acquireRelease, promise, ignore, gen, catchIf, succeed, tryPromise } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const STREAM_CHUNK_BYTES = 64 * 1024;
const makeLocalDriver = (spawner) => {
  const overrides = {
    read: (value, range) => gen(function* () {
      const info = yield* stat(value, true);
      if (info.type !== "file") return yield* new WrongKind({ path: value, actual: info.type });
      if (range === void 0) {
        const bytes2 = yield* attempt(value, () => fs__default.readFile(value), true);
        return { info, bytes: bytes2 };
      }
      if (range.length === 0) return { info, bytes: new Uint8Array(0) };
      const bytes = yield* attempt(
        value,
        async () => {
          const handle = await fs__default.open(value, "r");
          try {
            return await readRange(handle, range.offset, range.length);
          } finally {
            await handle.close();
          }
        },
        true
      );
      return { info, bytes };
    }),
    stat: (value) => stat(value, false),
    list: (value) => gen(function* () {
      const info = yield* stat(value, true);
      if (info.type !== "directory") return yield* new WrongKind({ path: value, actual: info.type });
      const entries = yield* attempt(value, () => fs__default.readdir(value, { withFileTypes: true }), true);
      return entries.map((entry) => ({ name: entry.name, type: fileType(entry) }));
    }),
    write: (value, bytes) => attempt(value, async () => {
      await fs__default.mkdir(path__default.dirname(value), { recursive: true });
      await fs__default.writeFile(value, bytes);
    }),
    remove: (value) => attempt(value, () => fs__default.rm(value, { recursive: true, force: true })),
    move: (from, to) => gen(function* () {
      yield* stat(from, false);
      const destination = yield* stat(to, false).pipe(
        map((info) => info.type === "directory" ? path__default.join(to, path__default.basename(from)) : to),
        catchIf(
          (error) => error instanceof NotFound,
          () => succeed(to)
        )
      );
      yield* attempt(from, () => fs__default.rename(from, destination));
    }),
    mkdir: (value) => attempt(value, () => fs__default.mkdir(value, { recursive: true }).then(() => void 0)),
    append: (value, bytes) => attempt(value, () => fs__default.appendFile(value, bytes)),
    realpath: (value) => attempt(value, () => fs__default.realpath(value), true),
    stream: (value, options) => options?.bytesToRead !== void 0 && options.bytesToRead <= 0 ? empty : unwrap(
      map(
        acquireRelease(
          attempt(value, () => fs__default.open(value, "r"), true),
          (handle) => promise(() => handle.close()).pipe(ignore)
        ),
        (handle) => paginate(
          options,
          STREAM_CHUNK_BYTES,
          (offset, length) => attempt(value, () => readRange(handle, offset, length), true)
        )
      )
    )
  };
  return { spawner, overrides };
};
const readRange = async (handle, offset, length) => {
  const buffer = new Uint8Array(length);
  const result = await handle.read(buffer, 0, length, offset);
  return buffer.subarray(0, result.bytesRead);
};
const stat = (value, follow) => attempt(value, () => follow ? fs__default.stat(value) : fs__default.lstat(value), true).pipe(
  map((stats) => ({ type: fileType(stats), size: stats.size, mtimeMs: stats.mtimeMs }))
);
const fileType = (entry) => {
  if (entry.isFile()) return "file";
  if (entry.isDirectory()) return "directory";
  if (entry.isSymbolicLink()) return "symlink";
  return "other";
};
function attempt(value, run, missing = false) {
  return tryPromise({
    try: run,
    catch: (cause) => missing && isMissing(cause) ? new NotFound({ path: value }) : new Failed({ path: value, cause })
  });
}
const isMissing = (cause) => cause !== null && typeof cause === "object" && "code" in cause && (cause.code === "ENOENT" || cause.code === "ENOTDIR");

export { makeLocalDriver };
