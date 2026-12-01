import * as EnvironmentMemory from "./memory.mjs";
import path__default from 'node:path';
import { make } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/process/ChildProcessSpawner.mjs';
import { Failed, NotFound, WrongKind } from './files.mjs';
import { suspend, fail, try as try_, gen, sync, succeed } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { systemError } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/PlatformError.mjs';

const makeMemoryDriver = () => {
  const nodes = /* @__PURE__ */ new Map([["/", { type: "directory", mtimeMs: Date.now() }]]);
  const key = (value) => path__default.posix.resolve("/", value);
  const info = (node) => ({
    type: node.type,
    size: node.type === "file" ? node.bytes.length : node.type === "symlink" ? new TextEncoder().encode(node.target).length : 0,
    mtimeMs: node.mtimeMs
  });
  const resolveKey = (value, followFinal, seen = /* @__PURE__ */ new Set()) => {
    const normalized = key(value);
    const parts = normalized.split("/").filter(Boolean);
    const base = "/";
    const walk = (current, index) => {
      if (index === parts.length) return current;
      const part = parts[index];
      const candidate = path__default.posix.join(current, part);
      const node = nodes.get(candidate);
      if (node?.type !== "symlink" || !followFinal && index === parts.length - 1) return walk(candidate, index + 1);
      if (seen.has(candidate)) return void 0;
      seen.add(candidate);
      const target = path__default.posix.resolve(path__default.posix.dirname(candidate), node.target);
      return resolveKey(path__default.posix.join(target, ...parts.slice(index + 1)), followFinal, seen);
    };
    return walk(base, 0);
  };
  const lookup = (value) => nodes.get(resolveKey(value, false) ?? key(value));
  const requireParent = (value) => {
    const parentPath = path__default.posix.dirname(key(value));
    const parent = nodes.get(resolveKey(parentPath, true) ?? parentPath);
    if (!parent) throw new Error(`Parent directory does not exist: ${path__default.posix.dirname(value)}`);
    if (parent.type !== "directory") throw new Error(`Parent is not a directory: ${path__default.posix.dirname(value)}`);
  };
  const mkdirSync = (value) => {
    const target = resolveKey(value, false) ?? key(value);
    const existing = nodes.get(target);
    if (existing?.type === "directory") return;
    if (existing) throw new Error(`Path is not a directory: ${value}`);
    const parent = path__default.posix.dirname(target);
    if (parent !== target) mkdirSync(parent);
    nodes.set(target, { type: "directory", mtimeMs: Date.now() });
  };
  const failed = (value, cause) => new Failed({ path: value, cause });
  const overrides = {
    stat: (value) => suspend(() => {
      const node = lookup(value);
      return node ? succeed(info(node)) : fail(new NotFound({ path: value }));
    }),
    read: (value, range) => gen(function* () {
      const original = lookup(value);
      if (!original) return yield* new NotFound({ path: value });
      if (original.type === "directory") return yield* new WrongKind({ path: value, actual: "directory" });
      const resolved = resolveKey(value, true);
      const node = resolved === void 0 ? void 0 : nodes.get(resolved);
      if (!node) return yield* new NotFound({ path: value });
      if (node.type !== "file") return yield* new WrongKind({ path: value, actual: node.type });
      const bytes = range === void 0 ? node.bytes : node.bytes.subarray(range.offset, range.offset + range.length);
      return { info: info(node), bytes: bytes.slice() };
    }),
    write: (value, bytes) => try_({
      try: () => {
        mkdirSync(path__default.posix.dirname(key(value)));
        const existing = lookup(value);
        if (existing?.type === "directory") throw new Error(`Path is a directory: ${value}`);
        const target = existing?.type === "symlink" ? resolveKey(value, true) : resolveKey(value, false);
        if (!target) throw new Error(`Cannot resolve symlink: ${value}`);
        requireParent(target);
        nodes.set(target, { type: "file", bytes: bytes.slice(), mtimeMs: Date.now() });
      },
      catch: (cause) => failed(value, cause)
    }),
    list: (value) => gen(function* () {
      const target = resolveKey(value, true) ?? key(value);
      const node = nodes.get(target);
      if (!node) return yield* new NotFound({ path: value });
      if (node.type !== "directory") return yield* new WrongKind({ path: value, actual: node.type });
      return [...nodes.entries()].filter(([entry]) => entry !== target && path__default.posix.dirname(entry) === target).map(([entry, child]) => ({ name: path__default.posix.basename(entry), type: child.type })).sort((a, b) => a.name.localeCompare(b.name));
    }),
    remove: (value) => sync(() => {
      const target = resolveKey(value, false) ?? key(value);
      for (const entry of nodes.keys()) {
        if (entry === target || entry.startsWith(`${target}/`)) nodes.delete(entry);
      }
    }),
    move: (from, to) => gen(function* () {
      const source = resolveKey(from, false) ?? key(from);
      const node = nodes.get(source);
      if (!node) return yield* new NotFound({ path: from });
      yield* try_({
        try: () => {
          const requested = resolveKey(to, false) ?? key(to);
          const destination = nodes.get(requested)?.type === "directory" ? path__default.posix.join(requested, path__default.posix.basename(source)) : requested;
          if (node.type === "directory" && destination.startsWith(`${source}/`)) {
            throw new Error(`Cannot move a directory into itself: ${from}`);
          }
          const existing = nodes.get(destination);
          if (node.type === "directory" && existing && existing.type !== "directory") {
            throw new Error(`Cannot overwrite a non-directory with a directory: ${to}`);
          }
          requireParent(destination);
          const moved = [...nodes.entries()].filter(([entry]) => entry === source || entry.startsWith(`${source}/`));
          for (const [entry] of moved) nodes.delete(entry);
          for (const [entry, child] of moved) nodes.set(`${destination}${entry.slice(source.length)}`, child);
        },
        catch: (cause) => failed(from, cause)
      });
    }),
    mkdir: (value) => try_({ try: () => mkdirSync(value), catch: (cause) => failed(value, cause) }),
    append: (value, bytes) => try_({
      try: () => {
        const target = resolveKey(value, true) ?? key(value);
        const current = nodes.get(target);
        if (current && current.type !== "file") throw new Error(`Path is not a file: ${value}`);
        if (!current) requireParent(target);
        const before = current?.bytes ?? new Uint8Array();
        const next = new Uint8Array(before.length + bytes.length);
        next.set(before);
        next.set(bytes, before.length);
        nodes.set(target, { type: "file", bytes: next, mtimeMs: Date.now() });
      },
      catch: (cause) => failed(value, cause)
    })
  };
  const spawner = make(
    (command) => suspend(() => {
      const description = command._tag === "StandardCommand" ? command.command : "pipeline";
      return fail(
        systemError({
          _tag: "Unknown",
          module: "EnvironmentMemory",
          method: "spawn",
          pathOrDescriptor: description,
          cause: failed(description, new Error("The memory driver cannot spawn processes"))
        })
      );
    })
  );
  return {
    spawner,
    overrides,
    symlink: (target, value) => try_({
      try: () => {
        requireParent(value);
        nodes.set(resolveKey(value, false) ?? key(value), { type: "symlink", target, mtimeMs: Date.now() });
      },
      catch: (cause) => failed(value, cause)
    })
  };
};

export { makeMemoryDriver };
