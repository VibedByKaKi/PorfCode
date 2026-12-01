import * as EnvironmentExecDefaults from "./exec-defaults.mjs";
import { collectStream } from '../../../util/src/process.mjs';
import { Failed, NotFound, WrongKind } from './files.mjs';
import { flatMap, scoped, gen, mapError, all, void as void_, fail, sync } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { make } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/process/ChildProcess.mjs';
import { make as make$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';

const MAX_DATA_BYTES = 64 * 1024 * 1024;
const MAX_ERROR_BYTES = 64 * 1024;
const NOT_FOUND = 44;
const WRONG_KIND = 45;
const FAILED = 46;
const TAB = "	";
const loadMetadata = (flags = "") => `
metadata=$(stat ${flags} -c '%F${TAB}%s${TAB}%Y' -- "$1" 2>&1) || {
  case "$metadata" in
    *'No such file or directory'*|*'Not a directory'*) exit ${NOT_FOUND} ;;
    *) printf '%s' "$metadata" >&2; exit ${FAILED} ;;
  esac
}
`;
const statScript = `
${loadMetadata()}
printf '%s
' "$metadata"
`;
const readScript = `
${loadMetadata("-L")}
kind=\${metadata%%${TAB}*}
if [ "$kind" != 'regular file' ] && [ "$kind" != 'regular empty file' ]; then
  printf '%s' "$kind" >&2
  exit ${WRONG_KIND}
fi
printf '%s
' "$metadata"
if [ "$2" = range ]; then
  dd if="$1" iflag=skip_bytes,count_bytes skip="$3" count="$4" status=none
else
  cat -- "$1"
fi
`;
const listScript = `
${loadMetadata("-L")}
kind=\${metadata%%${TAB}*}
if [ "$kind" != directory ]; then
  printf '%s' "$kind" >&2
  exit ${WRONG_KIND}
fi
find -H "$1" -mindepth 1 -maxdepth 1 -printf '%y\\0%f\\0'
`;
const moveScript = `
${loadMetadata()}
mv -- "$1" "$2"
`;
const execDefaults = (spawner) => {
  const run = (path, script, args = [], stdin) => scoped(
    gen(function* () {
      const command = make("sh", ["-c", script, "sh", path, ...args], {
        env: { LC_ALL: "C" },
        extendEnv: true,
        stdin: stdin === void 0 ? void 0 : make$1(stdin)
      });
      const handle = yield* spawner.spawn(command).pipe(mapError((cause) => new Failed({ path, cause })));
      const [stdout, stderr, exitCode] = yield* all(
        [
          collectStream(handle.stdout, MAX_DATA_BYTES),
          collectStream(handle.stderr, MAX_ERROR_BYTES),
          handle.exitCode
        ],
        { concurrency: "unbounded" }
      ).pipe(mapError((cause) => new Failed({ path, cause })));
      if (stdout.truncated || stderr.truncated) {
        return yield* new Failed({ path, cause: new Error("Process output exceeded its collection limit") });
      }
      return { exitCode, stdout: stdout.buffer, stderr: stderr.buffer };
    })
  );
  const classify = (path, result, success) => {
    if (result.exitCode === 0) return sync(() => success(result.stdout));
    if (result.exitCode === NOT_FOUND) return fail(new NotFound({ path }));
    if (result.exitCode === WRONG_KIND) {
      return fail(new WrongKind({ path, actual: parseType(new TextDecoder().decode(result.stderr)) }));
    }
    return fail(processFailure(path, result));
  };
  const complete = (path, result) => result.exitCode === 0 ? void_ : fail(processFailure(path, result));
  return {
    stat: (path) => run(path, statScript).pipe(flatMap((result) => classifyPlain(path, result, parseInfo))),
    read: (path, range) => run(
      path,
      readScript,
      range === void 0 ? ["whole"] : ["range", String(range.offset), String(range.length)]
    ).pipe(
      flatMap(
        (result) => classify(path, result, (stdout) => {
          const newline = stdout.indexOf(10);
          if (newline < 0) throw new Error("Missing read metadata header");
          return {
            info: parseInfo(stdout.slice(0, newline)),
            bytes: stdout.slice(newline + 1)
          };
        })
      )
    ),
    write: (path, bytes) => run(path, `mkdir -p "$(dirname "$1")" && cat > "$1"`, [], bytes).pipe(
      flatMap((result) => complete(path, result))
    ),
    list: (path) => run(path, listScript).pipe(flatMap((result) => classify(path, result, parseList))),
    remove: (path) => run(path, `rm -rf -- "$1"`).pipe(flatMap((result) => complete(path, result))),
    move: (from, to) => run(from, moveScript, [to]).pipe(flatMap((result) => classifyPlain(from, result, () => void 0))),
    mkdir: (path) => run(path, `mkdir -p -- "$1"`).pipe(flatMap((result) => complete(path, result))),
    append: (path, bytes) => run(path, `cat >> "$1"`, [], bytes).pipe(flatMap((result) => complete(path, result)))
  };
};
const classifyPlain = (path, result, success) => {
  if (result.exitCode === 0) return sync(() => success(result.stdout));
  if (result.exitCode === NOT_FOUND) return fail(new NotFound({ path }));
  return fail(processFailure(path, result));
};
const processFailure = (path, result) => new Failed({
  path,
  cause: new Error(new TextDecoder().decode(result.stderr).trim() || `Process exited with code ${result.exitCode}`)
});
const parseInfo = (bytes) => {
  const [rawType, rawSize, rawMtime] = new TextDecoder().decode(bytes).trim().split(TAB);
  const size = Number(rawSize);
  const mtimeMs = Number(rawMtime) * 1e3;
  if (!rawType || !Number.isFinite(size) || !Number.isFinite(mtimeMs)) throw new Error("Invalid stat output");
  return { type: parseType(rawType), size, mtimeMs };
};
const parseType = (value) => {
  if (value === "regular file" || value === "regular empty file" || value === "f") return "file";
  if (value === "directory" || value === "d") return "directory";
  if (value === "symbolic link" || value === "l") return "symlink";
  return "other";
};
const parseList = (bytes) => {
  const fields = new TextDecoder().decode(bytes).split("\0");
  fields.pop();
  if (fields.length % 2 !== 0) throw new Error("Invalid find output");
  return Array.from({ length: fields.length / 2 }, (_, index) => ({
    name: fields[index * 2 + 1],
    type: parseType(fields[index * 2])
  }));
};
const makeFiles = (driver) => isComplete(driver.overrides) ? driver.overrides : { ...execDefaults(driver.spawner), ...driver.overrides };
const methods = Object.values({
  read: "read",
  write: "write",
  stat: "stat",
  list: "list",
  remove: "remove",
  move: "move",
  mkdir: "mkdir",
  append: "append"
});
const isComplete = (overrides) => overrides !== void 0 && methods.every((method) => overrides[method] !== void 0);

export { execDefaults, makeFiles };
