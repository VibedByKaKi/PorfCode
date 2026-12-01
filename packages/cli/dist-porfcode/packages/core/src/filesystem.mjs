import * as FileSystem from "./filesystem.mjs";
import { Write, Entry } from '../../schema/src/filesystem.mjs';
export { FindInput, Match, Submatch } from '../../schema/src/filesystem.mjs';
import { makeLocationNode } from '../../util/src/effect/app-node.mjs';
import { FSUtil } from '../../util/src/fs-util.mjs';
import '../../util/src/process.mjs';
import { stream } from './environment/files.mjs';
import { node as node$1, Service as Service$1 } from './environment/environment.mjs';
import { UnavailableError } from './filesystem/error.mjs';
import { node as node$3, Service as Service$3 } from './filesystem/search.mjs';
import { node as node$2, Service as Service$2 } from './location.mjs';
import { AbsolutePath, RelativePath, PositiveInt } from '../../schema/src/schema.mjs';
import { TaggedError, Defect, Struct, String, Literals, optional, Class, optionalKey, Boolean } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, tap, catch as catch_, fail, die, fn, orDie, catchTags } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { mapError } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { some, none } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { Service as Service$4 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { systemError } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/PlatformError.mjs';

class NotFoundError extends TaggedError()("FileSystem.NotFoundError", {
  path: RelativePath
}) {
}
class DirectoryNotFoundError extends TaggedError()(
  "FileSystem.DirectoryNotFoundError",
  {
    directory: AbsolutePath,
    cause: Defect()
  }
) {
  get message() {
    return `Directory not found: ${this.directory}`;
  }
}
class DirectoryAccessDeniedError extends TaggedError()(
  "FileSystem.DirectoryAccessDeniedError",
  {
    directory: AbsolutePath,
    cause: Defect()
  }
) {
  get message() {
    return `Access denied to directory: ${this.directory}`;
  }
}
Struct({
  uri: String,
  name: String.pipe(optional),
  content: String,
  encoding: Literals(["utf8", "base64"]),
  mime: String
}).annotate({ identifier: "FileSystem.Content" });
const DEFAULT_SEARCH_LIMIT = 100;
const DEFAULT_SEARCH_TIMEOUT_MS = 3e4;
class GlobInput extends Class("FileSystem.GlobInput")({
  pattern: String,
  path: optionalKey(RelativePath),
  hidden: optionalKey(Boolean),
  limit: optionalKey(PositiveInt)
}) {
}
class GrepInput extends Class("FileSystem.GrepInput")({
  pattern: String,
  path: optionalKey(RelativePath),
  include: optionalKey(String),
  literal: optionalKey(Boolean),
  caseSensitive: optionalKey(Boolean),
  limit: optionalKey(PositiveInt)
}) {
}
class Service extends Service$4()("@opencode/FileSystem") {
}
const UNAVAILABLE_MESSAGE = "Filesystem is not available in this environment (no execution plane)";
const mapMissing = (effect, target) => effect.pipe(
  catchTags({
    "Environment.NotFound": () => fail(new NotFoundError({ path: target })),
    "Environment.WrongKind": () => fail(new NotFoundError({ path: target })),
    "Environment.Failed": die
  })
);
const toStreamError = (target, cause) => systemError({
  _tag: cause._tag === "Environment.NotFound" ? "NotFound" : cause._tag === "Environment.WrongKind" ? "BadResource" : "Unknown",
  module: "FileSystem",
  method: "stream",
  pathOrDescriptor: target,
  cause
});
const baseLayer = effect(
  Service,
  gen(function* () {
    const environment = yield* Service$1;
    const fs = yield* FSUtil.Service;
    const location$1 = yield* Service$2;
    const search = yield* Service$3;
    const envPath = environment.path;
    const unavailable = !environment.available;
    const root = environment.local ? yield* fs.realPath(location$1.directory).pipe(
      // Linux realpath succeeds on an unreadable directory, so probe readability explicitly.
      tap((real) => fs.access(real, { readable: true })),
      catch_((cause) => {
        if (cause.reason._tag === "NotFound")
          return fail(new DirectoryNotFoundError({ directory: location$1.directory, cause }));
        if (FSUtil.isAccessDenied(cause))
          return fail(new DirectoryAccessDeniedError({ directory: location$1.directory, cause }));
        return die(cause);
      })
    ) : location$1.directory;
    return Service.of({
      find: (input) => unavailable ? fail(new UnavailableError({ message: UNAVAILABLE_MESSAGE })) : search.find(input),
      read: fn("FileSystem.read")(function* (input) {
        if (unavailable) return yield* new UnavailableError({ message: UNAVAILABLE_MESSAGE });
        if (input.path.includes("\0")) return yield* new NotFoundError({ path: input.path });
        const absolute = envPath.resolve(location$1.directory, input.path);
        if (!FSUtil.contains(location$1.directory, absolute, envPath))
          return yield* new NotFoundError({ path: input.path });
        const realpath = environment.local ? environment.files.realpath : void 0;
        const target = realpath ? yield* mapMissing(realpath(absolute), input.path) : absolute;
        if (realpath && !FSUtil.contains(root, target, envPath)) return yield* new NotFoundError({ path: input.path });
        const probe = yield* mapMissing(environment.files.read(target, { offset: 0, length: 0 }), input.path);
        return {
          mime: FSUtil.mimeType(target),
          size: probe.info.size,
          mtime: probe.info.mtimeMs > 0 ? some(new Date(probe.info.mtimeMs)) : none(),
          stream: (options) => stream(environment.files, target, options).pipe(
            mapError((cause) => toStreamError(target, cause))
          )
        };
      }),
      list: fn("FileSystem.list")(function* (input = {}) {
        if (unavailable) return yield* new UnavailableError({ message: UNAVAILABLE_MESSAGE });
        const directory = envPath.resolve(location$1.directory, input.path ?? ".");
        const items = yield* mapMissing(environment.files.list(directory), RelativePath.make(input.path ?? "."));
        return items.flatMap((item) => {
          if (item.type !== "file" && item.type !== "directory") return [];
          const absolute = envPath.join(directory, item.name);
          const relative = envPath.relative(location$1.directory, absolute) || ".";
          return [
            Entry.make({
              path: RelativePath.make(relative + (item.type === "directory" ? envPath.sep : "")),
              type: item.type
            })
          ];
        }).sort((a, b) => a.type === b.type ? a.path.localeCompare(b.path) : a.type === "directory" ? -1 : 1);
      }),
      // Unlike read, write is not confined to the location so clients can stage files in the
      // environment's temp directory (e.g. /tmp) for tools to reference.
      write: fn("FileSystem.write")(function* (input) {
        if (unavailable) return yield* new UnavailableError({ message: UNAVAILABLE_MESSAGE });
        const target = envPath.resolve(location$1.directory, input.path);
        yield* environment.files.write(target, input.data).pipe(orDie);
        return Write.make({ path: AbsolutePath.make(target) });
      })
    });
  })
);
const node = makeLocationNode({
  service: Service,
  layer: baseLayer,
  deps: [node$1, FSUtil.node, node$2, node$3]
});

export { DEFAULT_SEARCH_LIMIT, DEFAULT_SEARCH_TIMEOUT_MS, DirectoryAccessDeniedError, DirectoryNotFoundError, Entry, GlobInput, GrepInput, NotFoundError, Service, UnavailableError, Write, node };
