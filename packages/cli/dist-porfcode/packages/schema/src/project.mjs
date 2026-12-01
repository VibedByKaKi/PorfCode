import * as Project from "./project.mjs";
import { ephemeral, inventory } from './event.mjs';
import { optional, NonNegativeInt, AbsolutePath } from './schema.mjs';
import { ProjectID } from './project-id.mjs';
import { String, isPattern, Struct, Array as ArraySchema } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const ID = ProjectID;
const Vcs = String.check(isPattern(/^[a-z][a-z0-9._-]*$/u)).annotate({
  identifier: "Project.Vcs"
});
Struct({
  id: ID,
  directory: AbsolutePath,
  canonical: AbsolutePath
}).annotate({ identifier: "Project.Current" });
const Icon = Struct({
  url: optional(String),
  override: optional(String),
  color: optional(String)
}).annotate({ identifier: "Project.Icon" });
const Commands = Struct({
  start: optional(
    String.annotate({ description: "Startup script to run when creating a new workspace (worktree)" })
  )
}).annotate({ identifier: "Project.Commands" });
const Time = Struct({
  created: NonNegativeInt,
  updated: NonNegativeInt,
  active: NonNegativeInt,
  archived: optional(NonNegativeInt)
}).annotate({ identifier: "Project.Time" });
const Info = Struct({
  id: ID,
  canonical: AbsolutePath,
  vcs: optional(Vcs),
  name: optional(String),
  icon: optional(Icon),
  commands: optional(Commands),
  time: Time,
  sandboxes: ArraySchema(String)
}).annotate({ identifier: "Project" });
const UpdateInput = Struct({
  projectID: ID,
  canonical: optional(AbsolutePath),
  name: optional(String),
  icon: optional(Icon),
  commands: optional(Commands)
}).annotate({ identifier: "Project.UpdateInput" });
const Updated = ephemeral({ type: "project.updated", schema: Info.fields });
const Event = { Updated, Definitions: inventory(Updated) };

export { Commands, Event, ID, Icon, Info, Time, UpdateInput, Vcs };
