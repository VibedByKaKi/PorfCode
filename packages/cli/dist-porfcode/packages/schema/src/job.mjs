import * as Job from "./job.mjs";
import { inventory, ephemeral } from './event.mjs';
import { optional } from './schema.mjs';
import { SessionID } from './session-id.mjs';
import { Union, toTaggedUnion, annotate, Struct, String, tag, Literals, Finite } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Kind = Literals(["shell", "subagent", "image", "video", "codemode"]).annotate({
  identifier: "Job.Kind"
});
const Status = Literals(["running", "completed", "error", "cancelled"]).annotate({
  identifier: "Job.Status"
});
const Time = Struct({
  started: Finite.annotate({ description: "Start time in milliseconds since the Unix epoch" }),
  completed: optional(Finite).annotate({
    description: "Completion time in milliseconds since the Unix epoch"
  })
}).annotate({ identifier: "Job.Time" });
const Base = {
  id: String,
  sessionID: SessionID,
  status: Status,
  title: optional(String),
  time: Time
};
const Shell = Struct({
  kind: tag("shell"),
  ...Base,
  shellID: String,
  command: String
}).annotate({ identifier: "Job.Shell" });
const Subagent = Struct({
  kind: tag("subagent"),
  ...Base,
  childSessionID: SessionID,
  agent: String,
  description: String
}).annotate({ identifier: "Job.Subagent" });
const Image = Struct({
  kind: tag("image"),
  ...Base,
  path: String,
  model: String
}).annotate({ identifier: "Job.Image" });
const Video = Struct({
  kind: tag("video"),
  ...Base,
  path: String
}).annotate({ identifier: "Job.Video" });
const CodeMode = Struct({ kind: tag("codemode"), ...Base }).annotate({
  identifier: "Job.CodeMode"
});
const Info = Union([Shell, Subagent, Image, Video, CodeMode]).pipe(
  toTaggedUnion("kind"),
  annotate({ identifier: "Job.Info" })
);
const Updated = ephemeral({ type: "experimental.job.updated", schema: { info: Info } });
const Event = { Updated, Definitions: inventory(Updated) };

export { CodeMode, Event, Image, Info, Kind, Shell, Status, Subagent, Time, Video };
