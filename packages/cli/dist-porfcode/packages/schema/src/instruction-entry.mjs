import * as InstructionEntry from "./instruction-entry.mjs";
import { String, isPattern, Struct, Json, Array as ArraySchema, TaggedError, Int, Boolean } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Key = String.check(isPattern(/^[a-z0-9][a-z0-9._-]*$/u)).annotate({
  identifier: "InstructionEntry.Key",
  description: "Instruction entry key (lowercase alphanumerics plus . _ -)"
});
const Info = Struct({
  key: Key,
  value: Json.annotate({ description: "JSON value attached to the session's instructions" })
}).annotate({ identifier: "InstructionEntry.Info" });
const Snapshot = ArraySchema(
  Struct({
    ...Info.fields,
    removed: Boolean
  })
).annotate({ identifier: "InstructionEntry.Snapshot" });
const MaxValueBytes = 256 * 1024;
class ValueTooLargeError extends TaggedError()(
  "InstructionEntryValueTooLargeError",
  {
    actualBytes: Int,
    maxBytes: Int,
    message: String
  },
  { httpApiStatus: 413 }
) {
}

export { Info, Key, MaxValueBytes, Snapshot, ValueTooLargeError };
