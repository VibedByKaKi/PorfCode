import * as Space from "./space.mjs";
import { inventory, ephemeral } from './event.mjs';
import { NonNegativeInt, optional } from './schema.mjs';
import { String, isPattern, isMinLength, isMaxLength, Struct, NullOr, Union, toTaggedUnion, annotate, tag, Array as ArraySchema } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Name = String.check(isPattern(/^[A-Za-z0-9._-]{1,128}$/u)).annotate({
  identifier: "Space.Name",
  description: "Client-chosen namespace: 1-128 letters, digits, '.', '_' or '-'."
});
const Key = String.check(isMinLength(1), isMaxLength(1024)).annotate({
  identifier: "Space.Key"
});
const Value = String.annotate({ identifier: "Space.Value" });
const MaxValueBytes = 1024 * 1024;
const Entry = Struct({ key: Key, value: Value }).annotate({ identifier: "Space.Entry" });
const Change = Struct({ space: Name, key: Key, value: NullOr(Value) }).annotate({
  identifier: "Space.Change"
});
const MaxChanges = 1024;
const MaxSpaces = 100;
const Revision = NonNegativeInt.annotate({ identifier: "Space.Revision" });
const Epoch = String.annotate({ identifier: "Space.Epoch" });
const Cursor = String.annotate({ identifier: "Space.Cursor" });
const page = {
  space: Name,
  epoch: Epoch,
  revision: Revision,
  entries: ArraySchema(Entry),
  cursor: Cursor.annotate({ description: "Covers every change up to this page; save it to subscribe or sync from." }),
  next: optional(Cursor).annotate({ description: "Present while more pages remain: sync again with it as `cursor`." })
};
const Snapshot = Struct({ type: tag("snapshot"), ...page }).annotate({
  identifier: "Space.Snapshot"
});
const Delta = Struct({ type: tag("delta"), ...page, deleted: ArraySchema(Key) }).annotate({
  identifier: "Space.Delta"
});
const Page = Union([Snapshot, Delta]).pipe(
  toTaggedUnion("type"),
  annotate({ identifier: "Space.Page" })
);
const Resync = ephemeral({ type: "experimental.space.resync", schema: { space: Name } });
const Updated = ephemeral({
  type: "experimental.space.updated",
  schema: { space: Name, key: Key, value: Value, revision: Revision }
});
const Deleted = ephemeral({
  type: "experimental.space.deleted",
  schema: { space: Name, key: Key, revision: Revision }
});
const Event = {
  Resync,
  Updated,
  Deleted,
  Definitions: inventory(Resync, Updated, Deleted)
};

export { Change, Cursor, Delta, Entry, Epoch, Event, Key, MaxChanges, MaxSpaces, MaxValueBytes, Name, Page, Revision, Snapshot, Value };
