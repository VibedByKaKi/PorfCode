import * as SessionMessage from "./session-message.mjs";
import { statics, optional, RelativePath, DateTimeUtcFromMillis, PositiveInt } from './schema.mjs';
import { Content } from './tool.mjs';
import { Ref as Ref$1 } from './location.mjs';
import { Ref } from './model.mjs';
import { ID as ID$2 } from './project.mjs';
import { Prompt, Attachment } from './prompt.mjs';
import { ascending } from './identifier.mjs';
import { Output, Status, ID as ID$5 } from './shell.mjs';
import { FinishReason } from './llm.mjs';
import { Error } from './session-error.mjs';
import { ID as ID$1 } from './agent.mjs';
import { Name, ID as ID$4 } from './skill.mjs';
import { USD } from './money.mjs';
import { ID as ID$3 } from './snapshot.mjs';
import { Info as Info$1 } from './token-usage.mjs';
import { String, isStartingWith, brand, annotate, Struct, Record, Unknown, tag, Array as ArraySchema, Number, Json, NonEmptyArray, Union, toTaggedUnion, Boolean, toEncoded, Literals } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const ID = String.check(isStartingWith("msg_")).pipe(
  brand("Session.Message.ID"),
  annotate({ identifier: "Session.Message.ID" }),
  statics((schema) => ({
    create: () => schema.make("msg_" + ascending()),
    fromEvent: (eventID) => schema.make(eventID.replace(/^evt_/, "msg_"))
  }))
);
const Base = {
  id: ID,
  metadata: Record(String, Unknown).pipe(optional),
  time: Struct({ created: DateTimeUtcFromMillis })
};
const Native = Record(String, Unknown).annotate({
  identifier: "Session.Message.Native"
});
const AgentSelected = Struct({
  ...Base,
  type: tag("agent-switched"),
  agent: ID$1,
  previous: ID$1.pipe(optional)
}).annotate({ identifier: "Session.Message.AgentSelected" });
const ModelSelected = Struct({
  ...Base,
  type: tag("model-switched"),
  model: Ref,
  previous: Ref.pipe(optional)
}).annotate({ identifier: "Session.Message.ModelSelected" });
const LocationSwitched = Struct({
  ...Base,
  type: tag("location-switched"),
  location: Ref$1,
  projectID: ID$2.pipe(optional),
  subpath: RelativePath.pipe(optional),
  previous: Struct({
    location: Ref$1,
    projectID: ID$2.pipe(optional),
    subpath: RelativePath.pipe(optional)
  }).pipe(optional)
}).annotate({ identifier: "Session.Message.LocationSwitched" });
const User = Struct({
  ...Base,
  /** Read by the session search index's SQL (`packages/core/src/session/search-index.ts`); a rename needs its `Version` bumped. */
  text: Prompt.fields.text,
  files: Prompt.fields.files,
  agents: Prompt.fields.agents,
  skills: Prompt.fields.skills,
  type: tag("user")
}).annotate({ identifier: "Session.Message.User" });
const MediaUser = Struct({
  ...User.fields,
  files: ArraySchema(Attachment).pipe(optional)
}).annotate({ identifier: "Session.Message.MediaUser" });
const Synthetic = Struct({
  ...Base,
  text: String,
  description: String.pipe(optional),
  type: tag("synthetic")
}).annotate({ identifier: "Session.Message.Synthetic" });
const System = Struct({
  ...Base,
  type: tag("system"),
  /** The model-facing update text, frozen at emit time. */
  text: String,
  /** A short human-readable summary for transcript display. */
  description: String.pipe(optional)
}).annotate({ identifier: "Session.Message.System" });
const Skill = Struct({
  ...Base,
  type: tag("skill"),
  skill: ID$4,
  name: Name,
  text: String
}).annotate({ identifier: "Session.Message.Skill" });
const Shell = Struct({
  ...Base,
  type: tag("shell"),
  shellID: ID$5,
  command: String,
  status: Status,
  exit: Number.pipe(optional),
  output: Output.pipe(optional),
  time: Struct({
    created: DateTimeUtcFromMillis,
    completed: DateTimeUtcFromMillis.pipe(optional)
  })
}).annotate({ identifier: "Session.Message.Shell" });
const ToolStateStreaming = Struct({
  status: tag("streaming"),
  input: String
}).annotate({ identifier: "Session.Message.ToolState.Streaming" });
const ToolStateRunning = Struct({
  status: tag("running"),
  input: Record(String, Unknown),
  metadata: Record(String, Json)
}).annotate({ identifier: "Session.Message.ToolState.Running" });
const ToolStateCompleted = Struct({
  status: tag("completed"),
  input: Record(String, Unknown),
  content: NonEmptyArray(Content),
  metadata: Record(String, Json).pipe(optional)
}).annotate({ identifier: "Session.Message.ToolState.Completed" });
const ToolStateError = Struct({
  status: tag("error"),
  input: Record(String, Unknown),
  error: Error,
  content: NonEmptyArray(Content).pipe(optional),
  metadata: Record(String, Json).pipe(optional)
}).annotate({ identifier: "Session.Message.ToolState.Error" });
const ToolState = Union([ToolStateStreaming, ToolStateRunning, ToolStateCompleted, ToolStateError]).pipe(
  toTaggedUnion("status")
);
const AssistantTool = Struct({
  type: tag("tool"),
  id: String,
  name: String,
  executed: Boolean.pipe(optional),
  native: Native.pipe(optional),
  state: ToolState,
  time: Struct({
    created: DateTimeUtcFromMillis,
    ran: DateTimeUtcFromMillis.pipe(optional),
    completed: DateTimeUtcFromMillis.pipe(optional)
  })
}).annotate({ identifier: "Session.Message.Assistant.Tool" });
const AssistantText = Struct({
  type: tag("text"),
  /** Read by the session search index's SQL (`packages/core/src/session/search-index.ts`); a rename needs its `Version` bumped. */
  text: String,
  native: Native.pipe(optional)
}).annotate({ identifier: "Session.Message.Assistant.Text" });
const AssistantReasoning = Struct({
  type: tag("reasoning"),
  text: String,
  native: Native.pipe(optional),
  time: Struct({
    created: DateTimeUtcFromMillis,
    completed: DateTimeUtcFromMillis.pipe(optional)
  }).pipe(optional)
}).annotate({ identifier: "Session.Message.Assistant.Reasoning" });
const AssistantContent = Union([AssistantText, AssistantReasoning, AssistantTool]).pipe(
  toTaggedUnion("type")
);
const AssistantContentEncoded = toEncoded(AssistantContent).annotate({
  identifier: "Session.Message.AssistantContent.Encoded"
});
const AssistantRetry = Struct({
  attempt: PositiveInt,
  at: DateTimeUtcFromMillis,
  error: Error
}).annotate({ identifier: "Session.Message.Assistant.Retry" });
const Assistant = Struct({
  ...Base,
  type: tag("assistant"),
  agent: ID$1,
  model: Ref,
  /** Read by the session search index's SQL (`packages/core/src/session/search-index.ts`); a rename needs its `Version` bumped. */
  content: AssistantContent.pipe(ArraySchema),
  snapshot: Struct({
    start: ID$3.pipe(optional),
    end: ID$3.pipe(optional),
    files: ArraySchema(RelativePath).pipe(optional)
  }).pipe(optional),
  finish: FinishReason.pipe(optional),
  rawFinish: String.pipe(optional),
  /** Step-level native data, such as a provider's reason for blocking a response. */
  native: Native.pipe(optional),
  cost: USD.pipe(optional),
  tokens: Info$1.pipe(optional),
  error: Error.pipe(optional),
  retry: AssistantRetry.pipe(optional),
  time: Struct({
    created: DateTimeUtcFromMillis,
    /** When the provider streamed the first output token, before the rest of the response. */
    firstToken: DateTimeUtcFromMillis.pipe(optional),
    /** When the provider response body ended, before tool settlement. */
    streamed: DateTimeUtcFromMillis.pipe(optional),
    /** The session search index waits for this before indexing the message (`search-index.ts`). */
    completed: DateTimeUtcFromMillis.pipe(optional)
  })
}).annotate({ identifier: "Session.Message.Assistant" });
const CompactionBase = { type: tag("compaction"), ...Base };
const CompactionUsage = {
  cost: USD.pipe(optional),
  tokens: Info$1.pipe(optional)
};
const CompactionRunning = Struct({
  ...CompactionBase,
  status: tag("running"),
  reason: Literals(["auto", "manual"]),
  summary: String
}).annotate({ identifier: "Session.Message.Compaction.Running" });
const CompactionCompleted = Struct({
  ...CompactionBase,
  status: tag("completed"),
  reason: Literals(["auto", "manual"]),
  model: Ref.pipe(optional),
  /** A provider compaction stores its replacement window in `native.messages`, replayed instead of `summary`. */
  native: Native.pipe(optional),
  /** Read by the session search index's SQL (`packages/core/src/session/search-index.ts`); a rename needs its `Version` bumped. */
  summary: String,
  ...CompactionUsage
}).annotate({ identifier: "Session.Message.Compaction.Completed" });
const CompactionFailed = Struct({
  ...CompactionBase,
  status: tag("failed"),
  reason: Literals(["auto", "manual"]),
  error: Error,
  ...CompactionUsage
}).annotate({ identifier: "Session.Message.Compaction.Failed" });
const Compaction = Union([CompactionRunning, CompactionCompleted, CompactionFailed]).pipe(
  toTaggedUnion("status"),
  annotate({ identifier: "Session.Message.Compaction" })
);
const Idle = Struct({
  ...Base,
  type: tag("idle"),
  outcome: Literals(["succeeded", "failed", "interrupted"]),
  error: Error.pipe(optional)
}).annotate({ identifier: "Session.Message.Idle" });
const Info = Union([
  AgentSelected,
  ModelSelected,
  LocationSwitched,
  User,
  Synthetic,
  System,
  Skill,
  Shell,
  Assistant,
  Compaction,
  Idle
]).annotate({ identifier: "Session.Message.Info" });
const MediaInfo = Union([
  AgentSelected,
  ModelSelected,
  LocationSwitched,
  MediaUser,
  Synthetic,
  System,
  Skill,
  Shell,
  Assistant,
  Compaction,
  Idle
]).annotate({ identifier: "Session.Message.MediaInfo" });

export { AgentSelected, Assistant, AssistantContent, AssistantContentEncoded, AssistantReasoning, AssistantRetry, AssistantText, AssistantTool, Compaction, CompactionCompleted, CompactionFailed, CompactionRunning, ID, Idle, Info, LocationSwitched, MediaInfo, MediaUser, ModelSelected, Native, Shell, Skill, Synthetic, System, ToolState, ToolStateCompleted, ToolStateError, ToolStateRunning, ToolStateStreaming, User };
