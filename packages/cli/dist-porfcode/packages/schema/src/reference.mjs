import * as Reference from "./reference.mjs";
import { optional, AbsolutePath } from './schema.mjs';
import { ephemeral, inventory } from './event.mjs';
import { Struct, Boolean, String, Literal, Union, toTaggedUnion } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Updated = ephemeral({ type: "reference.updated", schema: {} });
const Event = { Updated, Definitions: inventory(Updated) };
const LocalSource = Struct({
  type: Literal("local"),
  path: AbsolutePath,
  description: String.pipe(optional),
  hidden: Boolean.pipe(optional)
}).annotate({ identifier: "Reference.LocalSource" });
const GitSource = Struct({
  type: Literal("git"),
  repository: String,
  branch: String.pipe(optional),
  description: String.pipe(optional),
  hidden: Boolean.pipe(optional)
}).annotate({ identifier: "Reference.GitSource" });
const Source = Union([LocalSource, GitSource]).pipe(toTaggedUnion("type")).annotate({ identifier: "Reference.Source" });
const Info = Struct({
  name: String,
  path: AbsolutePath,
  description: String.pipe(optional),
  hidden: Boolean.pipe(optional),
  source: Source
}).annotate({ identifier: "Reference.Info" });

export { Event, GitSource, Info, LocalSource, Reference, Source };
