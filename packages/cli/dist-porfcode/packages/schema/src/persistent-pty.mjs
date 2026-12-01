import * as PersistentPty from "./persistent-pty.mjs";
import { ephemeral, inventory } from './event.mjs';
import { Info as Info$1, ID as ID$1 } from './pty.mjs';
import { NonNegativeInt, PositiveInt, optional } from './schema.mjs';
import { ID } from './session.mjs';
import { Struct, NullOr, String, Record, Array as ArraySchema, isLessThanOrEqualTo, Number, Uint8Array } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Info = Struct({
  ...Info$1.fields,
  sessionID: ID,
  userTitle: NullOr(String),
  foregroundProcess: NullOr(String),
  size: Struct({ cols: PositiveInt, rows: PositiveInt }),
  output: Struct({ head: NonNegativeInt, tail: NonNegativeInt })
}).annotate({ identifier: "PersistentPty.Info" });
const Handoff = Struct({
  directory: String,
  instanceID: String,
  ticket: String,
  expiresAt: Number
}).annotate({ identifier: "PersistentPty.Handoff" });
const CreateInput = Struct({
  command: optional(String),
  args: ArraySchema(String),
  cwd: optional(String),
  title: String,
  env: Record(String, String),
  size: optional(Struct({ cols: PositiveInt, rows: PositiveInt }))
}).annotate({ identifier: "PersistentPty.CreateInput" });
const UpdateInput = Struct({
  attachmentID: optional(String),
  size: optional(Struct({ cols: PositiveInt, rows: PositiveInt })),
  title: optional(NullOr(String))
}).annotate({ identifier: "PersistentPty.UpdateInput" });
const Snapshot = Struct({
  info: Info,
  text: String,
  checkpoint: Uint8Array,
  cursor: Struct({ x: NonNegativeInt, y: NonNegativeInt })
}).annotate({ identifier: "PersistentPty.Snapshot" });
const ReadLines = PositiveInt.check(isLessThanOrEqualTo(65535)).annotate({
  identifier: "PersistentPty.ReadLines"
});
const ReadResult = Struct({
  ptyID: ID$1,
  title: String,
  cwd: String,
  foregroundProcess: NullOr(String),
  screen: Struct({
    text: String,
    cols: PositiveInt,
    rows: PositiveInt,
    cursor: Snapshot.fields.cursor
  })
}).annotate({ identifier: "PersistentPty.ReadResult" });
const Added = ephemeral({ type: "persistent-pty.added", schema: { sessionID: ID, terminal: Info } });
const Removed = ephemeral({ type: "persistent-pty.removed", schema: { sessionID: ID, ptyID: ID$1 } });
const Updated = ephemeral({ type: "persistent-pty.updated", schema: { sessionID: ID, terminal: Info } });
const Event = { Definitions: inventory(Added, Removed, Updated) };

export { Added, CreateInput, Event, Handoff, Info, ReadLines, ReadResult, Removed, Snapshot, UpdateInput, Updated };
