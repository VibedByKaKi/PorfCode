import * as Artifact from "./artifact.mjs";
import { ephemeral, inventory } from './event.mjs';
import { ascending } from './identifier.mjs';
import { statics, optional } from './schema.mjs';
import { SessionID } from './session-id.mjs';
import { String, isStartingWith, brand, annotate, Trim, isNonEmpty, Literals, Struct, Array as ArraySchema, Record, Boolean, Finite } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const ID = String.check(isStartingWith("art_")).pipe(
  brand("Artifact.ID"),
  annotate({ identifier: "Artifact.ID" }),
  statics((schema) => ({
    create: () => schema.make("art_" + ascending())
  }))
);
const ProviderID = Trim.check(isNonEmpty()).pipe(
  brand("Artifact.ProviderID"),
  annotate({ identifier: "Artifact.ProviderID" })
);
const Capability = Literals(["static", "server-code", "sqlite", "durable-objects"]).annotate({
  identifier: "Artifact.Capability"
});
const Provider = Struct({
  id: ProviderID,
  name: String,
  capabilities: ArraySchema(Capability),
  default: Boolean
}).annotate({ identifier: "Artifact.Provider" });
const Time = Struct({
  created: Finite,
  updated: Finite
}).annotate({ identifier: "Artifact.Time" });
const Info = Struct({
  id: ID,
  provider: ProviderID,
  sessionID: SessionID.pipe(optional),
  title: String,
  entry: String,
  url: String,
  time: Time
}).annotate({ identifier: "Artifact.Info" });
const Content = Struct({
  info: Info,
  files: Record(String, String)
}).annotate({ identifier: "Artifact.Content" });
const CreateInput = Struct({
  title: String,
  files: Record(String, String),
  entry: String.pipe(optional),
  provider: ProviderID.pipe(optional),
  sessionID: SessionID.pipe(optional)
}).annotate({ identifier: "Artifact.CreateInput" });
const UpdateInput = Struct({
  title: String.pipe(optional),
  files: Record(String, String),
  entry: String.pipe(optional),
  sessionID: SessionID.pipe(optional)
}).annotate({ identifier: "Artifact.UpdateInput" });
const Updated = ephemeral({
  type: "artifact.updated",
  schema: {}
});
const Event = { Updated, Definitions: inventory(Updated) };

export { Capability, Content, CreateInput, Event, ID, Info, Provider, ProviderID, Time, UpdateInput };
