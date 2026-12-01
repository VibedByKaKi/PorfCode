import * as Skill from "./skill.mjs";
import { optional, AbsolutePath } from './schema.mjs';
import { ephemeral, inventory } from './event.mjs';
import { String, brand, annotate, Struct, tag, Boolean, suspend, Union, toTaggedUnion } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const ID = String.pipe(brand("Skill.ID"), annotate({ identifier: "Skill.ID" }));
const Name = String.pipe(brand("Skill.Name"), annotate({ identifier: "Skill.Name" }));
const DirectorySource = Struct({
  type: tag("directory"),
  path: AbsolutePath
}).annotate({ identifier: "Skill.DirectorySource" });
const UrlSource = Struct({
  type: tag("url"),
  url: String
}).annotate({ identifier: "Skill.UrlSource" });
const Info = Struct({
  id: ID,
  name: Name,
  description: String.pipe(optional),
  autoinvoke: Boolean.pipe(optional),
  path: AbsolutePath,
  content: String.annotate({
    description: "The SKILL.md body. Empty for a skill whose body loads on demand, such as an MCP skill."
  })
}).annotate({ identifier: "Skill.Info" });
const Updated = ephemeral({ type: "skill.updated", schema: {} });
const Event = { Updated, Definitions: inventory(Updated) };
const EmbeddedSource = Struct({
  type: tag("embedded"),
  skill: suspend(() => Info)
}).annotate({ identifier: "Skill.EmbeddedSource" });
const Source = Object.assign(
  Union([DirectorySource, UrlSource, EmbeddedSource]).pipe(
    toTaggedUnion("type"),
    annotate({ identifier: "Skill.Source" })
  ),
  {
    equals: (a, b) => {
      if (a.type !== b.type) return false;
      if (a.type === "directory" && b.type === "directory") return a.path === b.path;
      if (a.type === "url" && b.type === "url") return a.url === b.url;
      if (a.type === "embedded" && b.type === "embedded") return a.skill.id === b.skill.id;
      return false;
    },
    key: (source) => source.type === "directory" ? `directory:${source.path}` : source.type === "url" ? `url:${source.url}` : `embedded:${source.skill.id}`
  }
);

export { DirectorySource, EmbeddedSource, Event, ID, Info, Name, Skill, Source, UrlSource };
