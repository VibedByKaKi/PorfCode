import * as Permission from "./permission.mjs";
import { statics, optional } from './schema.mjs';
import { ephemeral, inventory } from './event.mjs';
import { ascending } from './identifier.mjs';
import { SessionID } from './session-id.mjs';
import { String, isStartingWith, brand, annotate, Union, Struct, Literal, Record, Unknown, Array as ArraySchema, Literals } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const ID = String.check(isStartingWith("per")).pipe(
  brand("Permission.ID"),
  annotate({ identifier: "Permission.ID" }),
  statics((schema) => ({ create: (id) => schema.make(id ?? "per_" + ascending()) }))
);
const Source = Union([
  Struct({
    type: Literal("tool"),
    messageID: String,
    id: String
  })
]).annotate({ identifier: "Permission.Source" });
const RequestFields = {
  sessionID: SessionID,
  action: String,
  resources: ArraySchema(String),
  save: ArraySchema(String).pipe(optional),
  metadata: Record(String, Unknown).pipe(optional),
  source: Source.pipe(optional),
  message: String.pipe(optional)
};
const Request = Struct({
  id: ID,
  ...RequestFields
}).annotate({ identifier: "Permission.Request" });
const Reply = Literals(["once", "always", "reject"]).annotate({ identifier: "Permission.Reply" });
const Asked = ephemeral({ type: "permission.asked", schema: Request.fields });
const Replied = ephemeral({
  type: "permission.replied",
  schema: {
    sessionID: SessionID,
    requestID: ID,
    reply: Reply
  }
});
const Event = { Asked, Replied, Definitions: inventory(Asked, Replied) };
const Effect = Literals(["allow", "deny", "ask"]).annotate({ identifier: "Permission.Effect" });
const Rule = Struct({
  action: String,
  resource: String,
  effect: Effect
}).annotate({ identifier: "Permission.Rule" });
const Ruleset = ArraySchema(Rule).annotate({ identifier: "Permission.Ruleset" });

export { Effect, Event, ID, Reply, Request, Rule, Ruleset, Source };
