import * as Credential from "./credential.mjs";
import { statics, optional, NonNegativeInt } from './schema.mjs';
import { ephemeral, inventory } from './event.mjs';
import { IntegrationID, IntegrationMethodID } from './integration-id.mjs';
import { ascending } from './identifier.mjs';
import { String, brand, annotate, NullOr, Struct, Record, Literal, Union, toTaggedUnion, Boolean, Unknown } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const ID = String.pipe(
  brand("Credential.ID"),
  annotate({ identifier: "Credential.ID" }),
  statics((schema) => ({ create: () => schema.make("cred_" + ascending()) }))
);
const Updated = ephemeral({
  type: "credential.updated",
  schema: { integrationID: IntegrationID, credentialID: ID }
});
const Switched = ephemeral({
  type: "credential.switched",
  schema: { integrationID: IntegrationID, credentialID: NullOr(ID) }
});
const Event = {
  Updated,
  Switched,
  Definitions: inventory(Updated, Switched)
};
const OAuth = Struct({
  type: Literal("oauth"),
  methodID: IntegrationMethodID,
  refresh: String,
  access: String,
  expires: NonNegativeInt,
  metadata: optional(Record(String, Unknown))
}).annotate({ identifier: "Credential.OAuth" });
const Key = Struct({
  type: Literal("key"),
  key: String,
  metadata: optional(Record(String, Unknown))
}).annotate({ identifier: "Credential.Key" });
const External = Struct({
  type: Literal("external"),
  methodID: IntegrationMethodID,
  metadata: optional(Record(String, Unknown))
}).annotate({ identifier: "Credential.External" });
const Value = Union([OAuth, Key, External]).pipe(toTaggedUnion("type")).annotate({ identifier: "Credential.Value" });
const Entry = Struct({
  id: ID,
  integrationID: IntegrationID,
  label: String,
  active: Boolean,
  value: Value
}).annotate({ identifier: "Credential.Entry" });
const CreateInput = Struct({
  id: optional(ID),
  integrationID: IntegrationID,
  label: optional(String),
  value: Value,
  activate: optional(Boolean)
}).annotate({ identifier: "Credential.CreateInput" });

export { CreateInput, Credential, Entry, Event, External, ID, Key, OAuth, Value };
