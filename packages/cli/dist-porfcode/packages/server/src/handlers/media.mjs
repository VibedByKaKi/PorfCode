import { Service } from '../../../core/src/database/database.mjs';
import { read } from '../../../core/src/session/blob.mjs';
import { FileNotFoundError } from '../../../protocol/src/errors.mjs';
import { disposition, CONTENT_SECURITY_POLICY } from '../content-headers.mjs';
import { gen } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { empty, uint8Array } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpServerResponse.mjs';

const INLINE_IMAGE_MIMES = /* @__PURE__ */ new Set(["image/png", "image/jpeg", "image/gif", "image/webp"]);
const CACHE_CONTROL = "private, max-age=31536000, immutable";
const makeMediaGet = gen(function* () {
  const { db } = yield* Service;
  return (hash, request) => gen(function* () {
    const path = `/api/experimental/media/${hash}`;
    const blob = yield* read(db, hash);
    if (!blob) return yield* new FileNotFoundError({ path, message: `Media blob not found: ${hash}` });
    const etag = `"${hash}"`;
    const inline = INLINE_IMAGE_MIMES.has(blob.mime);
    const headers = {
      "cache-control": CACHE_CONTROL,
      etag,
      "content-disposition": disposition(""),
      "content-security-policy": CONTENT_SECURITY_POLICY,
      "x-content-type-options": "nosniff"
    };
    if (matchesIfNoneMatch(request.headers["if-none-match"], etag))
      return empty({ status: 304, headers });
    return uint8Array(blob.data, {
      status: 200,
      contentType: inline ? blob.mime : "application/octet-stream",
      headers
    });
  });
});
function matchesIfNoneMatch(ifNoneMatch, etag) {
  if (ifNoneMatch === void 0) return false;
  return ifNoneMatch.split(",").some((tag) => {
    const trimmed = tag.trim();
    return trimmed === "*" || trimmed.replace(/^w\//i, "") === etag;
  });
}

export { makeMediaGet };
