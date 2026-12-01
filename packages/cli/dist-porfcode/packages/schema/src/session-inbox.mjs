import * as SessionInbox from "./session-inbox.mjs";
import { Ref } from './location.mjs';
import { ID } from './project.mjs';
import { Prompt, Attachment } from './prompt.mjs';
import { optional, RelativePath, DateTimeUtcFromMillis } from './schema.mjs';
import { SessionID } from './session-id.mjs';
import { ID as ID$1 } from './session-message.mjs';
import { Literals, Struct, Record, Unknown, String, Array as ArraySchema, tag, Union, toTaggedUnion, annotate } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Delivery = Literals(["steer", "queue"]).annotate({
  identifier: "Session.Inbox.Delivery",
  description: "steer delivers before the agent's next model call, even mid-work. queue waits until the agent finishes its current work, then delivers one queued item at a time. Sending defaults to steer."
});
const UserPayload = Struct({
  ...Prompt.fields,
  metadata: Record(String, Unknown).pipe(optional)
}).annotate({ identifier: "Session.Inbox.UserPayload" });
const MediaUserPayload = Struct({
  ...UserPayload.fields,
  files: ArraySchema(Attachment).pipe(optional)
}).annotate({ identifier: "Session.Inbox.MediaUserPayload" });
const SyntheticPayload = Struct({
  text: String,
  description: String.pipe(optional),
  metadata: Record(String, Unknown).pipe(optional)
}).annotate({ identifier: "Session.Inbox.SyntheticPayload" });
const CompactionPayload = Struct({}).annotate({ identifier: "Session.Inbox.CompactionPayload" });
const MovePayload = Struct({
  location: Ref,
  projectID: ID,
  subpath: RelativePath.pipe(optional)
}).annotate({ identifier: "Session.Inbox.MovePayload" });
const UserItem = Struct({ type: tag("user"), payload: UserPayload, delivery: Delivery });
const SyntheticItem = Struct({ type: tag("synthetic"), payload: SyntheticPayload, delivery: Delivery });
const CompactionItem = Struct({
  type: tag("compaction"),
  payload: CompactionPayload,
  delivery: Delivery
});
const MoveItem = Struct({ type: tag("move"), payload: MovePayload, delivery: Delivery });
const Item = Union([UserItem, SyntheticItem, CompactionItem, MoveItem]).pipe(
  toTaggedUnion("type"),
  annotate({ identifier: "Session.Inbox.Item" })
);
const Enqueued = {
  id: ID$1,
  sessionID: SessionID,
  time: Struct({ created: DateTimeUtcFromMillis })
};
const User = Struct({ ...Enqueued, ...UserItem.fields }).annotate({ identifier: "Session.Inbox.User" });
const MediaUser = Struct({ ...User.fields, payload: MediaUserPayload }).annotate({
  identifier: "Session.Inbox.MediaUser"
});
const Synthetic = Struct({ ...Enqueued, ...SyntheticItem.fields }).annotate({
  identifier: "Session.Inbox.Synthetic"
});
const Compaction = Struct({ ...Enqueued, ...CompactionItem.fields }).annotate({
  identifier: "Session.Inbox.Compaction"
});
const Move = Struct({ ...Enqueued, ...MoveItem.fields }).annotate({ identifier: "Session.Inbox.Move" });
const Info = Union([User, Synthetic, Compaction, Move]).pipe(
  toTaggedUnion("type"),
  annotate({ identifier: "Session.Inbox.Info" })
);
Union([MediaUser, Synthetic, Compaction, Move]).pipe(
  toTaggedUnion("type"),
  annotate({ identifier: "Session.Inbox.MediaInfo" })
);

export { Compaction, CompactionPayload, Delivery, Info, Item, MediaUser, MediaUserPayload, Move, MovePayload, Synthetic, SyntheticPayload, User, UserPayload };
