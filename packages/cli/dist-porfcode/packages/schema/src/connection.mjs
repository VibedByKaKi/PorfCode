import * as Connection from "./connection.mjs";
import { ID } from './credential.mjs';
import { optional } from './schema.mjs';
import { Struct, String, Literals, Literal, Union, toTaggedUnion } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Status = Struct({
  status: Literals(["needs_auth"]),
  message: String,
  url: optional(String)
}).annotate({ identifier: "Connection.Status" });
const CredentialInfo = Struct({
  type: Literal("credential"),
  id: ID,
  label: String,
  /** Whether the connection stores a key, an OAuth grant, or an external credential-source reference. */
  method: Literals(["key", "oauth", "external"]),
  status: optional(Status)
}).annotate({ identifier: "Connection.CredentialInfo" });
const EnvInfo = Struct({
  type: Literal("env"),
  name: String,
  status: optional(Status)
}).annotate({ identifier: "Connection.EnvInfo" });
const Info = Union([CredentialInfo, EnvInfo]).pipe(toTaggedUnion("type")).annotate({ identifier: "Connection.Info" });

export { Connection, CredentialInfo, EnvInfo, Info, Status };
