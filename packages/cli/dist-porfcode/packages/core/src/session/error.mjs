import * as SessionErrors from "./error.mjs";
import { ID as ID$3 } from '../../../schema/src/agent.mjs';
import { ID as ID$2 } from '../../../schema/src/skill.mjs';
import { ID } from '../../../schema/src/session-message.mjs';
import { ID as ID$1 } from '../../../schema/src/session.mjs';
import { Error } from '../../../schema/src/session-error.mjs';
import { TaggedError, String } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

class NotFoundError extends TaggedError()("Session.NotFoundError", {
  sessionID: ID$1
}) {
}
class InvalidListCursorError extends TaggedError()(
  "Session.InvalidListCursorError",
  {}
) {
  get message() {
    return "Invalid cursor";
  }
}
class MessageNotFoundError extends TaggedError()("Session.MessageNotFoundError", {
  sessionID: ID$1,
  messageID: ID
}) {
}
class ForkEmptyError extends TaggedError()("Session.ForkEmptyError", {
  sessionID: ID$1
}) {
  get message() {
    return `Cannot fork empty session: ${this.sessionID}`;
  }
}
class MessageDecodeError extends TaggedError()("Session.MessageDecodeError", {
  sessionID: ID$1,
  messageID: ID
}) {
  get message() {
    return `Failed to decode message ${this.messageID} in session ${this.sessionID}`;
  }
}
class AgentNotFoundError extends TaggedError()("Session.AgentNotFoundError", {
  sessionID: ID$1,
  agent: ID$3
}) {
  get message() {
    return `Agent not found: "${this.agent}"`;
  }
}
class StepFailedError extends TaggedError()("Session.StepFailedError", {
  error: Error
}) {
  get message() {
    return this.error.message;
  }
}
class PromptConflictError extends TaggedError()("Session.PromptConflictError", {
  sessionID: ID$1,
  messageID: ID
}) {
}
class SyntheticConflictError extends TaggedError()(
  "Session.SyntheticConflictError",
  {
    sessionID: ID$1,
    inputID: ID
  }
) {
}
class AttachmentError extends TaggedError()("Session.AttachmentError", {
  uri: String,
  message: String
}) {
}
class CompactionConflictError extends TaggedError()(
  "Session.CompactionConflictError",
  {
    sessionID: ID$1,
    inputID: ID
  }
) {
}
class BusyError extends TaggedError()("Session.BusyError", {
  sessionID: ID$1
}) {
}
class InboxConflictError extends TaggedError()("Session.InboxConflictError", {
  sessionID: ID$1,
  inboxID: ID
}) {
}
class ShellStartError extends TaggedError()("Session.ShellStartError", {
  sessionID: ID$1,
  message: String
}) {
}
class SkillNotFoundError extends TaggedError()("Session.SkillNotFoundError", {
  skill: ID$2
}) {
}

export { AgentNotFoundError, AttachmentError, BusyError, CompactionConflictError, ForkEmptyError, InboxConflictError, InvalidListCursorError, MessageDecodeError, MessageNotFoundError, NotFoundError, PromptConflictError, ShellStartError, SkillNotFoundError, StepFailedError, SyntheticConflictError };
