import * as SessionStatusEvent from "./session-status-event.mjs";
import { NonNegativeInt, optional } from './schema.mjs';
import { ephemeral, inventory } from './event.mjs';
import { SessionID } from './session-id.mjs';
import { Union, Struct, Literal, String } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Info = Union([
  Struct({
    type: Literal("idle")
  }),
  Struct({
    type: Literal("retry"),
    attempt: NonNegativeInt,
    message: String,
    action: optional(
      Struct({
        reason: String,
        provider: String,
        title: String,
        message: String,
        label: String,
        link: optional(String)
      })
    ),
    next: NonNegativeInt
  }),
  Struct({
    type: Literal("busy")
  })
]).annotate({ identifier: "SessionStatus" });
const Status = ephemeral({
  type: "session.status",
  // The bare SessionStatus identifier belongs to the status union above.
  identifier: "SessionStatusUpdated",
  schema: {
    sessionID: SessionID,
    status: Info
  }
});
const Idle = ephemeral({
  type: "session.idle",
  schema: {
    sessionID: SessionID
  }
});
const Definitions = inventory(Status, Idle);

export { Definitions, Idle, Info, Status };
