import { ID as ID$3 } from '../../../schema/src/session-message.mjs';
import { Delivery, User, Synthetic, Compaction, Move, MovePayload, MediaUser } from '../../../schema/src/session-inbox.mjs';
import { Prompt } from '../../../schema/src/prompt-input.mjs';
import { ListCursor, Metadata, ID as ID$2, ListFilter, Info as Info$5 } from '../../../schema/src/session.mjs';
import { Info, ToolMode } from '../../../schema/src/session-stats.mjs';
import { Info as Info$3 } from '../../../schema/src/token-usage.mjs';
import { USD } from '../../../schema/src/money.mjs';
import { Info as Info$2, ValueTooLargeError, Key } from '../../../schema/src/instruction-entry.mjs';
import { ID } from '../../../schema/src/project.mjs';
import { optional as optional$1, NonNegativeInt, DateTimeUtcFromMillis, PositiveInt } from '../../../schema/src/schema.mjs';
import { Seq } from '../../../schema/src/event.mjs';
import { messages } from '../../../schema/src/session-legacy.mjs';
import { InvalidCursorError, InvalidRequestError, SessionNotFoundError, ConflictError, UnknownError, MessageNotFoundError, LocationNotFoundError, SkillLoadError, CommandNotFoundError, CommandExecutionError, SkillNotFoundError, ServiceUnavailableError, SessionBusyError, FormNotFoundError, FormAlreadySettledError, FormInvalidAnswerError } from '../errors.mjs';
import { ID as ID$1 } from '../../../schema/src/agent.mjs';
import { ID as ID$4 } from '../../../schema/src/skill.mjs';
import { Ref } from '../../../schema/src/model.mjs';
import { Ruleset } from '../../../schema/src/permission.mjs';
import { PublicRef } from '../../../schema/src/location.mjs';
import { Durable } from '../../../schema/src/session-event.mjs';
import { Synced } from '../../../schema/src/event-log.mjs';
import { Info as Info$1 } from '../../../schema/src/file-diff.mjs';
import { Info as Info$4, ID as ID$5, Detail, Reply } from '../../../schema/src/form.mjs';
import { PublicSessionMessage } from './message.mjs';
import { make } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiGroup.mjs';
import { get, post, delete as del, patch, put } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiEndpoint.mjs';
import { Struct, optional, Array as ArraySchema, String, NumberFromString, Record, Boolean, Unknown, decodeTo, Json, Union, Literals, Literal } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { annotations } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/OpenApi.mjs';
import { NoContent, StreamSse } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiSchema.mjs';
import { Revert } from '../../../schema/src/session-revert.mjs';
import { omit } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Struct.mjs';
import { passthrough, transform } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/SchemaGetter.mjs';

