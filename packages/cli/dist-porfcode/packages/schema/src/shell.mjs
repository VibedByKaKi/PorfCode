import * as Shell from "./shell.mjs";
import { statics, optional, NonNegativeInt } from './schema.mjs';
import { ephemeral, inventory } from './event.mjs';
import { ascending } from './identifier.mjs';
import { String, isStartingWith, brand, annotate, Literals, Struct, Finite, Record, Unknown, Boolean } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const IDSchema = String.check(isStartingWith("sh_")).pipe(
  brand("Shell.ID"),
  annotate({ identifier: "Shell.ID" })
);
const ID = IDSchema.pipe(
  statics((schema) => {
    const create = () => schema.make("sh_" + ascending());
    return {
      create,
      ascending: (id) => id === void 0 ? create() : schema.make(id)
    };
  })
);
const Status = Literals(["running", "exited", "timeout", "killed"]);
const Time = Struct({
  started: Finite.annotate({ description: "Start time in milliseconds since the Unix epoch" }),
  completed: optional(Finite).annotate({
    description: "Completion time in milliseconds since the Unix epoch"
  })
});
const Metadata = Record(String, Unknown);
const Info = Struct({
  id: ID,
  status: Status,
  command: String,
  cwd: String,
  shell: String,
  // Absolute path of the file capturing combined stdout/stderr. Page through it via `output`.
  file: String,
  pid: optional(NonNegativeInt),
  exit: optional(Finite),
  signal: optional(String),
  // Always present; defaults to an empty object when the creator supplies no metadata.
  metadata: Metadata,
  time: Time
}).annotate({ identifier: "Shell.Info" });
const Created = ephemeral({ type: "shell.created", schema: { info: Info } });
const Exited = ephemeral({ type: "shell.exited", schema: { id: ID, exit: optional(Finite), status: Status } });
const Deleted = ephemeral({ type: "shell.deleted", schema: { id: ID } });
const Event = { Created, Exited, Deleted, Definitions: inventory(Created, Exited, Deleted) };
const CreateInput = Struct({
  command: String,
  cwd: optional(String),
  timeout: optional(NonNegativeInt),
  metadata: optional(Metadata)
});
const OutputInput = Struct({
  cursor: optional(
    NonNegativeInt.annotateKey({
      description: "Byte offset to read from, such as the cursor of the previous page. Defaults to 0."
    })
  ),
  limit: optional(NonNegativeInt.annotateKey({ description: "Maximum number of bytes to return. Defaults to 65536." }))
});
const Output = Struct({
  output: String,
  // Absolute cursor after this page. Equals `size` once fully caught up.
  cursor: NonNegativeInt,
  // Total bytes captured so far. A consumer has more to page while `cursor < size`.
  size: NonNegativeInt,
  truncated: Boolean
});

export { CreateInput, Event, ID, Info, Metadata, Output, OutputInput, Status, Time };
