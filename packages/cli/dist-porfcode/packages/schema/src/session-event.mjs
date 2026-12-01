import * as SessionEvent from "./session-event.mjs";
import { optional, RelativePath, NonNegativeInt, PositiveInt } from './schema.mjs';
import { durable, ephemeral, inventory } from './event.mjs';
import { FinishReason } from './llm.mjs';
import { Content } from './tool.mjs';
import { Ref } from './model.mjs';
import { SessionID } from './session-id.mjs';
import { SessionMetadata } from './session-metadata.mjs';
import { Ref as Ref$1 } from './location.mjs';
import { AssistantContentEncoded, ID as ID$1, Native, CompactionCompleted, CompactionFailed } from './session-message.mjs';
import { Revert } from './session-revert.mjs';
import { Info as Info$1, Output } from './shell.mjs';
import { Error } from './session-error.mjs';
import { Values, Delta } from './instruction.mjs';
import { Snapshot } from './instruction-entry.mjs';
import { ID } from './agent.mjs';
import { Name, ID as ID$4 } from './skill.mjs';
import { USD } from './money.mjs';
import { ID as ID$2 } from './snapshot.mjs';
import { Info } from './token-usage.mjs';
import { MovePayload, Item, Delivery } from './session-inbox.mjs';
import { ID as ID$3 } from './project.mjs';
import { Boundary } from './session-fork.mjs';
import { Ruleset } from './permission.mjs';
import { String, Array as ArraySchema, Literals, Record, Unknown, Json, NonEmptyArray, Union, toTaggedUnion, Finite, Boolean } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Base = {
  sessionID: SessionID
};
const options = {
  durable: {
    aggregate: "sessionID",
    version: 1
  }
};
const Created = durable({
  type: "session.created",
  ...options,
  schema: {
    ...Base,
    projectID: ID$3,
    location: Ref$1,
    subpath: RelativePath.pipe(optional),
    parentID: SessionID.pipe(optional),
    slug: String,
    title: String.pipe(optional),
    agent: ID.pipe(optional),
    model: Ref.pipe(optional),
    /** Host-supplied annotations resolved at creation, including any inherited from a parent. */
    metadata: SessionMetadata.pipe(optional),
    permissions: Ruleset.pipe(optional),
    version: String
  }
});
const AgentSelected = durable({
  type: "session.agent.selected",
  ...options,
  schema: {
    ...Base,
    agent: ID,
    previous: ID.pipe(optional)
  }
});
const ModelSelected = durable({
  type: "session.model.selected",
  ...options,
  schema: {
    ...Base,
    model: Ref,
    previous: Ref.pipe(optional)
  }
});
const Moved = durable({
  type: "session.moved",
  ...options,
  schema: {
    ...Base,
    ...MovePayload.fields
  }
});
const Renamed = durable({
  type: "session.renamed",
  ...options,
  schema: {
    ...Base,
    title: String
  }
});
const MetadataUpdated = durable({
  type: "session.metadata.updated",
  ...options,
  schema: {
    ...Base,
    metadata: SessionMetadata
  }
});
const Permissions = durable({
  type: "session.permissions",
  ...options,
  schema: {
    ...Base,
    permissions: Ruleset
  }
});
const Viewed = durable({
  type: "session.viewed",
  ...options,
  schema: {
    ...Base,
    /** Epoch-millisecond idle watermark the viewer observed; projection never marks a newer idle transition viewed. */
    idle: Finite
  }
});
const Archived = durable({
  type: "session.archived",
  ...options,
  schema: Base
});
const Unarchived = durable({
  type: "session.unarchived",
  ...options,
  schema: Base
});
const MessageContentUpdated = durable({
  type: "session.message.content.updated",
  ...options,
  schema: {
    ...Base,
    messageID: ID$1,
    // Public events are framed directly, so timestamps must already be encoded.
    content: ArraySchema(AssistantContentEncoded)
  }
});
const UsageRecorded = durable({
  type: "session.usage.recorded",
  ...options,
  schema: {
    ...Base,
    source: Literals(["title", "compaction", "generate"]),
    cost: USD,
    tokens: Info
  }
});
const UsageUpdated = ephemeral({
  type: "session.usage.updated",
  schema: {
    ...Base,
    cost: USD,
    tokens: Info
  }
});
const Deleted = durable({
  type: "session.deleted",
  durable: {
    aggregate: "sessionID",
    version: 2
  },
  schema: Base
});
const Forked = durable({
  type: "session.forked",
  durable: {
    aggregate: "sessionID",
    version: 2
  },
  schema: {
    ...Base,
    parentID: SessionID,
    boundary: Boundary,
    instructions: Values.pipe(optional),
    instructionEntries: Snapshot.pipe(optional)
  }
});
const InboxRef = {
  ...Base,
  inboxID: ID$1
};
const InboxDelivered = durable({
  type: "session.inbox.delivered",
  ...options,
  schema: InboxRef
});
const InboxEnqueued = durable({
  type: "session.inbox.enqueued",
  ...options,
  schema: {
    ...InboxRef,
    item: Item
  }
});
const InboxCancelled = durable({
  type: "session.inbox.cancelled",
  ...options,
  schema: InboxRef
});
const InboxDeliveryChanged = durable({
  type: "session.inbox.delivery.changed",
  ...options,
  schema: { ...InboxRef, delivery: Delivery }
});
var Execution;
((Execution2) => {
  Execution2.Started = durable({ type: "session.execution.started", ...options, schema: Base });
  Execution2.Succeeded = durable({ type: "session.execution.succeeded", ...options, schema: Base });
  Execution2.Failed = durable({
    type: "session.execution.failed",
    ...options,
    schema: { ...Base, error: Error }
  });
  Execution2.Interrupted = durable({
    type: "session.execution.interrupted",
    ...options,
    schema: { ...Base, reason: Literals(["user", "shutdown", "superseded", "inactivity"]) }
  });
})(Execution || (Execution = {}));
const InstructionsUpdated = durable({
  type: "session.instructions.updated",
  durable: {
    aggregate: "sessionID",
    version: 2
  },
  schema: {
    ...Base,
    delta: Delta,
    /**
     * The rendered chronological update shown to the model, frozen at emit time.
     * Absent for the initial baseline observation and for deltas that render empty.
     */
    text: String.pipe(optional)
  }
});
const Synthetic = durable({
  type: "session.synthetic",
  ...options,
  schema: {
    ...Base,
    text: String,
    description: String.pipe(optional),
    metadata: Record(String, Unknown).pipe(optional)
  }
});
var Skill;
((Skill2) => {
  Skill2.Activated = durable({
    type: "session.skill.activated",
    ...options,
    schema: {
      ...Base,
      id: ID$4,
      name: Name,
      text: String
    }
  });
})(Skill || (Skill = {}));
var Shell;
((Shell2) => {
  Shell2.Started = durable({
    type: "session.shell.started",
    ...options,
    schema: {
      ...Base,
      shell: Info$1
    }
  });
  Shell2.Ended = durable({
    type: "session.shell.ended",
    ...options,
    schema: {
      ...Base,
      shell: Info$1,
      output: Output
    }
  });
})(Shell || (Shell = {}));
var Step;
((Step2) => {
  Step2.Started = durable({
    type: "session.step.started",
    ...options,
    schema: {
      ...Base,
      assistantMessageID: ID$1,
      agent: ID,
      model: Ref,
      snapshot: ID$2.pipe(optional),
      /** Request dispatch time, before waiting for provider output. */
      started: NonNegativeInt
    }
  });
  Step2.FirstToken = durable({
    type: "session.step.first-token",
    ...options,
    schema: {
      ...Base,
      assistantMessageID: ID$1
    }
  });
  Step2.Streamed = durable({
    type: "session.step.streamed",
    ...options,
    schema: {
      ...Base,
      assistantMessageID: ID$1
    }
  });
  Step2.Ended = durable({
    type: "session.step.ended",
    ...options,
    schema: {
      ...Base,
      assistantMessageID: ID$1,
      finish: FinishReason,
      rawFinish: String.pipe(optional),
      native: Native.pipe(optional),
      cost: USD,
      tokens: Info,
      snapshot: ID$2.pipe(optional),
      files: ArraySchema(RelativePath).pipe(optional)
    }
  });
  Step2.Failed = durable({
    type: "session.step.failed",
    ...options,
    schema: {
      ...Base,
      assistantMessageID: ID$1,
      error: Error,
      finish: Literals(["content-filter"]).pipe(optional),
      rawFinish: String.pipe(optional),
      native: Native.pipe(optional),
      cost: USD.pipe(optional),
      tokens: Info.pipe(optional),
      snapshot: ID$2.pipe(optional),
      files: ArraySchema(RelativePath).pipe(optional)
    }
  });
})(Step || (Step = {}));
var Text;
((Text2) => {
  Text2.Started = durable({
    type: "session.text.started",
    ...options,
    schema: {
      ...Base,
      assistantMessageID: ID$1,
      ordinal: NonNegativeInt
    }
  });
  Text2.Delta = ephemeral({
    type: "session.text.delta",
    schema: {
      ...Base,
      assistantMessageID: ID$1,
      ordinal: NonNegativeInt,
      delta: String
    }
  });
  Text2.Ended = durable({
    type: "session.text.ended",
    ...options,
    schema: {
      ...Base,
      assistantMessageID: ID$1,
      ordinal: NonNegativeInt,
      text: String,
      native: Native.pipe(optional)
    }
  });
})(Text || (Text = {}));
var Reasoning;
((Reasoning2) => {
  Reasoning2.Started = durable({
    type: "session.reasoning.started",
    ...options,
    schema: {
      ...Base,
      assistantMessageID: ID$1,
      ordinal: NonNegativeInt,
      native: Native.pipe(optional)
    }
  });
  Reasoning2.Delta = ephemeral({
    type: "session.reasoning.delta",
    schema: {
      ...Base,
      assistantMessageID: ID$1,
      ordinal: NonNegativeInt,
      delta: String
    }
  });
  Reasoning2.Ended = durable({
    type: "session.reasoning.ended",
    ...options,
    schema: {
      ...Base,
      assistantMessageID: ID$1,
      ordinal: NonNegativeInt,
      text: String,
      native: Native.pipe(optional)
    }
  });
})(Reasoning || (Reasoning = {}));
var Tool;
((Tool2) => {
  const ToolBase = {
    ...Base,
    assistantMessageID: ID$1,
    id: String
  };
  ((Input2) => {
    Input2.Started = durable({
      type: "session.tool.input.started",
      ...options,
      schema: {
        ...ToolBase,
        name: String
      }
    });
    Input2.Delta = ephemeral({
      type: "session.tool.input.delta",
      schema: {
        ...ToolBase,
        delta: String
      }
    });
    Input2.Ended = durable({
      type: "session.tool.input.ended",
      ...options,
      schema: {
        ...ToolBase,
        text: String
      }
    });
  })(Tool2.Input || (Tool2.Input = {}));
  Tool2.Called = durable({
    type: "session.tool.called",
    ...options,
    schema: {
      ...ToolBase,
      input: Record(String, Unknown),
      executed: Boolean,
      native: Native.pipe(optional)
    }
  });
  Tool2.Progress = ephemeral({
    type: "session.tool.progress",
    schema: {
      ...ToolBase,
      metadata: Record(String, Json)
    }
  });
  Tool2.Success = durable({
    type: "session.tool.success",
    durable: {
      aggregate: "sessionID",
      version: 2
    },
    schema: {
      ...ToolBase,
      content: NonEmptyArray(Content),
      metadata: Record(String, Json).pipe(optional),
      executed: Boolean,
      native: Native.pipe(optional)
    }
  });
  Tool2.Failed = durable({
    type: "session.tool.failed",
    durable: {
      aggregate: "sessionID",
      version: 2
    },
    schema: {
      ...ToolBase,
      error: Error,
      content: NonEmptyArray(Content).pipe(optional),
      metadata: Record(String, Json).pipe(optional),
      executed: Boolean,
      native: Native.pipe(optional)
    }
  });
})(Tool || (Tool = {}));
const RetryScheduled = durable({
  type: "session.retry.scheduled",
  ...options,
  schema: {
    ...Base,
    assistantMessageID: ID$1,
    attempt: PositiveInt,
    at: NonNegativeInt,
    error: Error
  }
});
var Compaction;
((Compaction2) => {
  Compaction2.Started = durable({
    type: "session.compaction.started",
    ...options,
    schema: {
      ...Base,
      reason: Literals(["auto", "manual"]),
      inputID: ID$1.pipe(optional)
    }
  });
  Compaction2.Delta = ephemeral({
    type: "session.compaction.delta",
    schema: {
      ...Base,
      text: String
    }
  });
  Compaction2.Ended = durable({
    type: "session.compaction.ended",
    ...options,
    schema: {
      ...Base,
      reason: Compaction2.Started.data.fields.reason,
      model: CompactionCompleted.fields.model,
      native: CompactionCompleted.fields.native,
      text: String,
      // Repeats the internal `session.usage.recorded` figures: that event never reaches clients, and it
      // stays the accounting source for session totals and stats.
      cost: CompactionCompleted.fields.cost,
      tokens: CompactionCompleted.fields.tokens
    }
  });
  Compaction2.Failed = durable({
    type: "session.compaction.failed",
    ...options,
    schema: {
      ...Base,
      reason: Compaction2.Started.data.fields.reason,
      error: Error,
      inputID: ID$1.pipe(optional),
      cost: CompactionFailed.fields.cost,
      tokens: CompactionFailed.fields.tokens
    }
  });
})(Compaction || (Compaction = {}));
var RevertEvent;
((RevertEvent2) => {
  RevertEvent2.Staged = durable({
    type: "session.revert.staged",
    ...options,
    schema: { ...Base, revert: Revert }
  });
  RevertEvent2.Cleared = durable({ type: "session.revert.cleared", ...options, schema: Base });
  RevertEvent2.Committed = durable({
    type: "session.revert.committed",
    ...options,
    schema: { ...Base, to: ID$1 }
  });
})(RevertEvent || (RevertEvent = {}));
const Definitions = inventory(
  Created,
  AgentSelected,
  ModelSelected,
  Moved,
  Renamed,
  MetadataUpdated,
  Permissions,
  Viewed,
  Archived,
  Unarchived,
  UsageUpdated,
  Deleted,
  Forked,
  InboxDelivered,
  InboxEnqueued,
  InboxCancelled,
  InboxDeliveryChanged,
  Execution.Started,
  Execution.Succeeded,
  Execution.Failed,
  Execution.Interrupted,
  InstructionsUpdated,
  Synthetic,
  Skill.Activated,
  Shell.Started,
  Shell.Ended,
  Step.Started,
  Step.FirstToken,
  Step.Streamed,
  Step.Ended,
  Step.Failed,
  Text.Started,
  Text.Delta,
  Text.Ended,
  Reasoning.Started,
  Reasoning.Delta,
  Reasoning.Ended,
  Tool.Input.Started,
  Tool.Input.Delta,
  Tool.Input.Ended,
  Tool.Called,
  Tool.Progress,
  Tool.Success,
  Tool.Failed,
  RetryScheduled,
  Compaction.Started,
  Compaction.Delta,
  Compaction.Ended,
  Compaction.Failed,
  RevertEvent.Staged,
  RevertEvent.Cleared,
  RevertEvent.Committed
);
const DurableDefinitions = inventory(
  ...Definitions.filter((definition) => definition.durability === "durable"),
  UsageRecorded,
  MessageContentUpdated
);
const EphemeralDefinitions = inventory(
  ...Definitions.filter((definition) => definition.durability === "ephemeral")
);
const Durable = Union(DurableDefinitions, { mode: "oneOf" }).annotate({ identifier: "Session.Event.Durable" }).pipe(toTaggedUnion("type"));
const All = Union([Durable, ...EphemeralDefinitions], { mode: "oneOf" }).pipe(
  toTaggedUnion("type")
);

export { AgentSelected, All, Archived, Compaction, Created, Definitions, Deleted, Durable, DurableDefinitions, EphemeralDefinitions, Execution, Forked, InboxCancelled, InboxDelivered, InboxDeliveryChanged, InboxEnqueued, InstructionsUpdated, MessageContentUpdated, MetadataUpdated, ModelSelected, Moved, Permissions, Reasoning, Renamed, RetryScheduled, RevertEvent, Shell, Skill, Step, Synthetic, Text, Tool, Unarchived, UsageRecorded, UsageUpdated, Viewed };
