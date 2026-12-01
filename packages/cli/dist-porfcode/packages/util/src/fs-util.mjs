import path__default, { dirname, join } from 'path';
import { realpathSync } from 'fs';
import { m as mimeTypesExports } from '../../../_virtual/index6.mjs';
import { Glob } from './glob.mjs';
import { makeGlobalNode } from './effect/app-node.mjs';
import { filesystem } from './effect/app-node-platform.mjs';
import { sameDirectory } from './path.mjs';
import { TaggedError, String as String$1, optional, Defect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { Service as Service$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fn, orElseSucceed, catchIf, undefined as undefined_, catch as catch_, void as void_, fnUntraced, map, succeed, orDie, try as try_, flatMap, fail, tryPromise } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { FileSystem } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/FileSystem.mjs';

var FSUtil;
((FSUtil2) => {
  class FileSystemError extends TaggedError()("FileSystemError", {
    method: String$1,
    cause: optional(Defect())
  }) {
    get message() {
      const detail = this.cause instanceof Error ? this.cause.message : this.cause && String(this.cause);
      return `Filesystem operation failed: ${this.method}${detail ? `: ${detail}` : ""}`;
    }
  }
  FSUtil2.FileSystemError = FileSystemError;
  class Service extends Service$1()("@opencode/FSUtil") {
  }
  FSUtil2.Service = Service;
  FSUtil2.layer = effect(
    Service,
    gen(function* () {
      const fs = yield* FileSystem;
      const existsSafe = fn("FileSystem.existsSafe")(function* (path2) {
        return yield* fs.exists(path2).pipe(orElseSucceed(() => false));
      });
      const readFileStringSafe = fn("FileSystem.readFileStringSafe")(function* (path2) {
        return yield* fs.readFileString(path2).pipe(
          catchIf(
            (error) => error.reason._tag === "NotFound" || isAccessDenied(error),
            () => undefined_
          )
        );
      });
      const isDir = fn("FileSystem.isDir")(function* (path2) {
        const info = yield* fs.stat(path2).pipe(catch_(() => void_));
        return info?.type === "Directory";
      });
      const isFile = fn("FileSystem.isFile")(function* (path2) {
        const info = yield* fs.stat(path2).pipe(catch_(() => void_));
        return info?.type === "File";
      });
      const resolve2 = fnUntraced(function* (input) {
        const resolved = path__default.resolve(windowsPath(input));
        return yield* fs.realPath(resolved).pipe(
          map(
            (real) => process.platform === "win32" && real.toLowerCase() === resolved.toLowerCase() ? resolved : real
          ),
          catchIf(
            (error) => error.reason._tag === "NotFound" || isAccessDenied(error),
            () => succeed(resolved)
          ),
          orDie
        );
      });
      const readJson = fn("FileSystem.readJson")(function* (path2) {
        const text = yield* fs.readFileString(path2);
        return yield* try_({
          try: () => JSON.parse(text),
          catch: (cause) => new FileSystemError({ method: "readJson", cause })
        });
      });
      const writeJson = fn("FileSystem.writeJson")(function* (path2, data, mode) {
        const content = JSON.stringify(data, null, 2);
        yield* fs.writeFileString(path2, content);
        if (mode) yield* fs.chmod(path2, mode);
      });
      const ensureDir = fn("FileSystem.ensureDir")(function* (path2) {
        yield* fs.makeDirectory(path2, { recursive: true }).pipe(
          // Bun on Windows can throw EEXIST here despite recursive mode.
          // https://github.com/oven-sh/bun/issues/21901
          catchIf(
            (error) => error.reason._tag === "AlreadyExists",
            (error) => isDir(path2).pipe(flatMap((exists) => exists ? void_ : fail(error)))
          )
        );
      });
      const writeWithDirs = fn("FileSystem.writeWithDirs")(function* (path2, content, mode) {
        const write = typeof content === "string" ? fs.writeFileString(path2, content) : fs.writeFile(path2, content);
        yield* write.pipe(
          catchIf(
            (e) => e.reason._tag === "NotFound",
            () => gen(function* () {
              yield* fs.makeDirectory(dirname(path2), { recursive: true });
              yield* write;
            })
          )
        );
        if (mode) yield* fs.chmod(path2, mode);
      });
      const scan = fn("FileSystem.scan")(function* (pattern, options) {
        return yield* tryPromise({
          try: () => Glob.scan(pattern, options),
          catch: (cause) => new FileSystemError({ method: "glob", cause })
        });
      });
      const up = fn("FileSystem.up")(function* (options) {
        const result = [];
        let current = options.start;
        while (true) {
          for (const target of options.targets) {
            const search = join(current, target);
            const found = options.type === "file" ? yield* isFile(search) : options.type === "directory" ? yield* isDir(search) : yield* fs.exists(search);
            if (found) {
              result.push(search);
              if (options.mode === "first") return result;
            }
          }
          if (options.stop && sameDirectory(options.stop, current)) break;
          const parent = dirname(current);
          if (parent === current) break;
          current = parent;
        }
        return result;
      });
      const findUp = fn("FileSystem.findUp")(
        (target, start, stop) => up({ targets: [target], start, stop })
      );
      const globUp = fn("FileSystem.globUp")(function* (pattern, start, stop) {
        const result = [];
        let current = start;
        while (true) {
          const matches = yield* scan(pattern, { cwd: current, absolute: true, include: "file", dot: true }).pipe(
            orElseSucceed(() => [])
          );
          result.push(...matches);
          if (stop && sameDirectory(stop, current)) break;
          const parent = dirname(current);
          if (parent === current) break;
          current = parent;
        }
        return result;
      });
      return Service.of({
        ...fs,
        existsSafe,
        readFileStringSafe,
        isDir,
        isFile,
        resolve: resolve2,
        readJson,
        writeJson,
        ensureDir,
        writeWithDirs,
        findUp,
        up,
        globUp,
        scan,
        globMatch: Glob.match
      });
    })
  );
  FSUtil2.node = makeGlobalNode({ service: Service, layer: FSUtil2.layer, deps: [filesystem] });
  function isAccessDenied(error) {
    if (error.reason._tag === "PermissionDenied") return true;
    const cause = error.reason.cause;
    return error.reason._tag === "Unknown" && cause instanceof globalThis.Error && "code" in cause && cause.code === "EPERM";
  }
  FSUtil2.isAccessDenied = isAccessDenied;
  function mimeType(p) {
    return mimeTypesExports.lookup(p) || "application/octet-stream";
  }
  FSUtil2.mimeType = mimeType;
  function normalizePath(p) {
    if (process.platform !== "win32") return p;
    const resolved = path__default.resolve(windowsPath(p));
    try {
      return realpathSync.native(resolved);
    } catch {
      return resolved;
    }
  }
  FSUtil2.normalizePath = normalizePath;
  function resolve(p) {
    const resolved = path__default.resolve(windowsPath(p));
    try {
      return normalizePath(realpathSync(resolved));
    } catch (e) {
      if (["ENOENT", "ENOTDIR", "EPERM", "EACCES"].includes(e?.code)) return normalizePath(resolved);
      throw e;
    }
  }
  FSUtil2.resolve = resolve;
  function windowsPath(p) {
    if (process.platform !== "win32") return p;
    return p.replace(/^\/([a-zA-Z]):(?:[\\/]|$)/, (_, drive) => `${drive.toUpperCase()}:/`).replace(/^\/([a-zA-Z])(?:\/|$)/, (_, drive) => `${drive.toUpperCase()}:/`).replace(/^\/cygdrive\/([a-zA-Z])(?:\/|$)/, (_, drive) => `${drive.toUpperCase()}:/`).replace(/^\/mnt\/([a-zA-Z])(?:\/|$)/, (_, drive) => `${drive.toUpperCase()}:/`);
  }
  FSUtil2.windowsPath = windowsPath;
  FSUtil2.ignoredDirectories = ["node_modules", ".git", ".venv", "venv", "__pycache__"];
  FSUtil2.ignoreGlobs = [...FSUtil2.ignoredDirectories, `**/{${FSUtil2.ignoredDirectories.join(",")}}/**`];
  function overlaps(a, b) {
    return contains(a, b) || contains(b, a);
  }
  FSUtil2.overlaps = overlaps;
  function contains(parent, child, platform = path__default) {
    const result = platform.relative(parent, child);
    return result === "" || !platform.isAbsolute(result) && result !== ".." && !result.startsWith(`..${platform.sep}`);
  }
  FSUtil2.contains = contains;
})(FSUtil || (FSUtil = {}));

export { FSUtil };
