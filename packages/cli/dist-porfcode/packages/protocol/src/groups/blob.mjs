import { ListCursor, Info, ID, Metadata } from '../../../schema/src/blob-store.mjs';
import { ID as ID$1 } from '../../../schema/src/session.mjs';
import { PositiveInt } from '../../../schema/src/schema.mjs';
import { InvalidCursorError, InvalidRequestError, ServiceUnavailableError, SessionNotFoundError, BlobNotFoundError } from '../errors.mjs';
import { get, post, patch, delete as del } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiEndpoint.mjs';
import { Struct, optional, Array as ArraySchema, Uint8Array, NumberFromString, decodeTo, String } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { asUint8Array, NoContent } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiSchema.mjs';
import { annotations as annotations$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/OpenApi.mjs';

const EXPERIMENTAL = "Experimental: may change without compatibility guarantees.";
const params = { blobID: ID };
const annotations = (identifier, summary, description) => annotations$1({
  identifier: `experimental.blob.${identifier}`,
  summary,
  description: `${description} ${EXPERIMENTAL}`,
  // The routes share the `server.experimental` group with the persistent PTY prototype; tag them on their own.
  transform: (operation) => ({ ...operation, tags: ["experimental"] })
});
const ListQuery = Struct({
  sessionID: optional(ID$1).annotate({ description: "Only blobs made in this session." }),
  limit: NumberFromString.pipe(decodeTo(PositiveInt), optional).annotate({
    description: "Maximum number of blobs to return. Defaults to 50."
  }),
  cursor: ListCursor.pipe(optional).annotate({
    description: "Opaque cursor from a previous page's cursor.next or cursor.previous. It carries that page's filter, so sessionID is ignored."
  })
}).annotate({ identifier: "Blob.ListQuery" });
const CreateQuery = Struct({
  name: optional(String).annotate({ description: "A display name, such as the file name." }),
  sessionID: optional(ID$1).annotate({
    description: "The session the blob belongs with. A label only: deleting the session keeps the blob."
  })
}).annotate({ identifier: "Blob.CreateQuery" });
const UpdatePayload = Struct({
  name: optional(String),
  metadata: optional(Metadata).annotate({
    description: "Replaces the blob's metadata. At most 100 KB as JSON."
  })
}).annotate({ identifier: "Blob.UpdatePayload" });
const BlobEndpoints = [
  get("blob.list", "/api/experimental/blob", {
    query: ListQuery,
    success: Struct({
      data: ArraySchema(Info),
      cursor: Struct({
        previous: ListCursor.pipe(optional),
        next: ListCursor.pipe(optional)
      })
    }).annotate({ identifier: "Blob.ListResponse" }),
    error: [InvalidCursorError]
  }).annotateMerge(
    annotations(
      "list",
      "List blobs",
      "List stored blobs newest first, one session's or every blob. Use cursor.next or cursor.previous to move through the pages."
    )
  ),
  // Raw, so the body streams into the store and its content-type can serve as a hint.
  post("blob.create", "/api/experimental/blob", {
    query: CreateQuery,
    payload: Uint8Array.pipe(asUint8Array()),
    success: Struct({ data: Info }),
    error: [InvalidRequestError, ServiceUnavailableError, SessionNotFoundError]
  }).annotateMerge(
    annotations(
      "create",
      "Create blob",
      `Store the raw request body as a new blob. Its type is read from its first bytes, falling back to the request's content-type; an image's or video's size and a video's length are read from its headers.`
    )
  ),
  get("blob.get", "/api/experimental/blob/:blobID", {
    params,
    success: Struct({ data: Info }),
    error: [BlobNotFoundError]
  }).annotateMerge(annotations("get", "Get blob", "Read a stored blob's info. Its bytes are at /content.")),
  // Raw, so it can stream the bytes and answer Range and 304 itself.
  get("blob.content", "/api/experimental/blob/:blobID/content", {
    params,
    success: Uint8Array.pipe(asUint8Array()),
    error: [BlobNotFoundError]
  }).annotateMerge(
    annotations(
      "content",
      "Read blob content",
      "Stream a stored blob's bytes, such as a generated video, with single byte Range, ETag and 304 Not Modified support."
    )
  ),
  patch("blob.update", "/api/experimental/blob/:blobID", {
    params,
    payload: UpdatePayload,
    success: Struct({ data: Info }),
    error: [BlobNotFoundError, InvalidRequestError]
  }).annotateMerge(
    annotations(
      "update",
      "Update blob",
      `Change a blob's name or metadata. Its bytes, and what was read from them, never change.`
    )
  ),
  del("blob.remove", "/api/experimental/blob/:blobID", {
    params,
    success: NoContent,
    error: [BlobNotFoundError]
  }).annotateMerge(annotations("remove", "Delete blob", `Delete a blob and its bytes.`))
];

export { BlobEndpoints, CreateQuery, ListQuery, UpdatePayload };
