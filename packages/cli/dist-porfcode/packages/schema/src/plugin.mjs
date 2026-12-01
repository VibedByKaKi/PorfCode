import * as Plugin from "./plugin.mjs";
import { inventory, ephemeral } from './event.mjs';
import { optional } from './schema.mjs';
import { Struct, String, Record, Json, brand, annotate, Union, Literal } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const ID = String.pipe(brand("Plugin.ID"), annotate({ identifier: "Plugin.ID" }));
const Source = Union([
  Struct({ type: Literal("builtin") }),
  Struct({
    type: Literal("package"),
    target: String,
    version: String.pipe(optional),
    outdated: Literal(true).pipe(optional),
    updating: Literal(true).pipe(optional)
  }),
  Struct({ type: Literal("local"), path: String }),
  Struct({ type: Literal("sdk") })
]).annotate({ identifier: "Plugin.Source" });
const Features = Struct({
  server: Literal(true).pipe(optional),
  tui: Literal(true).pipe(optional),
  rpc: Literal(true).pipe(optional),
  /** The package exports `./gui-experimental`, the GUI bundle the desktop app loads. */
  gui: Literal(true).pipe(optional)
}).annotate({ identifier: "Plugin.Features" });
const GuiBundle = Struct({
  /** The bundle's CommonJS code. */
  code: String,
  /** An opaque value that changes whenever the plugin, its options or its bundle change. */
  revision: String,
  /** The plugin's options from its `opencode.json` entry, as its server entry receives them. */
  options: Record(String, Json)
}).annotate({ identifier: "Plugin.GuiBundle" });
const State = Union([
  Struct({ status: Literal("active") }),
  Struct({ status: Literal("failed"), error: String, ref: String.pipe(optional) })
]).annotate({ identifier: "Plugin.State" });
const Info = Struct({
  id: ID.pipe(optional),
  source: Source,
  features: Features,
  state: State
}).annotate({ identifier: "Plugin.Info" });
const Updated = ephemeral({
  type: "plugin.updated",
  schema: {}
});
const Event = { Updated, Definitions: inventory(Updated) };

export { Event, Features, GuiBundle, ID, Info, Source, State };
