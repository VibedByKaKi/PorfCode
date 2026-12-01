import * as BrowserFiles from "./files.mjs";
import { MAX_FILE_BYTES, FileID } from './rpc.mjs';
import { Error as Error$1 } from '../../schema/src/tool.mjs';
import { FSUtil } from '../../util/src/fs-util.mjs';
import { Path } from '../../util/src/global.mjs';
import { workspaceTarget } from './workspace.mjs';
import { previewPath } from './preview-path.mjs';
import { realpath, stat, open } from 'node:fs/promises';
import { join, resolve, relative, parse, dirname, basename, extname } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { fn, tryPromise, catchIf, succeed } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const authorize = fn("BrowserFiles.authorize")(function* (ctx, tool, action, paths) {
  if (ctx.location.workspaceID) return yield* new Error$1({ message: "Browser file transfers require a server-local workspace." });
  const directory = ctx.location.directory;
  const project = ctx.location.project.directory;
  const outside = paths.filter((file) => !FSUtil.contains(directory, file) && (project === parse(project).root || !FSUtil.contains(project, file)));
  const invocation = { sessionID: tool.sessionID, agent: tool.agent, source: { type: "tool", messageID: tool.messageID, id: tool.id }, metadata: { input: { paths } } };
  if (outside.length) yield* ctx.permission.assert({ ...invocation, action: "external_directory", resources: [...new Set(outside.map((file) => join(dirname(file), "*").replaceAll("\\", "/")))], save: [] });
  const resources = paths.map((file) => (outside.includes(file) ? file : relative(directory, file) || ".").replaceAll("\\", "/"));
  yield* ctx.permission.assert({ ...invocation, action, resources, save: outside.length || resources.some((r) => /[*?]/.test(r)) ? [] : resources });
});
function uploadPath(directory, input) {
  const path = FSUtil.windowsPath(input);
  return resolve(directory, path === "~" ? Path.home : /^~\//.test(path) || process.platform === "win32" && path.startsWith("~\\") ? join(Path.home, path.slice(2)) : path);
}
const physical = (paths) => tryPromise({ try: () => Promise.all(paths.map((path) => realpath(path))), catch: (error) => failure("read", error) });
const read = fn("BrowserFiles.read")(
  (paths, names) => tryPromise({
    try: async () => {
      const files = [];
      let remaining = MAX_FILE_BYTES;
      for (const [index, input] of paths.entries()) {
        const file = await open(input, "r");
        try {
          const info = await file.stat();
          if (!info.isFile()) throw new Error("Upload paths must name regular files.");
          if (info.size > remaining) throw new Error("The selected upload files exceed 5 MiB in total.");
          const data = Buffer.alloc(info.size);
          let offset = 0;
          while (offset < data.length) {
            const { bytesRead } = await file.read(data, offset, data.length - offset, offset);
            if (!bytesRead) throw new Error("The upload file changed while it was being read.");
            offset += bytesRead;
          }
          remaining -= data.length;
          const name = basename(names[index] ?? input);
          files.push({
            id: FileID.make(`file_${crypto.randomUUID()}`),
            name,
            mime: types[extname(name).toLowerCase()] ?? "application/octet-stream",
            data
          });
        } finally {
          await file.close();
        }
      }
      return files;
    },
    catch: (error) => failure("read", error)
  })
);
function entry(path, directory) {
  const value = path.trim();
  if (address(value) && !/^file:/i.test(value)) return void 0;
  const local = localPath(value);
  if (local === void 0) return { unresolved: true };
  if (local === "") return { absolute: value, outside: true };
  const plain = local.replace(/(?:#L\d+(?:C\d+)?(?:-L?\d+(?:C\d+)?)?|:\d+(?::\d+)?(?:-\d+(?::\d+)?)?:?)$/i, "");
  const absolute = resolve(directory, plain);
  if (!FSUtil.contains(directory, absolute)) return { absolute, outside: true };
  const name = relative(directory, absolute).replaceAll("\\", "/");
  if (name && !previewPath(name, process.platform === "win32")) return { absolute, invalid: true };
  return { absolute, entry: name };
}
function localPath(value) {
  try {
    const url = /^file:/i.test(value) ? new URL(value) : void 0;
    if (url?.hostname) return "";
    return (url ? fileURLToPath(url) : value).replaceAll("\\", "/");
  } catch {
    return void 0;
  }
}
const locate = fn("BrowserFiles.locate")(function* (path, directory, approve) {
  const resolved = entry(path, directory);
  if (!resolved) return void 0;
  const invalid = () => new Error$1({ metadata: { code: "unresolved_path" }, message: "This path does not resolve to a file inside the workspace." });
  if ("unresolved" in resolved) return yield* invalid();
  const absolute = resolved.absolute;
  const missing = { absolute, found: false, directory: false };
  if ("outside" in resolved) return { ...missing, outside: true };
  if ("invalid" in resolved) return { ...missing, invalid: true };
  yield* approve(absolute);
  const target = yield* tryPromise({ try: () => workspaceTarget(absolute, [directory]), catch: (cause) => cause instanceof Error && "code" in cause && (cause.code === "ENOENT" || cause.code === "ENOTDIR") ? "missing" : invalid() }).pipe(
    catchIf((error) => error === "missing", () => succeed(null))
  );
  if (target === null) return missing;
  if (!target) return { ...missing, outside: true };
  const root = yield* tryPromise({ try: () => realpath(directory), catch: invalid });
  const physical2 = resolve(directory, relative(root, target));
  if (physical2 !== absolute) yield* approve(physical2);
  const info = yield* tryPromise({ try: () => stat(target), catch: invalid });
  return { absolute: physical2, found: info.isFile(), directory: info.isDirectory() };
});
function address(path) {
  return /^[a-z][a-z\d+.-]+:/i.test(path.trim());
}
const types = {
  ".txt": "text/plain",
  ".csv": "text/csv",
  ".json": "application/json",
  ".html": "text/html",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".pdf": "application/pdf",
  ".zip": "application/zip",
  ".gz": "application/gzip"
};
function exportRoot(sessionID) {
  return join(Path.cache, "browser-exports", createHash("sha256").update(sessionID).digest("hex"));
}
function exportPaths(files, root) {
  const directory = join(root, crypto.randomUUID());
  return { directory, paths: files.map((file, index) => join(directory, String(index), captureName(file.name))) };
}
const save = fn("BrowserFiles.save")(
  (files, plan) => tryPromise({
    try: async () => {
      if (files.length === 0) return [];
      if (files.reduce((size, file) => size + file.data.byteLength, 0) > MAX_FILE_BYTES)
        throw new Error(
          "Capture files exceed the 5 MiB total transfer limit. Use a smaller screenshot, a shorter trace/profile, or a smaller page for heap capture; do not retry the identical capture."
        );
      const { mkdir, writeFile } = await import('node:fs/promises');
      await mkdir(dirname(plan.directory), { recursive: true, mode: 448 });
      await mkdir(plan.directory, { mode: 448 });
      return Promise.all(
        files.map(async (file, index) => {
          const path = plan.paths[index];
          await mkdir(dirname(path), { mode: 448 });
          await writeFile(path, file.data, { flag: "wx", mode: 384 });
          return { id: file.id, name: file.name, mime: file.mime, bytes: file.data.byteLength, path };
        })
      );
    },
    catch: (error) => failure("save", error)
  })
);
function captureName(name) {
  const sanitized = name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-160);
  if (!sanitized || /^\.{1,2}$/.test(sanitized) || /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i.test(sanitized))
    return "capture";
  return sanitized;
}
function failure(operation, error) {
  const detail = error instanceof Error ? error.message.slice(0, 400) : String(error).slice(0, 400);
  const code = error instanceof Error && "code" in error && typeof error.code === "string" && !detail.startsWith(error.code) ? `${error.code}: ` : "";
  const recovery = operation === "save" ? "The browser may have completed the capture, but no server-local export is confirmed. Check free space and write access on the server. Use browser.files.list({tabID}) and browser.files.get({tabID,fileID}) to retrieve an existing completed capture instead of repeating its browser action." : "Upload paths are on the server, not the desktop. Check that each path exists, is a file, and is readable on the server; correct paths or select smaller files before retrying.";
  return new Error$1({
    message: `Cannot ${operation} browser files on the server. ${recovery} Details: ${code}${detail}`,
    error
  });
}

export { address, authorize, captureName, entry, exportPaths, exportRoot, locate, physical, read, save, uploadPath };
