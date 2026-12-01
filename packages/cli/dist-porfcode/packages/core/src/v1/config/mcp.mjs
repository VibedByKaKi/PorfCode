import * as ConfigMCPV1 from "./mcp.mjs";
import { PositiveInt } from '../../../../schema/src/schema.mjs';
import { Union, Struct, optional, Boolean, Record, String, mutable, Array as ArraySchema, Literal, Int, isBetween } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Local = Struct({
  type: Literal("local").annotate({ description: "Type of MCP server connection" }),
  command: mutable(ArraySchema(String)).annotate({
    description: "Command and arguments to run the MCP server"
  }),
  cwd: optional(String).annotate({
    description: "Working directory for the MCP server process. Relative paths resolve from the workspace directory."
  }),
  environment: optional(Record(String, String)).annotate({
    description: "Environment variables to set when running the MCP server"
  }),
  enabled: optional(Boolean).annotate({
    description: "Enable or disable the MCP server on startup"
  }),
  codemode: optional(Boolean).annotate({
    description: "Expose this server's tools through Code Mode. Defaults to true."
  }),
  timeout: optional(PositiveInt).annotate({
    description: "Timeout in ms for MCP server requests. Defaults to 5000 (5 seconds) if not specified."
  })
}).annotate({ identifier: "McpLocalConfig" });
const OAuth = Struct({
  clientId: optional(String).annotate({
    description: "OAuth client ID. If not provided, dynamic client registration (RFC 7591) will be attempted."
  }),
  clientSecret: optional(String).annotate({
    description: "OAuth client secret (if required by the authorization server)"
  }),
  scope: optional(String).annotate({ description: "OAuth scopes to request during authorization" }),
  callbackPort: optional(Int.check(isBetween({ minimum: 1, maximum: 65535 }))).annotate({
    description: "Port for the local OAuth callback server (default: 19876). Shorthand for redirectUri when only the port needs changing. Ignored if redirectUri is set."
  }),
  redirectUri: optional(String).annotate({
    description: "OAuth redirect URI (default: http://127.0.0.1:19876/mcp/oauth/callback)."
  })
}).annotate({ identifier: "McpOAuthConfig" });
const Remote = Struct({
  type: Literal("remote").annotate({ description: "Type of MCP server connection" }),
  url: String.annotate({ description: "URL of the remote MCP server" }),
  enabled: optional(Boolean).annotate({
    description: "Enable or disable the MCP server on startup"
  }),
  codemode: optional(Boolean).annotate({
    description: "Expose this server's tools through Code Mode. Defaults to true."
  }),
  headers: optional(Record(String, String)).annotate({
    description: "Headers to send with the request"
  }),
  oauth: optional(Union([OAuth, Literal(false)])).annotate({
    description: "OAuth authentication configuration for the MCP server. Set to false to disable OAuth auto-detection."
  }),
  timeout: optional(PositiveInt).annotate({
    description: "Timeout in ms for MCP server requests. Defaults to 5000 (5 seconds) if not specified."
  })
}).annotate({ identifier: "McpRemoteConfig" });
const Info = Union([Local, Remote]).annotate({ discriminator: "type" });

export { Info, Local, OAuth, Remote };
