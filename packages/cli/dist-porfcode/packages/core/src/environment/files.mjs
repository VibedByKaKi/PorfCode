import * as EnvironmentFiles from "./files.mjs";
import { TaggedError, String, Defect, Literals } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { flatMap, map, catchTag, succeed, as } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { empty, paginate as paginate$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { none, some } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const FileType = Literals(["file", "directory", "symlink", "other"]);
class NotFound extends TaggedError()("Environment.NotFound", {
  path: String
}) {
}
class WrongKind extends TaggedError()("Environment.WrongKind", {
  path: String,
  actual: FileType
}) {
}
class Failed extends TaggedError()("Environment.Failed", {
  path: String,
  cause: Defect()
}) {
}
const typeFollowing = (files, path) => files.stat(path).pipe(
  flatMap(
    (info) => info.type === "symlink" ? files.read(path, { offset: 0, length: 0 }).pipe(
      map((result) => result.info.type),
      catchTag("Environment.WrongKind", (error) => succeed(error.actual))
    ) : succeed(info.type)
  )
);
const exists = (files, path) => typeFollowing(files, path).pipe(
  as(true),
  catchTag("Environment.NotFound", () => succeed(false))
);
const REMOTE_CHUNK_BYTES = 4 * 1024 * 1024;
const paginate = (options, chunkBytes, read) => {
  const start = Math.max(0, options?.offset ?? 0);
  const end = options?.bytesToRead === void 0 ? Infinity : start + Math.max(0, options.bytesToRead);
  if (end <= start) return empty;
  return paginate$1(start, (offset) => {
    const length = Math.min(chunkBytes, end - offset);
    return map(read(offset, length), (bytes) => {
      const next = offset + bytes.length;
      const done = bytes.length < length || next >= end;
      return [bytes.length > 0 ? [bytes] : [], done ? none() : some(next)];
    });
  });
};
const stream = (files, path, options) => files.stream ? files.stream(path, options) : paginate(
  options,
  REMOTE_CHUNK_BYTES,
  (offset, length) => map(files.read(path, { offset, length }), (result) => result.bytes)
);

export { Failed, FileType, NotFound, WrongKind, exists, paginate, stream, typeFollowing };
