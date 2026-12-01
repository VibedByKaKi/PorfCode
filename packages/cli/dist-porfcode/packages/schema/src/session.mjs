import * as Session from "./session.mjs";
import { ID as ID$1 } from './agent.mjs';
import { Ref as Ref$1 } from './location.mjs';
import { Ref } from './model.mjs';
import { ID as ID$2 } from './project.mjs';
import { optional, RelativePath, DateTimeUtcFromMillis, AbsolutePath, statics } from './schema.mjs';
import './session-event.mjs';
import { SessionID } from './session-id.mjs';
import { SessionMetadata } from './session-metadata.mjs';
import { USD } from './money.mjs';
import { Ruleset } from './permission.mjs';
import { Info as Info$1 } from './token-usage.mjs';
import { Revert } from './session-revert.mjs';
import { Boundary } from './session-fork.mjs';
import { Struct, String, Literals, decodeTo, Boolean, optional as optional$1, Union, Null, encodeTo, Literal, fromJsonString, encodeSync, decodeUnknownEffect, brand, annotate, Finite } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { transform } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/SchemaGetter.mjs';
import { make } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/SchemaParser.mjs';
import { suspend, fail, mapError } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { decodeString, encode } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/encoding/Base64Url.mjs';
import { isFailure } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Result.mjs';

const ID = SessionID;
const Metadata = SessionMetadata;
const ForkBoundary = Boundary;
const Info = Struct({
  id: ID,
  parentID: ID.pipe(optional),
  fork: Struct({
    sessionID: ID,
    boundary: ForkBoundary
  }).pipe(optional),
  projectID: ID$2,
  agent: ID$1.pipe(optional),
  model: Ref.pipe(optional),
  cost: USD,
  tokens: Info$1,
  /** Outcome of the last completed execution, recorded at `time.idle`. Absent until a run reaches a terminal transition. */
  outcome: Literals(["succeeded", "failed", "interrupted"]).pipe(optional),
  time: Struct({
    created: DateTimeUtcFromMillis,
    updated: DateTimeUtcFromMillis,
    /** Start of the most recent execution. While it runs, `idle` still holds the previous execution's end. Resuming after a restart starts a new execution. */
    busy: DateTimeUtcFromMillis.pipe(optional),
    /** End of the most recent completed execution. */
    idle: DateTimeUtcFromMillis.pipe(optional),
    viewed: DateTimeUtcFromMillis.pipe(optional),
    archived: DateTimeUtcFromMillis.pipe(optional)
  }),
  title: String.pipe(optional),
  location: Ref$1,
  subpath: RelativePath.pipe(optional),
  metadata: Metadata.pipe(optional),
  /** Evaluated after the agent's rules; the last matching rule wins. */
  permissions: Ruleset.pipe(optional),
  revert: Revert.pipe(optional)
}).annotate({ identifier: "Session.Info" });
const ListAnchor = Struct({
  id: ID,
  time: Finite,
  direction: Literals(["previous", "next"])
}).annotate({ identifier: "Session.ListAnchor" });
const ListFilterFields = {
  order: Literals(["asc", "desc"]).pipe(optional$1).annotate({
    description: "Session order for the first page. Use desc for newest first or asc for oldest first."
  }),
  search: String.pipe(optional$1),
  parentID: Union([
    ID,
    Null.pipe(
      encodeTo(Literal("null"), {
        decode: transform(() => null),
        encode: transform(() => "null")
      })
    )
  ]).annotate({ description: "Filter by parent session. Use null to return only root sessions." }).pipe(optional$1),
  archived: Literals(["true", "false"]).pipe(
    decodeTo(Boolean, {
      decode: transform((value) => value === "true"),
      encode: transform((value) => value ? "true" : "false")
    })
  ).annotate({
    description: "Filter by archive state. Use true to return only archived sessions or false to exclude them. Omit to include both."
  }).pipe(optional$1)
};
const ListFilter = Struct({
  ...ListFilterFields,
  directory: AbsolutePath.pipe(optional$1),
  project: ID$2.pipe(optional$1),
  subpath: RelativePath.pipe(optional$1)
}).annotate({ identifier: "Session.ListFilter" });
const ListCursorInput = Union([
  Struct({ ...ListFilterFields, directory: AbsolutePath, anchor: ListAnchor }),
  Struct({
    ...ListFilterFields,
    project: ID$2,
    subpath: RelativePath.pipe(optional$1),
    anchor: ListAnchor
  }),
  Struct({ ...ListFilterFields, anchor: ListAnchor })
]);
const ListCursorJson = fromJsonString(ListCursorInput);
const encodeListCursor = encodeSync(ListCursorJson);
const decodeListCursor = decodeUnknownEffect(ListCursorJson);
const ListCursor = String.pipe(
  brand("SessionsCursor"),
  annotate({
    identifier: "SessionsCursor",
    description: "Opaque pagination cursor returned as cursor.previous or cursor.next in the previous response."
  }),
  statics((schema) => {
    const make$1 = make(schema);
    return {
      make: (input) => make$1(encode(encodeListCursor(input))),
      parse: (input) => suspend(() => {
        const result = decodeString(input);
        return isFailure(result) ? fail("Invalid cursor") : decodeListCursor(result.success).pipe(mapError(() => "Invalid cursor"));
      })
    };
  })
);

export { ForkBoundary, ID, Info, ListAnchor, ListCursor, ListFilter, Metadata, Revert };
