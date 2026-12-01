import * as BlobStore from "./blob-store.mjs";
import { descending } from './identifier.mjs';
import { statics } from './schema.mjs';
import { SessionID } from './session-id.mjs';
import { String, brand, annotate, isPattern, decodeUnknownEffect, encodeSync, fromJsonString, Union, Struct, Finite, Literal, toTaggedUnion, Literals, optional, Record, Json } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { make } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/SchemaParser.mjs';
import { suspend, fail, mapError } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { decodeString, encode } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/encoding/Base64Url.mjs';
import { isFailure } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Result.mjs';

const ID = String.check(isPattern(/^blob_[0-9a-f]{12}[0-9A-Za-z]{14}$/u)).pipe(
  brand("Blob.ID"),
  annotate({
    identifier: "Blob.ID",
    description: "A stored blob, such as a generated video or an uploaded image"
  }),
  statics((schema) => ({
    create: () => schema.make("blob_" + descending())
  }))
);
const Metadata = Record(String, Json).annotate({ identifier: "Blob.Metadata" });
const METADATA_LIMIT = 100 * 1024;
const Size = Struct({ width: Finite, height: Finite }).annotate({
  identifier: "Blob.Size",
  description: "Display size in pixels, rotation applied, read from the bytes when stored"
});
const base = {
  id: ID,
  sessionID: optional(SessionID).annotate({
    description: "The session the blob was made in. A label only: deleting the session keeps the blob."
  }),
  mime: String,
  bytes: Finite,
  name: optional(String),
  metadata: optional(Metadata),
  time: Struct({ created: Finite, updated: Finite })
};
const duration = optional(Finite).annotate({
  description: "Length in milliseconds, read from the bytes when stored. Missing when the headers don't say."
});
const size = optional(Size).annotate({ description: "Missing when the headers don't say." });
const Info = Union([
  Struct({ type: Literal("image"), ...base, size }).annotate({ identifier: "Blob.Image" }),
  Struct({ type: Literal("video"), ...base, size, durationMs: duration }).annotate({
    identifier: "Blob.Video"
  }),
  Struct({ type: Literal("audio"), ...base, durationMs: duration }).annotate({
    identifier: "Blob.Audio"
  }),
  Struct({ type: Literal("file"), ...base }).annotate({ identifier: "Blob.File" })
]).pipe(toTaggedUnion("type")).annotate({ identifier: "Blob.Info" });
const ListAnchor = Struct({
  sessionID: optional(SessionID),
  time: Finite,
  id: ID,
  direction: Literals(["previous", "next"])
});
const ListAnchorJson = fromJsonString(ListAnchor);
const encodeListAnchor = encodeSync(ListAnchorJson);
const decodeListAnchor = decodeUnknownEffect(ListAnchorJson);
const ListCursor = String.pipe(
  brand("Blob.ListCursor"),
  annotate({
    identifier: "Blob.ListCursor",
    description: "Opaque pagination cursor returned as cursor.previous or cursor.next in the previous response."
  }),
  statics((schema) => {
    const make$1 = make(schema);
    return {
      make: (input) => make$1(encode(encodeListAnchor(input))),
      parse: (input) => suspend(() => {
        const result = decodeString(input);
        return isFailure(result) ? fail("Invalid cursor") : decodeListAnchor(result.success).pipe(mapError(() => "Invalid cursor"));
      })
    };
  })
);

export { ID, Info, ListCursor, METADATA_LIMIT, Metadata, Size };
