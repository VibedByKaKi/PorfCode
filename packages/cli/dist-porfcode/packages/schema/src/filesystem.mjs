import * as FileSystem from "./filesystem.mjs";
import { NonNegativeInt, PositiveInt, RelativePath, AbsolutePath, optional } from './schema.mjs';
import { inventory, ephemeral } from './event.mjs';
import { String, Literals, Struct, Array as ArraySchema, Class } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Changed = ephemeral({
  type: "filesystem.changed",
  schema: {
    file: String,
    event: Literals(["add", "change", "unlink"])
  }
});
const Event = { Changed, Definitions: inventory(Changed) };
const Entry = Struct({
  path: RelativePath,
  type: Literals(["file", "directory"])
}).annotate({ identifier: "FileSystem.Entry" });
const Submatch = Struct({
  text: String,
  start: NonNegativeInt,
  end: NonNegativeInt
}).annotate({ identifier: "FileSystem.Submatch" });
const Match = Struct({
  entry: Entry,
  line: PositiveInt,
  offset: NonNegativeInt,
  text: String,
  submatches: ArraySchema(Submatch)
}).annotate({ identifier: "FileSystem.Match" });
class FindInput extends Class("FileSystem.FindInput")({
  query: String,
  type: Literals(["file", "directory"]).pipe(optional),
  limit: PositiveInt.pipe(optional)
}) {
}
const Write = Struct({
  path: AbsolutePath
}).annotate({ identifier: "FileSystem.Write" });

export { Entry, Event, FindInput, Match, Submatch, Write };
