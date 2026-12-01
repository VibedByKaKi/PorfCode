import * as Pty from "./pty.mjs";
import { statics, optional, NonNegativeInt, PositiveInt } from './schema.mjs';
import { ephemeral, inventory } from './event.mjs';
import { ascending } from './identifier.mjs';
import { String, isStartingWith, brand, annotate, Struct, Literals, Array as ArraySchema, Record } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const IDSchema = String.check(isStartingWith("pty")).pipe(
  brand("PtyID"),
  annotate({ identifier: "Pty.ID" })
);
const ID = IDSchema.pipe(
  statics((schema) => {
    const create = () => schema.make("pty_" + ascending());
    return {
      create,
      ascending: (id) => id === void 0 ? create() : schema.make(id)
    };
  })
);
const Info = Struct({
  id: ID,
  title: String,
  command: String,
  args: ArraySchema(String),
  cwd: String,
  status: Literals(["running", "exited"]),
  pid: NonNegativeInt,
  exitCode: optional(NonNegativeInt)
}).annotate({ identifier: "Pty" });
const Created = ephemeral({ type: "pty.created", schema: { info: Info } });
const Updated = ephemeral({ type: "pty.updated", schema: { info: Info } });
const Exited = ephemeral({ type: "pty.exited", schema: { id: ID, exitCode: NonNegativeInt } });
const Deleted = ephemeral({ type: "pty.deleted", schema: { id: ID } });
const Event = { Created, Updated, Exited, Deleted, Definitions: inventory(Created, Updated, Exited, Deleted) };
const CreateInput = Struct({
  command: optional(String),
  args: optional(ArraySchema(String)),
  cwd: optional(String),
  title: optional(String),
  env: optional(Record(String, String))
});
const UpdateInput = Struct({
  title: optional(String),
  size: optional(
    Struct({
      rows: PositiveInt,
      cols: PositiveInt
    })
  )
});

export { CreateInput, Event, ID, Info, UpdateInput };
