import * as PermissionV1 from "./permission.mjs";
import { ephemeral, inventory } from '../event.mjs';
import { ascending } from '../identifier.mjs';
import { ID as ID$1 } from '../project.mjs';
import { statics } from '../schema.mjs';
import { SessionID } from '../session-id.mjs';
import { String, isStartingWith, brand, Literals, Struct, Array as ArraySchema, optional, Record, Unknown } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const ID = String.check(isStartingWith("per")).pipe(
  brand("PermissionV1.ID"),
  statics((schema) => ({ ascending: (id) => schema.make(id ?? "per_" + ascending()) }))
);
const Action = Literals(["allow", "deny", "ask"]).annotate({ identifier: "PermissionV1.Action" });
const Rule = Struct({ permission: String, pattern: String, action: Action }).annotate({
  identifier: "PermissionV1.Rule"
});
const Ruleset = ArraySchema(Rule).annotate({ identifier: "PermissionV1.Ruleset" });
const Request = Struct({
  id: ID,
  sessionID: SessionID,
  permission: String,
  patterns: ArraySchema(String),
  metadata: Record(String, Unknown),
  always: ArraySchema(String),
  tool: optional(Struct({ messageID: String, callID: String }))
}).annotate({ identifier: "PermissionV1.Request" });
const Reply = Literals(["once", "always", "reject"]);
const ReplyBody = Struct({ reply: Reply, message: optional(String) }).annotate({
  identifier: "PermissionV1.ReplyBody"
});
Struct({ projectID: ID$1, patterns: ArraySchema(String) }).annotate({
  identifier: "PermissionV1.Approval"
});
Struct({ ...Request.fields, id: optional(ID), ruleset: Ruleset }).annotate({
  identifier: "PermissionV1.AskInput"
});
Struct({ requestID: ID, ...ReplyBody.fields }).annotate({
  identifier: "PermissionV1.ReplyInput"
});
const Asked = ephemeral({ type: "permission.asked", schema: Request.fields });
const Replied = ephemeral({
  type: "permission.replied",
  schema: { sessionID: SessionID, requestID: ID, reply: Reply }
});
({ Definitions: inventory(Asked, Replied) });

export { Action, ID, Reply, ReplyBody, Request, Rule, Ruleset };
