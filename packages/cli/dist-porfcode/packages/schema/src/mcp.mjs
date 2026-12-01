import * as Mcp from "./mcp.mjs";
import { PositiveInt, optional } from './schema.mjs';
import { IntegrationID } from './integration-id.mjs';
import { Class, Literals, Boolean, Record, String, Array as ArraySchema, Literal, Int, isBetween, Union, toTaggedUnion, Struct, Number, annotate } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

class TimeoutConfig extends Class("Mcp.TimeoutConfig")({
  startup: PositiveInt.pipe(optional).annotate({
    description: "Maximum time in milliseconds to establish and initialize the MCP server."
  }),
  catalog: PositiveInt.pipe(optional).annotate({
    description: "Maximum time in milliseconds to wait for MCP discovery requests such as tools/list and prompts/list."
  }),
  execution: PositiveInt.pipe(optional).annotate({
    description: "Maximum time in milliseconds to wait for MCP tool and prompt execution."
  })
}) {
}
const Protocol = Literals(["legacy", "auto", "2026-07-28"]).annotate({
  identifier: "Mcp.Protocol",
  description: 'MCP protocol negotiation. "auto" (default) probes for the 2026-07-28 revision and falls back to legacy when the server does not support it. "legacy" opens with the initialize handshake and speaks protocol revisions up to 2025-11-25. "2026-07-28" requires that revision and fails otherwise.'
});
class LocalConfig extends Class("Mcp.LocalConfig")({
  type: Literal("local"),
  command: String.pipe(ArraySchema),
  cwd: String.pipe(optional).annotate({
    description: "Working directory for the MCP server process. Relative paths resolve from the workspace directory."
  }),
  environment: Record(String, String).pipe(optional),
  disabled: Boolean.pipe(optional),
  codemode: Boolean.pipe(optional).annotate({
    description: "Expose this server's tools through Code Mode. Defaults to true."
  }),
  timeout: TimeoutConfig.pipe(optional),
  protocol: Protocol.pipe(optional),
  pool: Boolean.pipe(optional).annotate({
    description: 'Share one connection to this server across every directory that configures it identically, instead of one per directory. Only connections that negotiate the 2026-07-28 revision are shared; an unset "protocol" becomes "auto", and "legacy" never shares. Defaults to false.'
  })
}) {
}
class OAuthConfig extends Class("Mcp.OAuthConfig")({
  client_id: String.pipe(optional),
  client_secret: String.pipe(optional),
  scope: String.pipe(optional),
  callback_port: Int.check(isBetween({ minimum: 1, maximum: 65535 })).pipe(optional),
  redirect_uri: String.pipe(optional),
  auth_server_metadata_url: String.pipe(optional).annotate({
    description: "URL of the OAuth or OpenID Connect authorization server metadata document. Set when the MCP server does not publish protected resource metadata that names its authorization server."
  })
}) {
}
class RemoteConfig extends Class("Mcp.RemoteConfig")({
  type: Literal("remote"),
  url: String,
  headers: Record(String, String).pipe(optional),
  oauth: Union([OAuthConfig, Literal(false)]).pipe(optional),
  disabled: Boolean.pipe(optional),
  codemode: Boolean.pipe(optional).annotate({
    description: "Expose this server's tools through Code Mode. Defaults to true."
  }),
  timeout: TimeoutConfig.pipe(optional),
  protocol: Protocol.pipe(optional),
  pool: Boolean.pipe(optional).annotate({
    description: 'Share one connection to this server across every directory that configures it identically, instead of one per directory. Only connections that negotiate the 2026-07-28 revision are shared; an unset "protocol" becomes "auto", and "legacy" never shares. Defaults to false.'
  })
}) {
}
const ServerConfig = Union([LocalConfig, RemoteConfig]).pipe(toTaggedUnion("type"));
const Connected = Struct({ status: Literal("connected") }).annotate({
  identifier: "Mcp.Status.Connected"
});
const Pending = Struct({ status: Literal("pending") }).annotate({
  identifier: "Mcp.Status.Pending"
});
const Disabled = Struct({ status: Literal("disabled") }).annotate({
  identifier: "Mcp.Status.Disabled"
});
const Failed = Struct({ status: Literal("failed"), error: String }).annotate({
  identifier: "Mcp.Status.Failed"
});
const NeedsAuth = Struct({ status: Literal("needs_auth"), error: String }).annotate({
  identifier: "Mcp.Status.NeedsAuth"
});
const Status = Union([Connected, Pending, Disabled, Failed, NeedsAuth]).pipe(
  toTaggedUnion("status")
);
Union([
  Struct({ status: Literal("pending") }),
  Struct({ status: Literal("active") }),
  Struct({ status: Literal("ended"), reason: Literal("unavailable") }),
  Struct({
    status: Literal("ended"),
    reason: Literals(["terminated", "rejected"]),
    error: Struct({ code: Number, message: String })
  })
]).annotate({ identifier: "Mcp.SubscriptionStatus" });
const Server = Struct({
  name: String,
  status: Status,
  // Display title from the connected server's `serverInfo.title`; absent while disconnected or when not provided.
  title: optional(String),
  // Set for remote servers registered as OAuth integrations; lets clients act on the right integration
  // without matching by name, which could collide with provider or plugin integrations.
  integrationID: optional(IntegrationID)
}).annotate({ identifier: "Mcp.Server" });
const Resource = Struct({
  server: String,
  name: String,
  uri: String,
  description: optional(String),
  mimeType: optional(String)
}).annotate({ identifier: "Mcp.Resource" });
const ResourceTemplate = Struct({
  server: String,
  name: String,
  uriTemplate: String,
  description: optional(String),
  mimeType: optional(String)
}).annotate({ identifier: "Mcp.ResourceTemplate" });
const ResourceCatalog = Struct({
  resources: ArraySchema(Resource),
  templates: ArraySchema(ResourceTemplate)
}).annotate({ identifier: "Mcp.ResourceCatalog" });
const ResourceContentPart = Union([
  Struct({
    type: Literal("text"),
    uri: String,
    text: String,
    mimeType: optional(String)
  }),
  Struct({
    type: Literal("blob"),
    uri: String,
    blob: String,
    mimeType: optional(String)
  })
]).pipe(toTaggedUnion("type"), annotate({ identifier: "Mcp.ResourceContentPart" }));
const ResourceContent = Struct({
  server: String,
  uri: String,
  contents: ArraySchema(ResourceContentPart)
}).annotate({ identifier: "Mcp.ResourceContent" });

export { LocalConfig, OAuthConfig, Protocol, RemoteConfig, Resource, ResourceCatalog, ResourceContent, ResourceContentPart, ResourceTemplate, Server, ServerConfig, Status, TimeoutConfig };
