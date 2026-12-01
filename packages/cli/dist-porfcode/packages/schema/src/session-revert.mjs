import { Info } from './file-diff.mjs';
import { optional } from './schema.mjs';
import { ID as ID$1 } from './session-message.mjs';
import { ID } from './snapshot.mjs';
import { Struct, Array as ArraySchema, String, Literals, decodeTo, toType, tag, Union, toTaggedUnion, annotate, Finite } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { transform } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/SchemaTransformation.mjs';

const Revert = Struct({
  messageID: ID$1,
  /** Legacy V1 compatibility state. */
  partID: String.pipe(optional),
  snapshot: ID.pipe(optional),
  files: ArraySchema(Info).pipe(optional)
}).annotate({ identifier: "Session.Revert" });
const FileDiffV1 = Struct({
  path: String,
  status: Literals(["added", "modified", "deleted"]),
  additions: Finite,
  deletions: Finite,
  patch: String
});
const RevertV1 = Struct({
  messageID: ID$1,
  partID: String.pipe(optional),
  snapshot: String.pipe(optional),
  diff: String.pipe(optional),
  files: ArraySchema(FileDiffV1).pipe(optional)
}).annotate({ identifier: "Session.RevertV1" });
const PersistedCurrent = Revert.pipe(
  decodeTo(
    Struct({ source: tag("current"), revert: toType(Revert) }),
    transform({
      decode: (revert) => ({
        source: "current",
        revert
      }),
      encode: (value) => value.revert
    })
  )
);
const PersistedLegacy = RevertV1.pipe(
  decodeTo(
    Struct({ source: tag("legacy"), revert: toType(RevertV1) }),
    transform({
      decode: (revert) => ({
        source: "legacy",
        revert
      }),
      encode: (value) => value.revert
    })
  )
);
const PersistedRevert = Union([PersistedCurrent, PersistedLegacy]).pipe(
  toTaggedUnion("source"),
  decodeTo(
    toType(Revert),
    transform({
      decode: (persisted) => {
        if (persisted.source === "current") return persisted.revert;
        return Revert.make({
          messageID: persisted.revert.messageID,
          partID: persisted.revert.partID,
          snapshot: persisted.revert.snapshot ? ID.make(persisted.revert.snapshot) : void 0,
          files: persisted.revert.files?.map((file) => ({
            file: file.path,
            status: file.status,
            additions: file.additions,
            deletions: file.deletions,
            patch: file.patch
          }))
        });
      },
      encode: (revert) => ({
        source: "current",
        revert
      })
    })
  ),
  annotate({ identifier: "Session.Revert.Persisted" })
);

export { PersistedRevert, Revert, RevertV1 };
