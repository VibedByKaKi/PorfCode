import { FileNotFoundError, InvalidRequestError } from '../errors.mjs';
import { get } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiEndpoint.mjs';
import { Uint8Array, String, isPattern } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { asUint8Array } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiSchema.mjs';
import { annotations } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/OpenApi.mjs';

const MediaHash = String.check(isPattern(/^[0-9a-f]{64}$/u)).annotate({
  identifier: "MediaHash"
});
const MediaGetEndpoint = get("media.get", "/api/experimental/media/:hash", {
  params: { hash: MediaHash },
  success: Uint8Array.pipe(asUint8Array()),
  error: [FileNotFoundError, InvalidRequestError]
}).annotateMerge(
  annotations({
    identifier: "experimental.media.get",
    summary: "Read media blob",
    description: "Read a content-addressed media blob by SHA-256 hash with immutable Cache-Control, ETag, and 304 Not Modified support. Only blobs a stored message or inbox item still references are served. Experimental: may change without compatibility guarantees.",
    // The route shares the `server.experimental` group with the persistent PTY prototype; tag it on its own.
    transform: (operation) => ({ ...operation, tags: ["experimental"] })
  })
);

export { MediaGetEndpoint, MediaHash };
