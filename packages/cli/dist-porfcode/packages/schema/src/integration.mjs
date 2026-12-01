import * as Integration from "./integration.mjs";
import { optional, statics } from './schema.mjs';
import { ephemeral, inventory } from './event.mjs';
import { Info as Info$1 } from './connection.mjs';
import { ascending } from './identifier.mjs';
import { IntegrationID, IntegrationMethodID } from './integration-id.mjs';
import { Fields } from './form.mjs';
import { Struct, Literal, Array as ArraySchema, String, Union, toTaggedUnion, Record, Any, brand, annotate, Class, optionalKey, Literals, Number } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const ID = IntegrationID;
const MethodID = IntegrationMethodID;
const OAuthMethod = Struct({
  id: MethodID,
  type: Literal("oauth"),
  label: String,
  form: optional(Fields)
}).annotate({ identifier: "Integration.OAuthMethod" });
const CommandMethod = Struct({
  id: MethodID,
  type: Literal("command"),
  label: String,
  command: ArraySchema(String)
}).annotate({ identifier: "Integration.CommandMethod" });
const KeyMethod = Struct({
  type: Literal("key"),
  label: optional(String),
  form: optional(Fields)
}).annotate({ identifier: "Integration.KeyMethod" });
const ExternalMethod = Struct({
  id: MethodID,
  type: Literal("external"),
  label: String,
  form: optional(Fields)
}).annotate({ identifier: "Integration.ExternalMethod" });
const EnvMethod = Struct({
  type: Literal("env"),
  names: ArraySchema(String)
}).annotate({ identifier: "Integration.EnvMethod" });
const Method = Union([OAuthMethod, CommandMethod, KeyMethod, ExternalMethod, EnvMethod]).pipe(toTaggedUnion("type")).annotate({ identifier: "Integration.Method" });
const Updated = ephemeral({
  type: "integration.updated",
  schema: {}
});
const Event = { Updated, Definitions: inventory(Updated) };
const Ref = Struct({
  id: ID,
  name: String,
  metadata: optional(Record(String, Any))
}).annotate({ identifier: "Integration.Ref" });
const Info = Struct({
  id: ID,
  name: String,
  metadata: optional(Record(String, Any)),
  methods: ArraySchema(Method),
  connections: ArraySchema(Info$1)
}).annotate({ identifier: "Integration.Info" });
const AttemptID = String.pipe(
  brand("Integration.AttemptID"),
  annotate({ identifier: "Integration.AttemptID" }),
  statics((schema) => ({ create: () => schema.make("con_" + ascending()) }))
);
const AttemptTime = Struct({
  created: Number,
  expires: Number
});
class Attempt extends Class("Integration.Attempt")({
  attemptID: AttemptID,
  url: String,
  instructions: String,
  mode: Literals(["auto", "code"]),
  /** An `auto` attempt also accepts the redirect URL pasted from the browser as its `code`. */
  paste: optionalKey(Literal(true)),
  time: AttemptTime
}) {
}
const AttemptStatus = Union([
  Struct({ status: Literal("pending"), time: AttemptTime }),
  Struct({ status: Literal("complete"), time: AttemptTime }),
  Struct({ status: Literal("failed"), message: String, time: AttemptTime }),
  Struct({ status: Literal("expired"), time: AttemptTime })
]).pipe(toTaggedUnion("status")).annotate({ identifier: "Integration.AttemptStatus" });
const CommandAttempt = Struct({
  attemptID: AttemptID,
  time: AttemptTime
}).annotate({ identifier: "Integration.CommandAttempt" });
const CommandAttemptStatus = Union([
  Struct({ status: Literal("pending"), message: optional(String), time: AttemptTime }),
  Struct({ status: Literal("complete"), time: AttemptTime }),
  Struct({ status: Literal("failed"), message: String, time: AttemptTime }),
  Struct({ status: Literal("expired"), time: AttemptTime })
]).pipe(toTaggedUnion("status")).annotate({ identifier: "Integration.CommandAttemptStatus" });

export { Attempt, AttemptID, AttemptStatus, CommandAttempt, CommandAttemptStatus, CommandMethod, EnvMethod, Event, ExternalMethod, ID, Info, Integration, KeyMethod, Method, MethodID, OAuthMethod, Ref };
