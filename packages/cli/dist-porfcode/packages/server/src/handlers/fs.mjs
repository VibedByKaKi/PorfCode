import '../../../util/src/process.mjs';
import '../../../core/src/environment/files.mjs';
import { Service as Service$2 } from '../../../core/src/environment/environment.mjs';
import { Service as Service$1 } from '../../../core/src/filesystem.mjs';
import { Service } from '../../../core/src/filesystem/file-watch.mjs';
import { Service as Service$3 } from '../../../core/src/location.mjs';
import { RelativePath } from '../../../schema/src/schema.mjs';
import { FileNotFoundError, ServiceUnavailableError } from '../../../protocol/src/errors.mjs';
import path__default from 'path';
import { Api } from '../api.mjs';
import { download } from '../content-headers.mjs';
import { response } from '../location.mjs';
import { parse } from '../range.mjs';
import { group } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiBuilder.mjs';
import { gen, catchTags, fail, mapError, try as try_ } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { match, getOrUndefined, map } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { empty, stream } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpServerResponse.mjs';
import { empty as empty$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';

const FileSystemHandler = group(
  Api,
  "server.fs",
  (handlers) => gen(function* () {
    const fileWatch = yield* Service;
    return handlers.handleRaw(
      "fs.read",
      (ctx) => gen(function* () {
        const path2 = yield* decodeRequestPath(ctx.request.url);
        const fs = yield* Service$1;
        const file = yield* fs.read({ path: path2 }).pipe(
          catchTags({
            "FileSystem.NotFoundError": (error) => fail(new FileNotFoundError({ path: error.path, message: `File not found: ${error.path}` })),
            "FileSystem.UnavailableError": (error) => fail(serviceUnavailable(error))
          })
        );
        return serveFile(ctx.request, file, download({ path: path2, mime: file.mime }));
      })
    ).handle(
      "fs.list",
      (ctx) => response(
        gen(function* () {
          const fs = yield* Service$1;
          return yield* fs.list(ctx.query).pipe(
            catchTags({
              "FileSystem.NotFoundError": (error) => fail(
                new FileNotFoundError({ path: error.path, message: `Directory not found: ${error.path}` })
              ),
              "FileSystem.UnavailableError": (error) => fail(serviceUnavailable(error))
            })
          );
        })
      )
    ).handle(
      "fs.find",
      (ctx) => response(
        gen(function* () {
          const fs = yield* Service$1;
          return yield* fs.find(ctx.query).pipe(mapError(serviceUnavailable));
        })
      )
    ).handle(
      "fs.write",
      (ctx) => response(
        gen(function* () {
          const fs = yield* Service$1;
          return yield* fs.write({ path: ctx.query.path, data: ctx.payload }).pipe(mapError(serviceUnavailable));
        })
      )
    ).handle(
      "fs.watch",
      (ctx) => gen(function* () {
        const environment = yield* Service$2;
        if (!environment.local)
          return yield* new ServiceUnavailableError({
            service: "filewatcher",
            message: "File watching is not available for this location"
          });
        const fs = yield* Service$1;
        const location$1 = yield* Service$3;
        yield* fs.read({ path: RelativePath.make(ctx.payload.path) }).pipe(
          catchTags({
            "FileSystem.NotFoundError": (error) => fail(new FileNotFoundError({ path: error.path, message: `File not found: ${error.path}` })),
            "FileSystem.UnavailableError": (error) => fail(serviceUnavailable(error))
          })
        );
        yield* fileWatch.watch({
          location: { directory: location$1.directory, workspaceID: location$1.workspaceID },
          file: path__default.resolve(location$1.directory, ctx.payload.path)
        }).pipe(
          mapError(
            (error) => new ServiceUnavailableError({ message: error.message, service: "filewatcher" })
          )
        );
      })
    ).handle(
      "fs.unwatch",
      (ctx) => gen(function* () {
        const environment = yield* Service$2;
        if (!environment.local) return;
        const location$1 = yield* Service$3;
        yield* fileWatch.unwatch({
          location: { directory: location$1.directory, workspaceID: location$1.workspaceID },
          file: path__default.resolve(location$1.directory, ctx.payload.path)
        });
      })
    );
  })
);
const serviceUnavailable = (error) => new ServiceUnavailableError({ message: error.message, service: "filesystem" });
function decodeRequestPath(url) {
  const raw = new URL(url, "http://localhost").pathname.slice(13);
  return try_({
    try: () => RelativePath.make(decodeURIComponent(raw)),
    catch: () => new FileNotFoundError({ path: raw, message: `File not found: ${raw}` })
  });
}
function serveFile(request, file, content) {
  const etag = `W/"${file.size.toString(16)}-${match(file.mtime, {
    onNone: () => "0",
    onSome: (mtime) => mtime.getTime().toString(16)
  })}"`;
  const lastModified = getOrUndefined(map(file.mtime, (mtime) => mtime.toUTCString()));
  const validators = {
    "cache-control": "no-cache, no-transform",
    etag,
    ...lastModified === void 0 ? {} : { "last-modified": lastModified }
  };
  if (isNotModified(request, etag, lastModified))
    return empty({ status: 304, headers: { ...validators, ...content } });
  const rangeHeader = request.method === "GET" ? request.headers["range"] : void 0;
  const range = rangeHeader !== void 0 && matchesIfRange(request.headers["if-range"], etag, lastModified) ? parse(rangeHeader, file.size) : void 0;
  if (range === "unsatisfiable")
    return empty({
      status: 416,
      headers: { "accept-ranges": "bytes", "content-range": `bytes */${file.size}` }
    });
  const offset = range?.start ?? 0;
  const length = range === void 0 ? file.size : range.end - range.start + 1;
  return stream(length === 0 ? empty$1 : file.stream({ offset, bytesToRead: length }), {
    status: range === void 0 ? 200 : 206,
    contentLength: length,
    headers: {
      ...validators,
      ...content,
      "accept-ranges": "bytes",
      ...range === void 0 ? {} : { "content-range": `bytes ${range.start}-${range.end}/${file.size}` }
    }
  });
}
function isNotModified(request, etag, lastModified) {
  const ifNoneMatch = request.headers["if-none-match"];
  if (ifNoneMatch !== void 0)
    return ifNoneMatch.split(",").some((tag) => tag.trim() === "*" || stripWeak(tag) === stripWeak(etag));
  const ifModifiedSince = request.headers["if-modified-since"];
  return ifModifiedSince !== void 0 && lastModified !== void 0 && Date.parse(lastModified) <= Date.parse(ifModifiedSince);
}
function matchesIfRange(ifRange, etag, lastModified) {
  if (ifRange === void 0) return true;
  if (/^\s*(w\/)?"/i.test(ifRange)) return stripWeak(ifRange) === stripWeak(etag);
  return lastModified !== void 0 && Date.parse(ifRange) === Date.parse(lastModified);
}
function stripWeak(etag) {
  return etag.trim().replace(/^w\//i, "");
}

export { FileSystemHandler };
