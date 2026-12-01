import * as Config from "./config.mjs";
import { inventory, ephemeral } from './event.mjs';
import { Ruleset } from './permission.mjs';
import { AbsolutePath, optional } from './schema.mjs';
import { Info as Info$d } from './config/agent.mjs';
import { Info as Info$9 } from './config/media.mjs';
import { Info as Info$6 } from './config/compaction.mjs';
import { Info as Info$5 } from './config/command.mjs';
import { Info as Info$1 } from './config/experimental.mjs';
import { Info as Info$b } from './config/formatter.mjs';
import { Info as Info$a } from './config/lsp.mjs';
import { Info as Info$7 } from './config/mcp.mjs';
import { Selection as Selection$1 } from './config/model.mjs';
import { Plugins } from './config/plugin.mjs';
import { Info as Info$e } from './config/policy.mjs';
import { Info as Info$2 } from './config/provider.mjs';
import { Info as Info$4 } from './config/reference.mjs';
import { Selection } from './config/websearch.mjs';
import { Info as Info$8 } from './config/tool-output.mjs';
import { Info as Info$c } from './config/watcher.mjs';
import { Warming } from './config/warming.mjs';
import { Info as Info$3 } from './config/worktree.mjs';
import { Class, Literal, Record, String, Array as ArraySchema, Boolean, Struct, Literals, Union, NullOr } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

class Info extends Class("Config.Info")({
  $schema: optional(String).annotate({
    description: "JSON schema reference for configuration validation"
  }),
  shell: String.pipe(optional).annotate({
    description: "Default shell to use for terminal and shell tool execution"
  }),
  model: Selection$1.pipe(optional).annotate({
    description: "Default model to use when no session or agent model is selected"
  }),
  default_agent: String.pipe(optional).annotate({
    description: "Default primary agent to use when no session agent is selected"
  }),
  update: Literals(["disable", "notify", "auto"]).pipe(optional).annotate({
    description: "Disable updates, notify when one is available, or install updates automatically"
  }),
  share: Literals(["manual", "auto", "disabled"]).pipe(optional).annotate({
    description: "Control whether sessions may be shared manually, automatically, or not at all"
  }),
  enterprise: Struct({
    url: String.pipe(optional)
  }).pipe(optional).annotate({
    description: "Enterprise sharing service configuration"
  }),
  username: String.pipe(optional).annotate({
    description: "Username displayed in conversations and used for telemetry identity"
  }),
  timezone: String.pipe(optional).annotate({
    description: "IANA time zone for schedules, e.g. America/Los_Angeles. Defaults to the server's local zone"
  }),
  automations: Boolean.pipe(optional).annotate({
    description: "Run prompts, shell commands or Code Mode actions on a timer, on a cron schedule, or on push events from connected MCP servers. Defaults to true; set false to disable."
  }),
  permissions: Ruleset.pipe(optional).annotate({
    description: "Ordered tool permission rules applied to agent tool use"
  }),
  policies: Info$e.pipe(ArraySchema, optional).annotate({
    description: "Ordered policies controlling access to providers, tools, and integrations"
  }),
  agents: Record(String, Info$d).pipe(optional).annotate({
    description: "Named built-in agent overrides and custom agent definitions"
  }),
  snapshots: Boolean.pipe(optional).annotate({
    description: "Enable snapshots used for undo and revert behavior"
  }),
  watcher: Info$c.pipe(optional).annotate({
    description: "Filesystem watcher configuration"
  }),
  formatter: Info$b.pipe(optional).annotate({
    description: "Enable built-in formatters or configure formatter overrides"
  }),
  lsp: Info$a.pipe(optional).annotate({
    description: "Enable built-in language servers or configure server overrides"
  }),
  media: Info$9.pipe(optional).annotate({
    description: "Media processing configuration"
  }),
  tool_output: Info$8.pipe(optional).annotate({
    description: "Tool output truncation thresholds"
  }),
  mcp: Info$7.pipe(optional).annotate({
    description: "MCP server configuration"
  }),
  compaction: Info$6.pipe(optional).annotate({
    description: "Conversation compaction behavior"
  }),
  skills: String.pipe(ArraySchema, optional).annotate({
    description: "Additional paths or URLs to discover skills from"
  }),
  commands: Record(String, Info$5).pipe(optional).annotate({
    description: "Named slash command definitions"
  }),
  instructions: String.pipe(ArraySchema, optional).annotate({
    description: "Additional paths or URLs supplying ambient instructions"
  }),
  references: Info$4.pipe(optional).annotate({
    description: "Named local directories or Git repositories available as external context"
  }),
  websearch: Selection.pipe(optional).annotate({
    description: "Web search provider selection"
  }),
  plugins: Plugins.pipe(optional).annotate({
    description: "Ordered plugin enablement directives and external package declarations"
  }),
  worktree: Info$3.pipe(optional).annotate({
    description: "Directory defaults for local worktree creation"
  }),
  warming: Warming.pipe(optional).annotate({
    description: "Keep recently active sessions warm with transient model requests (default: false)"
  }),
  providers: Record(String, Info$2).pipe(optional),
  experimental: Info$1.pipe(optional)
}) {
}
const Patch = Struct({
  shell: NullOr(String)
}).annotate({ identifier: "Config.Patch" });
let Document$1 = class Document extends Class("Config.Document")({
  type: Literal("document"),
  path: AbsolutePath.pipe(optional),
  info: Info
}) {
};
class Directory extends Class("Config.Directory")({
  type: Literal("directory"),
  path: AbsolutePath
}) {
}
const Entry = Union([Document$1, Directory]).annotate({
  identifier: "Config.Entry"
});
const Updated = ephemeral({
  type: "config.updated",
  schema: {}
});
const Event = { Updated, Definitions: inventory(Updated) };

export { Directory, Document$1 as Document, Entry, Event, Info, Patch };
