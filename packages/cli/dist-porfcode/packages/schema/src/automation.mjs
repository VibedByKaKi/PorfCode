import * as Automation from "./automation.mjs";
import { ID as ID$1 } from './agent.mjs';
import { ascending } from './identifier.mjs';
import { ProjectID } from './project-id.mjs';
import { statics, optional, NonNegativeInt, DateTimeUtcFromMillis } from './schema.mjs';
import { SessionID } from './session-id.mjs';
import { String, isStartingWith, brand, annotate, decodeUnknownResult, NullOr, Struct, isPattern, Boolean, Json, decodeUnknownOption, DurationFromString, Literals, Union, toTaggedUnion, isMinLength, tag, NonEmptyString, Record, optionalKey, Never } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { map } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { toMillis } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';

const ID = String.check(isStartingWith("aut_")).pipe(
  brand("Automation.ID"),
  annotate({ identifier: "Automation.ID" }),
  statics((schema) => ({
    create: () => schema.make("aut_" + ascending())
  }))
);
const decodeDuration = decodeUnknownOption(DurationFromString);
const durationMillis = (value) => decodeDuration(value).pipe(map(toMillis));
const DurationString = String.annotate({
  identifier: "Automation.Duration",
  description: 'A duration such as "90 seconds", "5 minutes" or "2 hours".'
});
const zone = {
  tz: String.pipe(optional).annotate({
    description: "IANA time zone. Defaults to the configured timezone, then the server's local zone."
  })
};
const At = Struct({
  type: tag("at"),
  at: String.annotate({
    description: 'An instant with an offset, a wall-clock time in tz such as "2026-10-27T09:00", or "in 10 minutes".'
  }),
  ...zone
}).annotate({ identifier: "Automation.Trigger.At" });
const Every = Struct({ type: tag("every"), every: DurationString, ...zone }).annotate({
  identifier: "Automation.Trigger.Every"
});
const Cron = Struct({ type: tag("cron"), cron: String, ...zone }).annotate({
  identifier: "Automation.Trigger.Cron"
});
const Event = Struct({
  type: tag("event"),
  server: NonEmptyString,
  event: NonEmptyString,
  args: Record(String, Json).pipe(optional)
}).annotate({ identifier: "Automation.Trigger.Event" });
const Trigger = Union([At, Every, Cron, Event]).pipe(
  toTaggedUnion("type"),
  annotate({ identifier: "Automation.Trigger" })
);
const absent = optionalKey(Never);
const Target = Union([
  Struct({ session: SessionID, subagent: absent }),
  Struct({ subagent: ID$1, session: absent })
]).annotate({ identifier: "Automation.Target" });
const runSessionID = (id, run) => SessionID.make(`ses_${id}_${run}`);
const isRunSession = (sessionID) => sessionID.startsWith("ses_aut_");
const PromptAction = Struct({ type: tag("prompt"), prompt: String, to: Target }).annotate({
  identifier: "Automation.Action.Prompt"
});
const CodeResult = Struct({
  state: Json.pipe(optional),
  done: Boolean.pipe(optional),
  send: Struct({
    prompt: String.check(isPattern(/\S/)),
    to: Struct({ subagent: ID$1.check(isPattern(/\S/)) }).pipe(optional)
  }).pipe(optional)
}).annotate({ identifier: "Automation.CodeResult" });
const decodeCodeResult = decodeUnknownResult(NullOr(CodeResult), { onExcessProperty: "error" });
const CodeAction = Struct({
  type: tag("code"),
  code: String,
  args: Json.pipe(optional)
}).annotate({ identifier: "Automation.Action.Code" });
const shellFields = { type: tag("shell"), command: NonEmptyString };
const ShellAction = Struct(shellFields).annotate({ identifier: "Automation.Action.Shell" });
const Action = Union([PromptAction, CodeAction, ShellAction]).pipe(
  toTaggedUnion("type"),
  annotate({ identifier: "Automation.Action" })
);
const Status = Literals(["active", "paused", "done"]).annotate({ identifier: "Automation.Status" });
const Outcome = Literals(["fired", "late", "skipped", "disabled", "failed", "expired"]).annotate({
  identifier: "Automation.Outcome"
});
const Info = Struct({
  id: ID,
  name: String,
  projectID: ProjectID,
  /** The Session that created it, if any. Deleting that Session does not delete the automation. */
  sessionID: SessionID.pipe(optional),
  directory: String,
  trigger: Trigger,
  tz: String,
  action: Action,
  expires: DateTimeUtcFromMillis.pipe(optional),
  status: Status,
  nextDueAt: DateTimeUtcFromMillis.pipe(optional),
  runCount: NonNegativeInt,
  lastRunAt: DateTimeUtcFromMillis.pipe(optional),
  lastOutcome: Outcome.pipe(optional),
  lastOutput: String.pipe(optional),
  state: Json.pipe(optional),
  time: Struct({ created: DateTimeUtcFromMillis, updated: DateTimeUtcFromMillis })
}).annotate({ identifier: "Automation.Info" });
const PromptActionInput = Struct({
  type: tag("prompt"),
  prompt: String.check(isMinLength(1)).annotate({
    description: "The message the target Session receives, with enough context to act on it without this conversation."
  }),
  to: Target.pipe(optional).annotate({
    description: 'Where the prompt goes: { session: "ses_..." }, or { subagent: "<agent>" } to start a new child of the creating Session with that agent each run. Defaults to the creating Session.'
  })
}).annotate({ identifier: "Automation.PromptActionInput" });
const CodeActionInput = Struct({
  type: tag("code"),
  code: String.check(isMinLength(1)).annotate({
    description: [
      "Code Mode JavaScript run on each trigger with no model (32 KB output cap).",
      'Call tools statically as tools.<ns>.<tool>(...) or tools["ns-name"].tool(...); each is authorized once at creation to run unattended.',
      "A shell command still running at its timeout is stopped and the call throws; it never moves to the background.",
      "Receives input = { state, now, runs, args } (also globals): state starts null, now is epoch ms, runs counts earlier runs.",
      "Event triggers also receive input.event = { id, timestamp, data }; data follows the event type's payloadSchema.",
      "Return nothing, or { state?, done?, send? }. JSON state is kept for the next run; done: true stops. lastOutput shows the delivery target and any logs.",
      "Return at most one send per run. { send: { prompt } } steers the creating session; { send: { prompt, to: { subagent } } } starts a permitted child that does not report back. No session IDs. Omit send to stay quiet. A rejected send commits neither state nor done.",
      'Example code string: if (runs < 2) return; return { done: true, send: { prompt: "Three checks elapsed. Review the build." } }'
    ].join(" ")
  }),
  args: Json.pipe(optional).annotate({ description: "JSON passed to every run as input.args." })
}).annotate({ identifier: "Automation.CodeActionInput" });
const ShellActionInput = Struct({
  ...shellFields,
  command: shellFields.command.annotate({
    description: "The fixed shell command to run on each trigger without a model."
  })
}).annotate({ identifier: "Automation.ShellActionInput" });
const ActionInput = Union([PromptActionInput, CodeActionInput, ShellActionInput]).pipe(
  toTaggedUnion("type"),
  annotate({ identifier: "Automation.ActionInput" })
);
const Request = Struct({
  name: String.check(isMinLength(1)).annotate({ description: "A short label shown in lists." }),
  trigger: Trigger.annotate({
    description: 'When it runs: { type: "at", at: "in 20 minutes" | "2026-10-27T09:00" }, { type: "every", every: "1 hour" } or { type: "cron", cron: "0 9 * * 1-5" }, each with an optional tz. Or { type: "event", server, event, args? } for a connected MCP server advertising push delivery.'
  }),
  action: ActionInput.annotate({
    description: 'What it does: { type: "prompt", prompt, to? } sends a prompt; { type: "code", code, args? } runs Code Mode; { type: "shell", command } runs a fixed shell command.'
  }),
  expires: String.pipe(optional).annotate({
    description: 'When it stops for good: an instant, a wall-clock time in tz, or "in 8 hours".'
  })
}).annotate({ identifier: "Automation.Request" });
const CreateInput = Struct({
  // A creating Session supplies the directory, default recipient, and authority for code or child actions.
  sessionID: SessionID.pipe(optional),
  directory: String.annotate({
    description: "Where it runs when there is no Session. Defaults to the server user's home folder."
  }).pipe(optional),
  ...Request.fields
}).annotate({ identifier: "Automation.CreateInput" });

export { Action, ActionInput, At, CodeAction, CodeActionInput, CodeResult, CreateInput, Cron, DurationString, Event, Every, ID, Info, Outcome, PromptAction, PromptActionInput, Request, ShellAction, ShellActionInput, Status, Target, Trigger, decodeCodeResult, durationMillis, isRunSession, runSessionID };
