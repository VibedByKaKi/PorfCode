import { Service, METADATA_LIMIT, UnavailableError } from '../../../core/src/blob-store.mjs';
import { Service as Service$1 } from '../../../core/src/session.mjs';
import { BlobNotFoundError, InvalidRequestError, ServiceUnavailableError, InvalidCursorError } from '../../../protocol/src/errors.mjs';
import { download } from '../content-headers.mjs';
import { parse } from '../range.mjs';
import { missingSession } from './session-error.mjs';
import { gen, fn, mapError, catchTag } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { empty, stream, jsonUnsafe } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpServerResponse.mjs';

const makeBlob = gen(function* () {
  const blobs = yield* Service;
  const sessions = yield* Service$1;
  const missing = (error) => new BlobNotFoundError({ blobID: error.id, message: error.message });
  return {
    list: fn("BlobHandler.list")(function* (query) {
      return yield* blobs.list(query).pipe(mapError((error) => new InvalidCursorError({ message: error.message })));
    }),
    create: fn("BlobHandler.create")(function* (query, request) {
      if (query.sessionID !== void 0)
        yield* sessions.get(query.sessionID).pipe(catchTag("Session.NotFoundError", missingSession));
      const info = yield* blobs.write(request.stream, { ...query, mime: request.headers["content-type"] }).pipe(
        mapError(
          (error) => error instanceof UnavailableError ? new ServiceUnavailableError({ message: error.message, service: "blob" }) : (
            // The body broke off before it ended, which is the client's doing; no blob was stored.
            new InvalidRequestError({ message: "The upload ended before its body was complete" })
          )
        )
      );
      return jsonUnsafe({ data: info });
    }),
    get: fn("BlobHandler.get")(function* (id) {
      return { data: yield* blobs.get(id).pipe(mapError(missing)) };
    }),
    content: fn("BlobHandler.content")(function* (id, request) {
      const blob = yield* blobs.get(id).pipe(mapError(missing));
      const etag = `"${id}"`;
      const headers = {
        ...download({ mime: blob.mime }),
        "cache-control": "private, max-age=31536000, immutable",
        etag,
        "accept-ranges": "bytes"
      };
      if (request.headers["if-none-match"]?.split(",").some((tag) => tag.trim() === "*" || tag.trim().replace(/^w\//i, "") === etag))
        return empty({ status: 304, headers });
      const ifRange = request.headers["if-range"];
      const range = ifRange === void 0 || ifRange.trim() === etag ? parse(request.headers["range"], blob.bytes) : void 0;
      if (range === "unsatisfiable")
        return empty({
          status: 416,
          headers: { ...headers, "content-range": `bytes */${blob.bytes}` }
        });
      const offset = range?.start ?? 0;
      const length = range === void 0 ? blob.bytes : range.end - range.start + 1;
      return stream(yield* blobs.content(id, { offset, length }).pipe(mapError(missing)), {
        status: range === void 0 ? 200 : 206,
        contentType: headers["content-type"],
        contentLength: length,
        headers: range === void 0 ? headers : { ...headers, "content-range": `bytes ${range.start}-${range.end}/${blob.bytes}` }
      });
    }),
    update: fn("BlobHandler.update")(function* (id, payload) {
      if (payload.metadata !== void 0 && new TextEncoder().encode(JSON.stringify(payload.metadata)).length > METADATA_LIMIT)
        return yield* new InvalidRequestError({
          message: `metadata must be at most ${METADATA_LIMIT} bytes as JSON`,
          field: "metadata"
        });
      return { data: yield* blobs.update(id, payload).pipe(mapError(missing)) };
    }),
    remove: fn("BlobHandler.remove")(function* (id) {
      yield* blobs.remove(id).pipe(mapError(missing));
    })
  };
});

export { makeBlob };