const SessionActive = Struct({
  type: Literal("running")
}).annotate({ identifier: "SessionActive" });
const PublicSessionInfo = Struct({
  ...omit(Info$5.fields, ["location"]),
  location: PublicRef
}).annotate({ identifier: "Session.Info" });
const PublicSessionTransfer = Struct({
  info: PublicSessionInfo,
  messages: ArraySchema(PublicSessionMessage)
}).annotate({ identifier: "SessionTransfer.Data" });
const PublicMovePayload = Struct({
  ...omit(MovePayload.fields, ["location"]),
  location: PublicRef
}).annotate({ identifier: "Session.Inbox.MovePayload" });
const PublicMove = Struct({
  ...omit(Move.fields, ["payload"]),
  payload: PublicMovePayload
}).annotate({ identifier: "Session.Inbox.Move" });
const PublicInboxInfo = Union([
  User,
  Synthetic,
  Compaction,
  PublicMove
]).annotate({ identifier: "Session.Inbox.Info" });
const SessionMediaInboxResponse = Struct({
  data: ArraySchema(
    Union([MediaUser, Synthetic, Compaction, PublicMove]).annotate({
      identifier: "Session.Inbox.MediaInfo"
    })
  )
});
const ImportedMessages = ArraySchema(Json).pipe(
  decodeTo(ArraySchema(Unknown), {
    decode: transform(messages),
    encode: passthrough()
  }),
  decodeTo(ArraySchema(PublicSessionMessage), {
    decode: passthrough(),
    encode: passthrough()
  })
);
const FormCreatePayload = Struct({
  id: ID$5.pipe(optional),
  title: Info$4.fields.title,
  metadata: Info$4.fields.metadata,
  fields: Info$4.fields.fields
}).annotate({ identifier: "Form.CreatePayload" });
const BooleanFromString = Literals(["true", "false"]).pipe(
  decodeTo(Boolean, {
    decode: transform((value) => value === "true"),
    encode: transform((value) => value ? "true" : "false")
  })
);
const SessionsQuery = Struct({
  limit: NumberFromString.pipe(decodeTo(PositiveInt), optional).annotate({
    description: "Maximum number of sessions to return. Defaults to the newest 50 sessions."
  }),
  ...ListFilter.fields,
  search: ListFilter.fields.search.annotateKey({
    description: "Only sessions whose title contains this text, ignoring case. % and _ act as wildcards."
  }),
  archived: ListFilter.fields.archived.annotateKey({
    description: "Filter by archive state. Use true to return only archived sessions or false to exclude them. Omit to include both."
  }),
  directory: ListFilter.fields.directory.annotateKey({
    description: "Only sessions whose directory is exactly this absolute path."
  }),
  subpath: ListFilter.fields.subpath.annotateKey({
    description: "With project, only sessions at this path relative to the project directory."
  }),
  cursor: ListCursor.pipe(optional).annotateKey({
    description: "Opaque cursor from a previous page's cursor.next or cursor.previous. It carries that page's filters and order, so other filters are ignored."
  })
}).annotate({ identifier: "SessionsQuery" });
const makeSessionGroup = (sessionLocationMiddleware, formLocationMiddleware) => make("server.session").add(
  get("session.list", "/api/session", {
    query: SessionsQuery,
    success: Struct({
      data: ArraySchema(PublicSessionInfo),
      cursor: Struct({
        previous: ListCursor.pipe(optional),
        next: ListCursor.pipe(optional)
      })
    }).annotate({ identifier: "SessionsResponse" }),
    error: [InvalidCursorError, InvalidRequestError]
  }).annotateMerge(
    annotations({
      identifier: "session.list",
      summary: "List sessions",
      description: "Retrieve sessions in the requested order. Items keep that order across pages; use cursor.next or cursor.previous to move through the ordered list."
    })
  )
).add(
  get("session.stats", "/api/experimental/session/stats", {
    query: Struct({
      from: NumberFromString.pipe(optional).annotateKey({
        description: "Start of the range in Unix milliseconds, inclusive. Defaults to the earliest recorded message."
      }),
      to: NumberFromString.pipe(optional).annotateKey({
        description: "End of the range in Unix milliseconds, exclusive. Defaults to now."
      }),
      project: ID.pipe(optional),
      timezone: String.pipe(optional).annotateKey({
        description: "IANA time zone used to group activity by day. Defaults to UTC."
      }),
      tools: ToolMode.pipe(optional).annotateKey({
        description: "How much tool usage to report: none, summary totals, or per-tool detail. Defaults to summary."
      })
    }),
    success: Struct({ data: Info }),
    error: InvalidRequestError
  }).annotateMerge(
    annotations({
      identifier: "experimental.session.stats",
      summary: "Get session statistics",
      description: "Aggregate local session activity, usage, and tool reliability for a time range."
    })
  )
).add(
  post("session.create", "/api/session", {
    payload: Struct({
      id: ID$2.pipe(optional).annotate({
        description: "If a session with this ID already exists, it is returned unchanged, so retries are safe."
      }),
      parentID: ID$2.pipe(optional).annotate({
        description: 'Creates a child session at the parent\'s location. Each time the child finishes running, it sends its last reply to the parent as a `<background-result kind="subagent">` message and wakes the parent, unless the parent has a staged revert.'
      }),
      title: String.pipe(optional),
      agent: ID$1.pipe(optional),
      model: Ref.pipe(optional),
      location: PublicRef.pipe(optional).annotate({
        description: "Defaults to the server's working directory. Ignored when parentID is set."
      }),
      metadata: Metadata.pipe(optional).annotate({
        description: "Opaque to OpenCode. Child sessions inherit the parent's metadata unless you pass your own."
      }),
      permissions: Ruleset.pipe(optional).annotate({
        description: "Applied on top of the agent's rules. Child sessions inherit the parent's rules unless you pass your own."
      })
    }),
    success: Struct({ data: PublicSessionInfo }),
    error: SessionNotFoundError
  }).annotateMerge(
    annotations({
      identifier: "session.create",
      summary: "Create session",
      description: "Create a session at the requested location. A parentID creates a linked child session at its parent's location."
    })
  )
).add(
  post("session.import", "/api/experimental/session/import", {
    payload: Struct({
      info: PublicSessionTransfer.fields.info,
      messages: ImportedMessages,
      location: PublicRef.pipe(optional)
    }),
    success: Struct({ data: PublicSessionInfo }),
    error: [ConflictError, SessionNotFoundError]
  }).annotateMerge(
    annotations({
      identifier: "experimental.session.import",
      summary: "Import session",
      description: "Import a projected session transcript at the requested location. Accepts transcripts exported by earlier releases. If parentID is supplied, the parent session must already exist; import parents before children."
    })
  )
).add(
  get("session.export", "/api/experimental/session/:sessionID/export", {
    params: { sessionID: ID$2 },
    query: Struct({
      sanitize: BooleanFromString.pipe(optional).annotateKey({
        description: "Set to true to redact titles, message text, file data, paths and metadata from the export."
      })
    }),
    success: Struct({ data: PublicSessionTransfer }),
    error: [SessionNotFoundError, UnknownError]
  }).annotateMerge(
    annotations({
      identifier: "experimental.session.export",
      summary: "Export session",
      description: "Export a complete projected session transcript."
    })
  )
).add(
  get("session.active", "/api/session/active", {
    success: Struct({ data: Record(ID$2, SessionActive) })
  }).annotateMerge(
    annotations({
      identifier: "session.active",
      summary: "List active sessions",
      description: "List the sessions whose agent is running right now in this server process. Sessions missing from the result are idle."
    })
  )
).add(
  get("session.get", "/api/session/:sessionID", {
    params: { sessionID: ID$2 },
    success: Struct({ data: PublicSessionInfo }),
    error: SessionNotFoundError
  }).annotateMerge(
    annotations({
      identifier: "session.get",
      summary: "Get session",
      description: "Retrieve a session by ID."
    })
  )
).add(
  del("session.remove", "/api/session/:sessionID", {
    params: { sessionID: ID$2 },
    success: NoContent,
    error: SessionNotFoundError
  }).annotateMerge(
    annotations({
      identifier: "session.remove",
      summary: "Delete session",
      description: "Delete a session and its child sessions."
    })
  )
).add(
  post("session.fork", "/api/session/:sessionID/fork", {
    params: { sessionID: ID$2 },
    payload: Struct({ before: ID$3.pipe(optional) }),
    success: Struct({ data: PublicSessionInfo }),
    error: [SessionNotFoundError, MessageNotFoundError, InvalidRequestError]
  }).annotateMerge(
    annotations({
      identifier: "session.fork",
      summary: "Fork session",
      description: "Create a child session with this session's history before a message. Omit before to copy the full history."
    })
  )
).add(
  post("session.switchAgent", "/api/session/:sessionID/agent", {
    params: { sessionID: ID$2 },
    payload: Struct({ agent: ID$1 }),
    success: NoContent,
    error: SessionNotFoundError
  }).annotateMerge(
    annotations({
      identifier: "session.switchAgent",
      summary: "Switch session agent",
      description: "Change the agent the session uses from its next model call on."
    })
  )
).add(
  post("session.switchModel", "/api/session/:sessionID/model", {
    params: { sessionID: ID$2 },
    payload: Struct({ model: Ref }),
    success: NoContent,
    error: SessionNotFoundError
  }).annotateMerge(
    annotations({
      identifier: "session.switchModel",
      summary: "Switch session model",
      description: "Change the model the session uses from its next model call on."
    })
  )
).add(
  patch("session.update", "/api/session/:sessionID", {
    params: { sessionID: ID$2 },
    payload: Struct({
      title: String.pipe(optional),
      metadata: Metadata.pipe(optional),
      permissions: Ruleset.pipe(optional),
      archived: Boolean.pipe(optional).annotate({
        description: "Archive the session with true or restore it with false. Repeating the current state is a no-op."
      })
    }),
    success: NoContent,
    error: [SessionNotFoundError, LocationNotFoundError]
  }).annotateMerge(
    annotations({
      identifier: "session.update",
      summary: "Update session",
      description: "Update mutable session properties."
    })
  )
).add(
  post("session.move", "/api/session/:sessionID/move", {
    params: { sessionID: ID$2 },
    payload: Struct({ ...PublicRef.fields, delivery: Delivery.pipe(optional) }),
    success: NoContent,
    error: [SessionNotFoundError, InvalidRequestError]
  }).annotateMerge(
    annotations({
      identifier: "session.move",
      summary: "Move session",
      description: "Move a session to another project directory at the requested delivery boundary."
    })
  )
).add(
  post("session.prompt", "/api/session/:sessionID/prompt", {
    params: { sessionID: ID$2 },
    payload: Struct({
      id: ID$3.pipe(optional).annotate({
        description: "Sending the same ID again returns the original item instead of adding a second one, so retries are safe. Reusing it in another session or for another kind of item fails with 409."
      }),
      ...Prompt.fields,
      metadata: Record(String, Unknown).annotate({
        description: "Stored on the message. The model doesn't see it."
      }).pipe(optional$1),
      delivery: Delivery.pipe(optional),
      resume: Boolean.pipe(optional).annotate({
        description: "false adds the message to the inbox without starting the agent; it is delivered the next time the session runs."
      })
    }),
    success: Struct({ data: User }),
    error: [ConflictError, InvalidRequestError, SessionNotFoundError, SkillLoadError]
  }).middleware(sessionLocationMiddleware).annotateMerge(
    annotations({
      identifier: "session.prompt",
      summary: "Send message",
      description: "Send a user message and start the agent unless resume is false. Returns once the message is queued, not when the agent finishes: wait with POST /api/experimental/session/:sessionID/wait or the session.execution.* events, then read the reply with GET /api/session/:sessionID/message."
    })
  )
).add(
  post("session.command", "/api/session/:sessionID/command", {
    params: { sessionID: ID$2 },
    payload: Struct({
      name: String,
      ...Prompt.fields,
      text: Prompt.fields.text.annotate({
        description: "The command's arguments."
      }),
      delivery: Delivery.pipe(optional)
    }),
    success: NoContent,
    error: [SessionNotFoundError, CommandNotFoundError, CommandExecutionError]
  }).middleware(sessionLocationMiddleware).annotateMerge(
    annotations({
      identifier: "session.command",
      summary: "Run command",
      description: "Run a named command in the session. Most commands send a prompt, so like session.prompt this returns before the agent finishes."
    })
  )
).add(
  post("session.skill", "/api/experimental/session/:sessionID/skill", {
    params: { sessionID: ID$2 },
    payload: Struct({
      id: ID$4,
      resume: Boolean.pipe(optional)
    }),
    success: NoContent,
    error: [SessionNotFoundError, SkillNotFoundError, SkillLoadError]
  }).middleware(sessionLocationMiddleware).annotateMerge(
    annotations({
      identifier: "experimental.session.skill",
      summary: "Activate skill",
      description: "Activate a skill for a session by appending a skill message and resuming execution."
    })
  )
).add(
  post("session.synthetic", "/api/session/:sessionID/synthetic", {
    params: { sessionID: ID$2 },
    payload: Struct({
      id: ID$3.pipe(optional).annotate({
        description: "Sending the same ID again returns the original item instead of adding a second one, so retries are safe. Reusing it in another session or for another kind of item fails with 409."
      }),
      text: String,
      description: String.pipe(optional).annotate({
        description: "Short label shown in the transcript instead of the full text."
      }),
      metadata: Record(String, Unknown).annotate({
        description: "Stored on the message. The model doesn't see it."
      }).pipe(optional$1),
      delivery: Delivery.pipe(optional),
      resume: Boolean.pipe(optional).annotate({
        description: "false adds the message to the inbox without starting the agent; it is delivered the next time the session runs."
      })
    }),
    success: Struct({ data: Synthetic }),
    error: [ConflictError, SessionNotFoundError]
  }).annotateMerge(
    annotations({
      identifier: "session.synthetic",
      summary: "Add synthetic message",
      description: "Add a message the model reads as user input but the user didn't type, such as a notification. Starts the agent unless resume is false or the session has a staged revert."
    })
  )
).add(
  post("session.shell", "/api/session/:sessionID/shell", {
    params: { sessionID: ID$2 },
    payload: Struct({
      id: ID$3.pipe(optional),
      command: String
    }),
    success: NoContent,
    error: [SessionNotFoundError, ServiceUnavailableError]
  }).middleware(sessionLocationMiddleware).annotateMerge(
    annotations({
      identifier: "session.shell",
      summary: "Run shell command",
      description: "Execute one shell command in the session's working directory. Emits a shell.started event before execution and a shell.ended event with the merged output after."
    })
  )
).add(
  post("session.compact", "/api/session/:sessionID/compact", {
    params: { sessionID: ID$2 },
    payload: Struct({
      id: ID$3.pipe(optional),
      delivery: Delivery.pipe(optional)
    }),
    success: Struct({ data: Compaction }),
    error: [ConflictError, SessionNotFoundError]
  }).annotateMerge(
    annotations({
      identifier: "session.compact",
      summary: "Compact session",
      description: "Queue a summary of the session's history. Steers by default: it runs before the next model call, ahead of queued messages."
    })
  )
).add(
  post("session.wait", "/api/experimental/session/:sessionID/wait", {
    params: { sessionID: ID$2 },
    success: NoContent,
    error: [SessionNotFoundError, ServiceUnavailableError]
  }).annotateMerge(
    annotations({
      identifier: "experimental.session.wait",
      summary: "Wait for session",
      description: "Wait until the session's agent stops running in this server process. Returns at once when idle. Experimental: may change without compatibility guarantees."
    })
  )
).add(
  post("session.revert.stage", "/api/session/:sessionID/revert/stage", {
    params: { sessionID: ID$2 },
    payload: Struct({ messageID: ID$3, files: Boolean.pipe(optional) }),
    success: Struct({ data: Revert }),
    error: [MessageNotFoundError, SessionNotFoundError, SessionBusyError, UnknownError]
  }).middleware(sessionLocationMiddleware).annotateMerge(
    annotations({
      identifier: "session.revert.stage",
      summary: "Stage session revert",
      description: "Stage or move a reversible session boundary and optionally apply its file changes."
    })
  )
).add(
  del("session.revert.clear", "/api/session/:sessionID/revert", {
    params: { sessionID: ID$2 },
    success: NoContent,
    error: [SessionNotFoundError, SessionBusyError, UnknownError]
  }).middleware(sessionLocationMiddleware).annotateMerge(annotations({ identifier: "session.revert.clear", summary: "Clear staged revert" }))
).add(
  post("session.revert.commit", "/api/session/:sessionID/revert/commit", {
    params: { sessionID: ID$2 },
    success: NoContent,
    error: [SessionNotFoundError, SessionBusyError]
  }).annotateMerge(annotations({ identifier: "session.revert.commit", summary: "Commit staged revert" }))
).add(
  get("session.context", "/api/session/:sessionID/context", {
    params: { sessionID: ID$2 },
    success: Struct({ data: ArraySchema(PublicSessionMessage) }),
    error: [SessionNotFoundError, UnknownError]
  }).annotateMerge(
    annotations({
      identifier: "session.context",
      summary: "Get session context",
      description: "Retrieve the active context messages for a session (all messages after the last compaction)."
    })
  )
).add(
  get("session.diff", "/api/session/:sessionID/diff", {
    params: { sessionID: ID$2 },
    query: Struct({
      from: optional(ID$3).annotate({
        description: "User message whose turn to diff. Defaults to the turn of the newest user message."
      }),
      to: optional(ID$3).annotate({
        description: "Later user message whose turn ends the range. Defaults to the turn of `from` alone."
      }),
      context: NumberFromString.pipe(decodeTo(NonNegativeInt), optional).annotate({
        description: "Unchanged lines around each hunk. Omit for full-file patches."
      })
    }),
    success: Struct({ data: ArraySchema(Info$1) }),
    error: [InvalidRequestError, MessageNotFoundError, SessionNotFoundError, UnknownError, LocationNotFoundError]
  }).annotateMerge(
    annotations({
      identifier: "session.diff",
      summary: "Diff session turns",
      description: "Structured per-file diffs of the files a turn changed. A turn runs from the first prompt after the session was last idle until its next idle marker, so prompts steered in while it was busy belong to the same turn; `to` extends the range through a later turn. Compares the range's first recorded snapshot with its last; a step still running in the active session compares against the working copy. Ranges that span a location change are rejected. In sessions without any idle marker, a prompt's turn spans until the next user message."
    })
  )
).add(
  get("session.inbox.list", "/api/session/:sessionID/inbox", {
    params: { sessionID: ID$2 },
    success: Struct({ data: ArraySchema(PublicInboxInfo) }),
    error: SessionNotFoundError
  }).annotateMerge(
    annotations({
      identifier: "session.inbox.list",
      summary: "List session inbox",
      description: "List user, synthetic, compaction and move items not yet delivered to the agent, oldest first. Delivered user and synthetic items move to session.message.list."
    })
  )
).add(
  del("session.inbox.cancel", "/api/session/:sessionID/inbox/:inboxID", {
    params: { sessionID: ID$2, inboxID: ID$3 },
    success: NoContent,
    error: SessionNotFoundError
  }).annotateMerge(
    annotations({
      identifier: "session.inbox.cancel",
      summary: "Cancel inbox input",
      description: "Cancel an inbox item that has not yet been delivered. Unavailable items are a no-op."
    })
  )
).add(
  patch("session.inbox.update", "/api/session/:sessionID/inbox/:inboxID", {
    params: { sessionID: ID$2, inboxID: ID$3 },
    payload: Struct({ delivery: Delivery }),
    success: NoContent,
    error: [ConflictError, SessionNotFoundError]
  }).annotateMerge(
    annotations({
      identifier: "session.inbox.update",
      summary: "Update inbox item",
      description: "Change a pending inbox item's delivery mode. Steering wakes session execution."
    })
  )
).add(
  get(
    "session.instructions.entry.list",
    "/api/experimental/session/:sessionID/instructions/entries",
    {
      params: { sessionID: ID$2 },
      success: Struct({ data: ArraySchema(Info$2) }),
      error: SessionNotFoundError
    }
  ).annotateMerge(
    annotations({
      identifier: "experimental.session.instructions.entry.list",
      summary: "List instruction entries",
      description: "List API-managed instruction entries attached to the session."
    })
  )
).add(
  put(
    "session.instructions.entry.put",
    "/api/experimental/session/:sessionID/instructions/entries/:key",
    {
      params: { sessionID: ID$2, key: Key },
      payload: Struct({ value: Json }),
      success: NoContent,
      error: [SessionNotFoundError, ValueTooLargeError]
    }
  ).annotateMerge(
    annotations({
      identifier: "experimental.session.instructions.entry.put",
      summary: "Put instruction entry",
      description: "Attach or replace one durable instruction entry. Changes announce as updates at the next step boundary."
    })
  )
).add(
  del(
    "session.instructions.entry.remove",
    "/api/experimental/session/:sessionID/instructions/entries/:key",
    {
      params: { sessionID: ID$2, key: Key },
      success: NoContent,
      error: SessionNotFoundError
    }
  ).annotateMerge(
    annotations({
      identifier: "experimental.session.instructions.entry.remove",
      summary: "Remove instruction entry",
      description: "Remove one instruction entry; the removal is announced to the model at the next step boundary."
    })
  )
).add(
  post("session.generate", "/api/session/:sessionID/generate", {
    params: { sessionID: ID$2 },
    payload: Struct({ prompt: String }),
    success: Struct({
      // Same `tokens` and `cost` an assistant message reports for a step.
      data: Struct({ text: String, tokens: Info$3, cost: USD })
    }).annotate({ identifier: "SessionGenerateResponse" }),
    error: [SessionNotFoundError, ServiceUnavailableError]
  }).middleware(sessionLocationMiddleware).annotateMerge(
    annotations({
      identifier: "session.generate",
      summary: "Generate text from session context",
      description: "Generate transient text from the current session context without mutating session history. Its tokens and cost count toward the session's totals."
    })
  )
).add(
  get("session.log", "/api/experimental/session/:sessionID/log", {
    params: { sessionID: ID$2 },
    query: {
      after: NumberFromString.pipe(decodeTo(Seq), optional).annotateKey({
        description: "Only return events after this sequence number."
      }),
      follow: BooleanFromString.pipe(optional).annotateKey({
        description: "Set to true to keep the stream open and send live events after the stored ones."
      })
    },
    success: StreamSse({
      data: Union([Durable, Synced]).annotate({ identifier: "SessionLogItem" })
    }),
    error: SessionNotFoundError
  }).annotateMerge(
    annotations({
      identifier: "experimental.session.log",
      summary: "Read the session log",
      description: "Experimental durable session event log. Reads events after an exclusive aggregate sequence and continues with live events when follow=true."
    })
  )
).add(
  post("session.interrupt", "/api/session/:sessionID/interrupt", {
    params: { sessionID: ID$2 },
    query: {
      resume: BooleanFromString.pipe(optional).annotateKey({
        description: "Set to true to resume pending steering input and next-in-line control items after interrupting."
      })
    },
    success: Struct({
      interrupted: Boolean.annotate({
        description: "Whether an active execution owned by this OpenCode process was interrupted."
      })
    }).annotate({ identifier: "SessionInterruptResponse" }),
    error: SessionNotFoundError
  }).annotateMerge(
    annotations({
      identifier: "session.interrupt",
      summary: "Interrupt session execution",
      description: "Stop the session's agent if it is running in this server process; interrupted=false means nothing was running. With resume=true it continues with pending steer items, compaction and moves, while queued messages keep waiting."
    })
  )
).add(
  post("session.background", "/api/session/:sessionID/background", {
    params: { sessionID: ID$2 },
    success: NoContent,
    error: SessionNotFoundError
  }).annotateMerge(
    annotations({
      identifier: "session.background",
      summary: "Background blocking session tools",
      description: "Move active foreground backgroundable tools for this session into background observation. Idle requests are a no-op."
    })
  )
).add(
  get("session.message", "/api/session/:sessionID/message/:messageID", {
    params: { sessionID: ID$2, messageID: ID$3 },
    success: Struct({ data: PublicSessionMessage }),
    error: [SessionNotFoundError, MessageNotFoundError]
  }).annotateMerge(
    annotations({
      identifier: "session.message.get",
      summary: "Get session message",
      description: "Retrieve one message of the session by ID."
    })
  )
).add(
  get("session.form.list", "/api/session/:sessionID/form", {
    params: { sessionID: String },
    success: Struct({ data: ArraySchema(Info$4) }),
    error: SessionNotFoundError
  }).middleware(formLocationMiddleware).annotateMerge(
    annotations({
      identifier: "session.form.list",
      summary: "List session forms",
      description: "Retrieve pending forms for a session."
    })
  )
).add(
  post("session.form.create", "/api/session/:sessionID/form", {
    params: { sessionID: String },
    payload: FormCreatePayload,
    success: Struct({ data: Info$4 }),
    error: [SessionNotFoundError, ConflictError, InvalidRequestError]
  }).middleware(formLocationMiddleware).annotateMerge(
    annotations({
      identifier: "session.form.create",
      summary: "Create session form",
      description: "Create a form for a session."
    })
  )
).add(
  get("session.form.get", "/api/session/:sessionID/form/:formID", {
    params: { sessionID: String, formID: ID$5 },
    success: Struct({ data: Detail }),
    error: [SessionNotFoundError, FormNotFoundError]
  }).middleware(formLocationMiddleware).annotateMerge(
    annotations({
      identifier: "session.form.get",
      summary: "Get session form",
      description: "Retrieve a form and its current state for a session."
    })
  )
).add(
  post("session.form.reply", "/api/session/:sessionID/form/:formID/reply", {
    params: { sessionID: String, formID: ID$5 },
    payload: Reply,
    success: NoContent,
    error: [SessionNotFoundError, FormAlreadySettledError, FormInvalidAnswerError, FormNotFoundError]
  }).middleware(formLocationMiddleware).annotateMerge(
    annotations({
      identifier: "session.form.reply",
      summary: "Reply to form",
      description: "Submit an answer to a pending form."
    })
  )
).add(
  del("session.form.cancel", "/api/session/:sessionID/form/:formID", {
    params: { sessionID: String, formID: ID$5 },
    query: Struct({
      message: optional(String).annotateKey({
        description: "Why the form was not answered, passed on to the asker."
      })
    }),
    success: NoContent,
    error: [SessionNotFoundError, FormAlreadySettledError, FormNotFoundError]
  }).middleware(formLocationMiddleware).annotateMerge(
    annotations({
      identifier: "session.form.cancel",
      summary: "Cancel form",
      description: "Cancel a pending form, optionally telling the asker why it was not answered."
    })
  )
).add(
  put("session.environment", "/api/session/:sessionID/environment", {
    params: { sessionID: ID$2 },
    payload: Struct({ variables: Record(String, String) }),
    success: NoContent,
    error: SessionNotFoundError
  }).annotateMerge(
    annotations({
      identifier: "session.environment",
      summary: "Set session environment",
      description: "Replace the process environment used by local shell commands for this session."
    })
  )
).add(
  post("session.view", "/api/session/:sessionID/view", {
    params: { sessionID: ID$2 },
    payload: Struct({ idle: DateTimeUtcFromMillis }),
    success: NoContent,
    error: SessionNotFoundError
  }).annotateMerge(
    annotations({
      identifier: "session.view",
      summary: "View session",
      description: "Mark the idle transition observed by the viewer as viewed."
    })
  )
).annotateMerge(
  annotations({
    title: "session",
    description: "Experimental session routes."
  })
);

export { SessionMediaInboxResponse, SessionsQuery, makeSessionGroup };
