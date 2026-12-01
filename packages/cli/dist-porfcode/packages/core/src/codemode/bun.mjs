import * as CodeModeBun from "./bun.mjs";
import '../../../codemode/src/codemode/codemode.mjs';
import { make, constructible, async } from '../../../codemode/src/codemode/extension.mjs';
import '../../../codemode/src/codemode/openapi/runtime.mjs';
import '../../../codemode/src/codemode/tool-error.mjs';
import { Glob } from '../../../util/src/glob.mjs';
import { isUtf8 } from 'buffer';
import { constants } from 'os';
import path__default from 'path';
import { fileURLToPath } from 'url';
import '../../../util/src/process.mjs';
import { Failed, WrongKind, NotFound, typeFollowing } from '../environment/files.mjs';
import '../environment/environment.mjs';
import { parse, format } from '../environment/path.mjs';
import { Service as Service$4, always } from '../file-access.mjs';
import { Service as Service$2 } from '../file-mutation.mjs';
import { Service as Service$3 } from '../file-write.mjs';
import { Service, invocation } from '../permission.mjs';
import { fileDiff } from '../tool/plugin/file-diff.mjs';
import { appended, written, record } from './diffs.mjs';
import { Service as Service$1 } from './execution.mjs';
import { gen, mapError, flatMap, serviceOption, succeed, die, map, fail, tryPromise, catchTag, undefined as undefined_, as, catchIf, forEach, suspend, tap, sync, try as try_ } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { isSome } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const handles = /* @__PURE__ */ new WeakMap();
const service = (key) => flatMap(
  serviceOption(key),
  (found) => isSome(found) ? succeed(found.value) : die(new Error("Code Mode Bun needs the session's file services."))
);
const call = (syscall, name, body2) => gen(function* () {
  return yield* body2({
    context: yield* Service$1,
    access: yield* service(Service$4),
    fileWrite: yield* service(Service$3),
    fileMutation: yield* service(Service$2),
    permission: yield* Service
  });
}).pipe(mapError((error) => nodeError(error, syscall, name)));
const open = (input, options) => {
  supports("Bun.file", options, ["type"]);
  const name = toPath(input);
  return call(
    "stat",
    name,
    (host) => gen(function* () {
      const target = yield* host.access.authorizeRead(name, host.context);
      const info = yield* followed(target.environment.files, target.absolute).pipe(
        catchTag("Environment.NotFound", () => undefined_)
      );
      return file(
        { name, target },
        options?.type ?? mime(name),
        info?.size ?? 0,
        Math.trunc(info?.mtimeMs ?? 2 ** 52 - 1)
      );
    })
  );
};
const later = (run) => (...args) => succeed(run(...args));
const file = (handle, type, size, lastModified) => {
  const bytes = later(() => read(handle));
  handles.set(bytes, { ...handle, type });
  const unlink = later(() => remove(handle));
  const index = (value, fallback) => {
    if (typeof value !== "number") return fallback;
    return value < 0 ? Math.max(size + value, 0) : Math.min(value, size);
  };
  return {
    name: handle.name,
    type,
    size,
    lastModified,
    text: later(() => read(handle).pipe(map(decode))),
    // The program catches the SyntaxError JSON.parse throws, as it would from Bun.
    json: later(
      () => read(handle).pipe(
        flatMap(
          (bytes2) => try_({ try: () => JSON.parse(decode(bytes2)), catch: (error) => error })
        )
      )
    ),
    bytes,
    // The runtime has no ArrayBuffer: one crosses to a program as a Uint8Array.
    arrayBuffer: later(() => read(handle)),
    exists: later(() => exists(handle)),
    stat: later(() => stat(handle)),
    slice: (...args) => {
      const start = index(args[0], 0);
      const length = Math.max(index(args[1], size) - start, 0);
      return file(
        { ...handle, range: { offset: (handle.range?.offset ?? 0) + start, length } },
        args.find((item) => typeof item === "string") ?? type,
        length,
        lastModified
      );
    },
    write: later((data) => write(handle, data)),
    delete: unlink,
    unlink,
    writer: (options) => writer(handle, options)
  };
};
const read = (handle) => call(
  "open",
  handle.name,
  () => map(
    handle.target.environment.files.read(handle.target.absolute, handle.range),
    // A plain Uint8Array over the same memory: a driver may give a Buffer, which Bun's `bytes()` never does.
    (result) => new Uint8Array(result.bytes.buffer, result.bytes.byteOffset, result.bytes.byteLength)
  )
);
const exists = (handle) => call(
  "access",
  handle.name,
  () => typeFollowing(handle.target.environment.files, handle.target.absolute).pipe(
    map((type) => type === "file"),
    catchTag("Environment.NotFound", () => succeed(false))
  )
);
const stat = (handle) => call(
  "stat",
  handle.name,
  () => map(followed(handle.target.environment.files, handle.target.absolute), (info) => ({
    size: info.size,
    mtimeMs: info.mtimeMs,
    mtime: new Date(info.mtimeMs),
    isFile: () => info.type === "file",
    isDirectory: () => info.type === "directory",
    isSymbolicLink: () => info.type === "symlink"
  }))
);
const followed = (files, absolute) => flatMap(
  files.stat(absolute),
  (own) => own.type !== "symlink" ? succeed(own) : files.read(absolute, { offset: 0, length: 0 }).pipe(
    map((result) => result.info),
    catchTag("Environment.WrongKind", (error) => succeed({ ...own, type: error.actual }))
  )
);
const remove = (handle) => call(
  "unlink",
  handle.name,
  (host) => gen(function* () {
    const info = yield* handle.target.environment.files.stat(handle.target.absolute);
    if (info.type === "directory")
      return yield* new WrongKind({ path: handle.target.absolute, actual: info.type });
    yield* host.fileWrite.authorize(handle.target, host.context);
    yield* handle.target.environment.files.remove(handle.target.absolute);
    yield* record({ file: handle.target.resource, status: "deleted" });
  }).pipe(host.fileMutation.withLock([handle.target]))
);
const writeTo = (destination, data, options) => {
  supports("Bun.write", options, ["createPath"]);
  const to = typeof destination === "string" || destination instanceof URL ? toPath(destination) : handleOf(destination);
  if (to === void 0) throw new TypeError("Bun.write expects a path or a BunFile to write to.");
  return write(to, data, options?.createPath !== false);
};
const write = (to, data, parents = true) => {
  const from = handleOf(data);
  return (from ? read(from) : contents(data)).pipe(
    flatMap((bytes) => put(to, bytes, { parents, diff: from === void 0 }))
  );
};
const put = (to, bytes, options) => call(
  "open",
  typeof to === "string" ? to : to.name,
  (host) => gen(function* () {
    const target = typeof to === "string" ? yield* host.fileWrite.target(to, host.context) : to.target;
    return yield* gen(function* () {
      const type = yield* typeOf(target.environment.files, target.absolute);
      if (type === "directory") return yield* new WrongKind({ path: target.absolute, actual: type });
      if (type === void 0 && !options.parents && (yield* typeOf(target.environment.files, target.environment.path.dirname(target.absolute))) === void 0)
        return yield* new NotFound({ path: target.absolute });
      const after = options.diff ? text(bytes) : void 0;
      const before = after === void 0 || options.append || type === void 0 ? "" : text((yield* target.environment.files.read(target.absolute)).bytes);
      const status = type === void 0 ? "added" : "modified";
      const preview = after !== void 0 && before !== void 0 ? fileDiff(target.resource, before, after, status) : void 0;
      yield* host.fileWrite.authorize(target, host.context, preview);
      yield* options.append ? host.fileMutation.append({ target, content: bytes }) : host.fileMutation.write({ target, content: bytes });
      yield* options.append ? appended(target, status, after) : written(target, status, preview);
      return bytes.byteLength;
    }).pipe(host.fileMutation.withLock([target]));
  })
);
const typeOf = (files, absolute) => files.stat(absolute).pipe(
  map((info) => info.type),
  catchTag("Environment.NotFound", () => undefined_)
);
const text = (bytes) => isUtf8(bytes) ? Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString() : void 0;
const body = (value) => {
  const from = handleOf(value);
  if (!from) return succeed(value);
  return map(read(from), (bytes) => new Blob([owned(bytes)], { type: from.type }));
};
const owned = (bytes) => bytes.buffer instanceof ArrayBuffer ? new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength) : new Uint8Array(bytes);
const handleOf = (value) => {
  const bytes = method(value, "bytes");
  return bytes && handles.get(bytes);
};
const contents = (data) => {
  const given = toBytes(data);
  if (given) return succeed(given);
  const body2 = method(data, "bytes") ?? method(data, "arrayBuffer") ?? method(data, "text");
  if (!body2) return fail(unwritable());
  return tryPromise({ try: async () => body2(), catch: (error) => error }).pipe(
    flatMap((result) => {
      const bytes = toBytes(result);
      return bytes ? succeed(bytes) : fail(unwritable());
    })
  );
};
const unwritable = () => new TypeError("Bun.write expects a string, a Uint8Array, a BunFile, or a Response as the data to write.");
const method = (value, key) => {
  if (typeof value !== "object" || value === null || ArrayBuffer.isView(value) || value instanceof ArrayBuffer)
    return void 0;
  const found = Object.entries(value).find(([name]) => name === key)?.[1];
  return typeof found === "function" ? found : void 0;
};
const toBytes = (value) => {
  if (typeof value === "string") return Buffer.from(value);
  if (typeof value === "number" || typeof value === "boolean") return Buffer.from(String(value));
  if (value instanceof Uint8Array) return value;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
};
const decode = (bytes) => new TextDecoder().decode(bytes);
const writer = (handle, options) => {
  supports("A file writer", options, ["highWaterMark"]);
  const chunks = [];
  let buffered = 0;
  let started = false;
  const flush = () => suspend(() => {
    if (chunks.length === 0) return succeed(0);
    return put(handle, Buffer.concat(chunks), { diff: true, append: started }).pipe(
      tap(
        () => sync(() => {
          started = true;
          chunks.length = 0;
          buffered = 0;
        })
      )
    );
  });
  return {
    write: (chunk) => {
      const bytes = typeof chunk === "string" || chunk instanceof Uint8Array ? toBytes(chunk) : void 0;
      if (!bytes) throw new TypeError("A file writer takes a string or a Uint8Array.");
      chunks.push(bytes);
      buffered += bytes.byteLength;
      return buffered < (options?.highWaterMark ?? Infinity) ? bytes.byteLength : as(flush(), bytes.byteLength);
    },
    flush,
    end: flush
  };
};
const scan = (pattern, input) => {
  const options = typeof input === "string" ? { cwd: input } : input;
  supports("A Bun.Glob scan", options, ["cwd", "dot", "absolute", "onlyFiles"]);
  const cwd = options?.cwd ?? ".";
  return call(
    "scandir",
    cwd,
    (host) => gen(function* () {
      const entries = (yield* glob(host, pattern, cwd, options?.dot === true)).filter(
        (entry) => options?.onlyFiles === false || entry.type === "file"
      );
      return entries.map((entry) => options?.absolute === true ? entry.absolute : entry.path);
    })
  );
};
const glob = (host, given, cwd, dot) => gen(function* () {
  const parsed = parse(given);
  const anchor = parsed ? yield* host.access.resolve({
    path: format(parsed.environment, patternAnchor(parsed.path)),
    kind: "directory"
  }) : void 0;
  const prefixed = parsed !== void 0 && anchor !== void 0 && anchor.environment.id === parsed.environment && (anchor.machine === parsed.environment || !anchor.environment.path.basename(anchor.absolute).startsWith(`${parsed.environment}:`));
  const origin = prefixed ? anchor : yield* host.access.resolve({ path: cwd, kind: "directory" });
  const rules = origin.environment.path;
  const raw = prefixed ? stripHome(rules, parsed.path) : given;
  const pattern = (rules.sep === "\\" ? raw.replaceAll("\\", "/") : raw).replace(/^(\.\/)+/, "");
  const segments = pattern.split("/");
  const wild = segments.findIndex((segment) => /[*?[\]{}()!+@]/.test(segment));
  const absolute = rules.isAbsolute(pattern);
  const prefix = (wild < 0 ? segments : segments.slice(0, wild)).join("/");
  const fixed = absolute && !rules.isAbsolute(prefix) ? rules.parse(pattern).root : prefix || ".";
  const explicit = prefixed || parse(cwd) !== void 0;
  const listing = explicit || absolute ? fixed : rules.join(cwd, fixed);
  const target = yield* host.access.resolve({
    path: !explicit && rules.sep === "\\" ? rules.normalize(listing) : listing,
    ...explicit ? { base: { absolute: origin.absolute, environment: { id: origin.environment.id } } } : {},
    kind: "directory"
  });
  yield* host.access.authorizeExternal([target], host.context);
  yield* host.permission.assert({
    action: "read",
    resources: [target.resource],
    save: [always(target)],
    metadata: { root: cwd },
    ...invocation(host.context)
  });
  const root = target.absolute;
  const prefixID = prefixed ? target.environment.id : target.machine;
  const formatAbsolute = (value) => prefixID === void 0 ? value : formatMachinePath(prefixID, rules, value);
  if (wild < 0) {
    const type = yield* typeOf(target.environment.files, root);
    if (type === void 0) return [];
    const formatted = formatAbsolute(root);
    return [
      {
        path: prefixed ? formatted : rules.sep === "\\" && pattern !== "" ? rules.normalize(pattern) : pattern,
        absolute: formatted,
        type
      }
    ];
  }
  const entries = yield* walk(target.environment, root, {
    // Deep enough for every segment after the fixed part; `**` can match any depth.
    depth: pattern.includes("**") ? Infinity : segments.length - wild,
    // Without `dot`, only a segment that names a leading dot itself matches inside a hidden directory.
    hidden: dot || segments.slice(wild).some((segment) => /(^|[{,(|])\./.test(segment))
  }).pipe(
    // As in Bun, a fixed part that isn't a directory matches nothing, while a `cwd` that isn't one fails.
    catchIf(
      (error) => wild > 0 && error._tag !== "Environment.Failed",
      () => succeed([])
    )
  );
  const matches = Glob.matcher(pattern, { dot });
  return entries.flatMap((entry) => {
    const full = rules.join(root, entry.path);
    const matched = absolute ? full : rules.join(rules.relative(origin.absolute, root), entry.path);
    if (!matches(rules.sep === "\\" ? matched.replaceAll("\\", "/") : matched)) return [];
    const formatted = formatAbsolute(full);
    return [{ path: prefixed ? formatted : matched, absolute: formatted, type: entry.type }];
  });
});
const stripHome = (rules, value) => {
  if (value === "~") return ".";
  if (value.startsWith("~/") || rules.sep === "\\" && value.startsWith("~\\")) return value.slice(2) || ".";
  return value;
};
const patternAnchor = (value) => {
  if (value.startsWith("~\\")) return "~\\";
  if (value === "~" || value.startsWith("~/")) return "~";
  if (/^[A-Za-z]:[\\/]/.test(value)) return value.slice(0, 3);
  if (value.startsWith("\\\\")) return path__default.win32.parse(value).root;
  if (value.startsWith("/")) return "/";
  return value;
};
const walk = (environment, directory, options, prefix = "") => environment.files.list(environment.path.join(directory, prefix)).pipe(
  flatMap(
    (entries) => forEach(entries, (entry) => {
      const item = { path: prefix === "" ? entry.name : `${prefix}/${entry.name}`, type: entry.type };
      if (options.depth <= 1 || entry.type !== "directory" || !options.hidden && entry.name.startsWith("."))
        return succeed([item]);
      return walk(environment, directory, { ...options, depth: options.depth - 1 }, item.path).pipe(
        map((inside) => [item, ...inside])
      );
    })
  ),
  map((items) => items.flat())
);
const formatMachinePath = (machine, rules, absolute) => {
  if (rules.sep !== "\\") return format(machine, absolute);
  const native = rules.normalize(absolute);
  return format(machine, /^[A-Za-z]:[\\/]/.test(native) ? native.replaceAll("\\", "/") : native);
};
const supports = (api, options, supported) => {
  const unsupported = Object.keys(options ?? {}).find((key) => !supported.includes(key));
  if (unsupported === void 0) return;
  throw new TypeError(
    `${api} does not support the "${unsupported}" option in Code Mode. Supported options: ${supported.join(", ")}.`
  );
};
const toPath = (input) => typeof input === "string" && !input.startsWith("file:") ? input : fileURLToPath(input);
const messages = {
  ENOENT: "no such file or directory",
  EISDIR: "illegal operation on a directory",
  ENOTDIR: "not a directory"
};
const nodeError = (error, syscall, file2) => {
  const code = codeOf(error);
  if (code)
    return Object.assign(new Error(`${code}: ${messages[code]}, ${syscall} '${file2}'`), {
      code,
      errno: -constants.errno[code],
      syscall,
      path: file2
    });
  if (error instanceof Failed && error.cause instanceof Error) return error.cause;
  return error;
};
const codeOf = (error) => {
  if (error instanceof NotFound) return "ENOENT";
  if (error instanceof WrongKind) return error.actual === "directory" ? "EISDIR" : "ENOTDIR";
};
const types = Object.fromEntries(
  Object.entries({
    "text/plain;charset=utf-8": ["txt", "log", "ini"],
    "text/javascript;charset=utf-8": ["js", "mjs", "cjs", "jsx", "ts", "mts", "cts", "tsx"],
    "application/json;charset=utf-8": ["json", "map"],
    "text/html;charset=utf-8": ["html", "htm"],
    "text/css;charset=utf-8": ["css"],
    "text/markdown": ["md"],
    "text/csv": ["csv"],
    "text/yaml": ["yaml", "yml"],
    "application/toml": ["toml"],
    "application/xml": ["xml"],
    "application/pdf": ["pdf"],
    "application/zip": ["zip"],
    "application/gzip": ["gz"],
    "application/x-tar": ["tar"],
    "application/wasm": ["wasm"],
    "image/svg+xml": ["svg"],
    "image/png": ["png"],
    "image/jpeg": ["jpg", "jpeg"],
    "image/gif": ["gif"],
    "image/webp": ["webp"],
    "image/avif": ["avif"],
    "image/x-icon": ["ico"],
    "audio/mpeg": ["mp3"],
    "audio/x-wav": ["wav"],
    "video/mp4": ["mp4"],
    "video/webm": ["webm"],
    "font/woff": ["woff"],
    "font/woff2": ["woff2"],
    "font/ttf": ["ttf"],
    "font/otf": ["otf"]
  }).flatMap(([type, extensions]) => extensions.map((extension2) => [extension2, type]))
);
const mime = (name) => types[path__default.extname(name).slice(1).toLowerCase()] ?? "application/octet-stream";
const extension = make({
  name: "bun",
  modules: { bun: "Bun" },
  globals: {
    Bun: {
      file: open,
      write: async(writeTo),
      Glob: constructible((pattern) => {
        if (typeof pattern !== "string") throw new TypeError("Bun.Glob expects a pattern string.");
        const matches = Glob.matcher(pattern);
        return {
          scan: (options) => scan(pattern, options),
          scanSync: (options) => scan(pattern, options),
          // As in Bun, `match` takes a dot file that a scan without `dot` leaves out.
          match: (name) => matches(name)
        };
      })
    }
  }
});
const display = (name, args) => {
  const path2 = handleOf(args[0])?.name ?? String(args[0]);
  const from = handleOf(args[1])?.name;
  if (name === "Bun.file") return { tool: "read", input: { path: path2 } };
  if (name === "Bun.Glob") return { tool: "glob", input: { pattern: path2 } };
  if (name === "Bun.write") return { tool: "write", input: from === void 0 ? { path: path2 } : { path: path2, from } };
  return { tool: "Bun", input: { method: name.slice(name.lastIndexOf(".") + 1), path: path2 } };
};

export { body, display, extension };
