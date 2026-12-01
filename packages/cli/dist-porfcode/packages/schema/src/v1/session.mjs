import * as SessionV1 from "./session.mjs";
import { durable, ephemeral, inventory } from '../event.mjs';
import { ID as ID$2 } from '../project.mjs';
import { ID as ID$1 } from '../provider.mjs';
import { ID } from '../model.mjs';
import { statics, NonNegativeInt, optional as optional$1 } from '../schema.mjs';
import { ascending } from '../identifier.mjs';
import { SessionID } from '../session-id.mjs';
import { WorkspaceID } from '../workspace-id.mjs';
import { Ruleset } from './permission.mjs';
import { LegacyInfo } from '../file-diff.mjs';
import { Finite, isGreaterThanOrEqualTo, String, isStartingWith, brand, optional, Record, Class, Literal, withDecodingDefault, Any, Union, Struct, Array as ArraySchema, Boolean } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { succeed } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const Timestamp = Finite.check(isGreaterThanOrEqualTo(0));
const MessageID = String.check(isStartingWith("msg")).pipe(
  brand("SessionV1.MessageID"),
  statics((schema) => ({ ascending: (id) => schema.make(id ?? "msg_" + ascending()) }))
);
const PartID = String.check(isStartingWith("prt")).pipe(
  brand("SessionV1.PartID"),
  statics((schema) => ({ ascending: (id) => schema.make(id ?? "prt_" + ascending()) }))
);
const namedError = (name, fields) => {
  const schema = Struct({ name: Literal(name), data: Struct(fields) }).annotate({
    identifier: name
  });
  return { Schema: schema, EffectSchema: schema };
};
const OutputLengthError = namedError("MessageOutputLengthError", {});
const AuthError = namedError("ProviderAuthError", {
  providerID: String,
  message: String
});
const AbortedError = namedError("MessageAbortedError", { message: String });
const StructuredOutputError = namedError("StructuredOutputError", {
  message: String,
  retries: NonNegativeInt
});
const APIError = namedError("APIError", {
  message: String,
  statusCode: optional(NonNegativeInt),
  isRetryable: Boolean,
  responseHeaders: optional(Record(String, String)),
  responseBody: optional(String),
  metadata: optional(Record(String, String))
});
const ContextOverflowError = namedError("ContextOverflowError", {
  message: String,
  responseBody: optional(String)
});
const ContentFilterError = namedError("ContentFilterError", {
  message: String
});
class OutputFormatText extends Class("OutputFormatText")({
  type: Literal("text")
}) {
}
class OutputFormatJsonSchema extends Class("OutputFormatJsonSchema")({
  type: Literal("json_schema"),
  schema: Record(String, Any).annotate({ identifier: "SessionV1.JSONSchema" }),
  retryCount: NonNegativeInt.pipe(optional, withDecodingDefault(succeed(2)))
}) {
}
const Format = Union([OutputFormatText, OutputFormatJsonSchema]).annotate({
  discriminator: "type",
  identifier: "SessionV1.OutputFormat"
});
const partBase = {
  id: PartID,
  sessionID: SessionID,
  messageID: MessageID
};
const SnapshotPart = Struct({
  ...partBase,
  type: Literal("snapshot"),
  snapshot: String
}).annotate({ identifier: "SessionV1.SnapshotPart" });
const PatchPart = Struct({
  ...partBase,
  type: Literal("patch"),
  hash: String,
  files: ArraySchema(String)
}).annotate({ identifier: "SessionV1.PatchPart" });
const TextPart = Struct({
  ...partBase,
  type: Literal("text"),
  text: String,
  synthetic: optional(Boolean),
  ignored: optional(Boolean),
  time: optional(
    Struct({
      start: NonNegativeInt,
      end: optional(NonNegativeInt)
    })
  ),
  metadata: optional(Record(String, Any))
}).annotate({ identifier: "SessionV1.TextPart" });
const ReasoningPart = Struct({
  ...partBase,
  type: Literal("reasoning"),
  text: String,
  metadata: optional(Record(String, Any)),
  time: Struct({
    start: NonNegativeInt,
    end: optional(NonNegativeInt)
  })
}).annotate({ identifier: "SessionV1.ReasoningPart" });
const filePartSourceBase = {
  text: Struct({
    value: String,
    start: Finite,
    end: Finite
  }).annotate({ identifier: "SessionV1.FilePartSourceText" })
};
const Range = Struct({
  start: Struct({ line: NonNegativeInt, character: NonNegativeInt }),
  end: Struct({ line: NonNegativeInt, character: NonNegativeInt })
}).annotate({ identifier: "SessionV1.Range" });
const FileSource = Struct({
  ...filePartSourceBase,
  type: Literal("file"),
  path: String
}).annotate({ identifier: "SessionV1.FileSource" });
const SymbolSource = Struct({
  ...filePartSourceBase,
  type: Literal("symbol"),
  path: String,
  range: Range,
  name: String,
  kind: NonNegativeInt
}).annotate({ identifier: "SessionV1.SymbolSource" });
const ResourceSource = Struct({
  ...filePartSourceBase,
  type: Literal("resource"),
  clientName: String,
  uri: String
}).annotate({ identifier: "SessionV1.ResourceSource" });
const FilePartSource = Union([FileSource, SymbolSource, ResourceSource]).annotate({
  discriminator: "type",
  identifier: "SessionV1.FilePartSource"
});
const FilePart = Struct({
  ...partBase,
  type: Literal("file"),
  mime: String,
  filename: optional(String),
  url: String,
  source: optional(FilePartSource)
}).annotate({ identifier: "SessionV1.FilePart" });
const AgentPart = Struct({
  ...partBase,
  type: Literal("agent"),
  name: String,
  source: optional(
    Struct({
      value: String,
      start: NonNegativeInt,
      end: NonNegativeInt
    })
  )
}).annotate({ identifier: "SessionV1.AgentPart" });
const CompactionPart = Struct({
  ...partBase,
  type: Literal("compaction"),
  auto: Boolean,
  overflow: optional(Boolean),
  tail_start_id: optional(MessageID)
}).annotate({ identifier: "SessionV1.CompactionPart" });
const SubtaskPart = Struct({
  ...partBase,
  type: Literal("subtask"),
  prompt: String,
  description: String,
  agent: String,
  model: optional(
    Struct({
      providerID: ID$1,
      modelID: ID
    })
  ),
  command: optional(String)
}).annotate({ identifier: "SessionV1.SubtaskPart" });
const RetryPart = Struct({
  ...partBase,
  type: Literal("retry"),
  attempt: NonNegativeInt,
  error: APIError.EffectSchema,
  time: Struct({
    created: NonNegativeInt
  })
}).annotate({ identifier: "SessionV1.RetryPart" });
const StepStartPart = Struct({
  ...partBase,
  type: Literal("step-start"),
  snapshot: optional(String)
}).annotate({ identifier: "SessionV1.StepStartPart" });
const StepFinishPart = Struct({
  ...partBase,
  type: Literal("step-finish"),
  reason: String,
  snapshot: optional(String),
  cost: Finite,
  tokens: Struct({
    total: optional(Finite),
    input: Finite,
    output: Finite,
    reasoning: Finite,
    cache: Struct({
      read: Finite,
      write: Finite
    })
  })
}).annotate({ identifier: "SessionV1.StepFinishPart" });
const ToolStatePending = Struct({
  status: Literal("pending"),
  input: Record(String, Any),
  raw: String
}).annotate({ identifier: "SessionV1.ToolStatePending" });
const ToolStateRunning = Struct({
  status: Literal("running"),
  input: Record(String, Any),
  title: optional(String),
  metadata: optional(Record(String, Any)),
  time: Struct({
    start: NonNegativeInt
  })
}).annotate({ identifier: "SessionV1.ToolStateRunning" });
const ToolStateCompleted = Struct({
  status: Literal("completed"),
  input: Record(String, Any),
  output: String,
  title: String,
  metadata: Record(String, Any),
  time: Struct({
    start: NonNegativeInt,
    end: NonNegativeInt,
    compacted: optional(NonNegativeInt)
  }),
  attachments: optional(ArraySchema(FilePart))
}).annotate({ identifier: "SessionV1.ToolStateCompleted" });
const ToolStateError = Struct({
  status: Literal("error"),
  input: Record(String, Any),
  error: String,
  metadata: optional(Record(String, Any)),
  time: Struct({
    start: NonNegativeInt,
    end: NonNegativeInt
  })
}).annotate({ identifier: "SessionV1.ToolStateError" });
const ToolState = Union([
  ToolStatePending,
  ToolStateRunning,
  ToolStateCompleted,
  ToolStateError
]).annotate({
  discriminator: "status",
  identifier: "SessionV1.ToolState"
});
const ToolPart = Struct({
  ...partBase,
  type: Literal("tool"),
  callID: String,
  tool: String,
  state: ToolState,
  metadata: optional(Record(String, Any))
}).annotate({ identifier: "SessionV1.ToolPart" });
const messageBase = {
  id: MessageID,
  sessionID: partBase.sessionID
};
const User = Struct({
  ...messageBase,
  role: Literal("user"),
  time: Struct({
    created: Timestamp
  }),
  format: optional(Format),
  summary: optional(
    Struct({
      title: optional(String),
      body: optional(String),
      diffs: ArraySchema(LegacyInfo)
    })
  ),
  agent: String,
  model: Struct({
    providerID: ID$1,
    modelID: ID,
    variant: optional(String)
  }),
  system: optional(String),
  tools: optional(Record(String, Boolean))
}).annotate({ identifier: "SessionV1.UserMessage" });
const Part = Union([
  TextPart,
  SubtaskPart,
  ReasoningPart,
  FilePart,
  ToolPart,
  StepStartPart,
  StepFinishPart,
  SnapshotPart,
  PatchPart,
  AgentPart,
  RetryPart,
  CompactionPart
]).annotate({ discriminator: "type", identifier: "SessionV1.Part" });
const AssistantErrorSchema = Union([
  AuthError.EffectSchema,
  namedError("UnknownError", { message: String, ref: optional(String) }).EffectSchema,
  OutputLengthError.EffectSchema,
  AbortedError.EffectSchema,
  StructuredOutputError.EffectSchema,
  ContextOverflowError.EffectSchema,
  ContentFilterError.EffectSchema,
  APIError.EffectSchema
]).annotate({ discriminator: "name" });
Struct({
  id: optional(PartID),
  type: Literal("text"),
  text: String,
  synthetic: optional(Boolean),
  ignored: optional(Boolean),
  time: optional(
    Struct({
      start: NonNegativeInt,
      end: optional(NonNegativeInt)
    })
  ),
  metadata: optional(Record(String, Any))
}).annotate({ identifier: "SessionV1.TextPartInput" });
Struct({
  id: optional(PartID),
  type: Literal("file"),
  mime: String,
  filename: optional(String),
  url: String,
  source: optional(FilePartSource)
}).annotate({ identifier: "SessionV1.FilePartInput" });
Struct({
  id: optional(PartID),
  type: Literal("agent"),
  name: String,
  source: optional(
    Struct({
      value: String,
      start: NonNegativeInt,
      end: NonNegativeInt
    })
  )
}).annotate({ identifier: "SessionV1.AgentPartInput" });
Struct({
  id: optional(PartID),
  type: Literal("subtask"),
  prompt: String,
  description: String,
  agent: String,
  model: optional(
    Struct({
      providerID: ID$1,
      modelID: ID
    })
  ),
  command: optional(String)
}).annotate({ identifier: "SessionV1.SubtaskPartInput" });
const Assistant = Struct({
  ...messageBase,
  role: Literal("assistant"),
  time: Struct({
    created: NonNegativeInt,
    completed: optional(NonNegativeInt)
  }),
  error: optional(AssistantErrorSchema),
  parentID: MessageID,
  modelID: ID,
  providerID: ID$1,
  mode: String,
  agent: String,
  path: Struct({
    cwd: String,
    root: String
  }),
  summary: optional(Boolean),
  cost: Finite,
  tokens: Struct({
    total: optional(Finite),
    input: Finite,
    output: Finite,
    reasoning: Finite,
    cache: Struct({
      read: Finite,
      write: Finite
    })
  }),
  structured: optional(Any),
  variant: optional(String),
  finish: optional(String)
}).annotate({ identifier: "SessionV1.AssistantMessage" });
const Info = Union([User, Assistant]).annotate({ discriminator: "role", identifier: "SessionV1.Message" });
const options = {
  durable: {
    aggregate: "sessionID",
    version: 1
  }
};
const SessionSummary = Struct({
  additions: Finite,
  deletions: Finite,
  files: Finite,
  diffs: optional$1(ArraySchema(LegacyInfo))
});
const SessionTokens = Struct({
  input: Finite,
  output: Finite,
  reasoning: Finite,
  cache: Struct({
    read: Finite,
    write: Finite
  })
});
const SessionShare = Struct({
  url: String
});
const SessionRevert = Struct({
  messageID: MessageID,
  partID: optional$1(PartID),
  snapshot: optional$1(String),
  diff: optional$1(String)
});
const SessionModel = Struct({
  id: ID,
  providerID: ID$1,
  variant: optional$1(String)
});
const SessionInfo = Struct({
  id: SessionID,
  slug: String,
  projectID: ID$2,
  workspaceID: optional$1(WorkspaceID),
  directory: String,
  path: optional$1(String),
  parentID: optional$1(SessionID),
  summary: optional$1(SessionSummary),
  cost: optional$1(Finite),
  tokens: optional$1(SessionTokens),
  share: optional$1(SessionShare),
  title: optional$1(String),
  agent: optional$1(String),
  model: optional$1(SessionModel),
  version: String,
  metadata: optional$1(Record(String, Any)),
  time: Struct({
    created: NonNegativeInt,
    updated: NonNegativeInt,
    compacting: optional$1(NonNegativeInt),
    archived: optional$1(Finite)
  }),
  permission: optional$1(Ruleset),
  revert: optional$1(SessionRevert)
}).annotate({ identifier: "SessionV1.Info" });
const events = {
  Created: durable({
    type: "session.created",
    ...options,
    schema: {
      sessionID: SessionID,
      info: SessionInfo
    }
  }),
  Updated: durable({
    type: "session.updated",
    ...options,
    schema: {
      sessionID: SessionID,
      info: SessionInfo
    }
  }),
  Deleted: durable({
    type: "session.deleted",
    ...options,
    schema: {
      sessionID: SessionID,
      info: SessionInfo
    }
  }),
  MessageUpdated: durable({
    type: "message.updated",
    ...options,
    schema: {
      sessionID: SessionID,
      info: Info
    }
  }),
  MessageRemoved: durable({
    type: "message.removed",
    ...options,
    schema: {
      sessionID: SessionID,
      messageID: MessageID
    }
  }),
  PartUpdated: durable({
    type: "message.part.updated",
    ...options,
    schema: {
      sessionID: SessionID,
      part: Part,
      time: Finite
    }
  }),
  PartRemoved: durable({
    type: "message.part.removed",
    ...options,
    schema: {
      sessionID: SessionID,
      messageID: MessageID,
      partID: PartID
    }
  })
};
const PartDelta = ephemeral({
  type: "message.part.delta",
  schema: {
    sessionID: SessionID,
    messageID: MessageID,
    partID: PartID,
    field: String,
    delta: String
  }
});
const Diff = ephemeral({
  type: "session.diff",
  schema: {
    sessionID: SessionID,
    diff: ArraySchema(LegacyInfo)
  }
});
const Error = ephemeral({
  type: "session.error",
  schema: {
    sessionID: optional(SessionID),
    error: Assistant.fields.error
  }
});
({
  Definitions: inventory(
    events.Created,
    events.Updated,
    events.Deleted,
    events.MessageUpdated,
    events.MessageRemoved,
    events.PartUpdated,
    events.PartRemoved,
    PartDelta,
    Diff,
    Error
  )
});

export { APIError, AbortedError, AgentPart, Assistant, AuthError, CompactionPart, ContentFilterError, ContextOverflowError, Diff, Error, FilePart, FilePartSource, FileSource, Format, Info, MessageID, OutputFormatJsonSchema, OutputFormatText, OutputLengthError, Part, PartDelta, PartID, PatchPart, Range, ReasoningPart, ResourceSource, RetryPart, SessionInfo, SnapshotPart, StepFinishPart, StepStartPart, StructuredOutputError, SubtaskPart, SymbolSource, TextPart, ToolPart, ToolState, ToolStateCompleted, ToolStateError, ToolStatePending, ToolStateRunning, User };
