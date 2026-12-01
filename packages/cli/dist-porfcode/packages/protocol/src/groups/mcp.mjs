import { Server, ServerConfig, ResourceCatalog } from '../../../schema/src/mcp.mjs';
import { response } from '../../../schema/src/location.mjs';
import { ConnectToken } from '../../../schema/src/pty-ticket.mjs';
import { McpServerNotFoundError, ForbiddenError, LocationNotFoundError } from '../errors.mjs';
import { LocationQuery, locationQueryOpenApi } from './location.mjs';
import { PTY_CONNECT_TICKET_QUERY, PTY_CONNECT_TOKEN_HEADER, PTY_CONNECT_TOKEN_HEADER_VALUE } from './pty.mjs';
import { make } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiGroup.mjs';
import { get, put, delete as del, post } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiEndpoint.mjs';
import { Array as ArraySchema, String, Struct, optional, Boolean, isPattern } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { annotations } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/OpenApi.mjs';
import { NoContent } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiSchema.mjs';

const MCP_CLIENT_PATH = "/api/experimental/client-mcp";
function hasMcpClientTicketURL(url) {
  return url.pathname === MCP_CLIENT_PATH && !!url.searchParams.get(PTY_CONNECT_TICKET_QUERY);
}
const McpClientQuery = Struct({
  ...LocationQuery.fields,
  name: String.check(isPattern(/^[a-zA-Z0-9_-]+$/)).annotateKey({
    description: "Name of the MCP server the client hosts."
  })
});
const makeMcpGroup = (locationMiddleware) => make("server.mcp").add(
  get("mcp.list", "/api/mcp", {
    query: LocationQuery,
    success: response(ArraySchema(Server))
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "mcp.list",
      summary: "List MCP servers",
      description: "Retrieve configured MCP servers and their connection status."
    })
  )
).add(
  put("mcp.add", "/api/experimental/mcp/:server", {
    params: { server: String },
    query: LocationQuery,
    // Wrapped in a struct because the client codegen flattens payload fields and cannot
    // represent a top-level union payload.
    payload: Struct({ config: ServerConfig }),
    success: NoContent
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "experimental.mcp.add",
      summary: "Add MCP server",
      description: "Add an MCP server at runtime or replace an existing one, connecting it immediately."
    })
  )
).add(
  del("mcp.remove", "/api/experimental/mcp/:server", {
    params: { server: String },
    query: LocationQuery,
    success: NoContent,
    error: McpServerNotFoundError
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "experimental.mcp.remove",
      summary: "Remove MCP server",
      description: "Stop an MCP server and remove it from the runtime set until restart."
    })
  )
).add(
  post("mcp.connect", "/api/experimental/mcp/:server/connect", {
    params: { server: String },
    query: LocationQuery,
    success: NoContent,
    error: McpServerNotFoundError
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "experimental.mcp.connect",
      summary: "Connect MCP server",
      description: "Connect an MCP server at runtime, overriding a disabled configuration until restart."
    })
  )
).add(
  post("mcp.disconnect", "/api/experimental/mcp/:server/disconnect", {
    params: { server: String },
    query: LocationQuery,
    success: NoContent,
    error: McpServerNotFoundError
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "experimental.mcp.disconnect",
      summary: "Disconnect MCP server",
      description: "Disconnect an MCP server at runtime, removing its tools until reconnected."
    })
  )
).add(
  get("mcp.resource.catalog", "/api/mcp/resource", {
    query: LocationQuery,
    success: response(ResourceCatalog)
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "mcp.resource.catalog",
      summary: "List MCP resources",
      description: "Retrieve resources and resource templates from connected MCP servers."
    })
  )
).add(
  post("mcp.clientToken", `${MCP_CLIENT_PATH}/token`, {
    query: McpClientQuery,
    headers: Struct({
      [PTY_CONNECT_TOKEN_HEADER]: optional(String).annotateKey({
        description: `Must be ${PTY_CONNECT_TOKEN_HEADER_VALUE}; requests without it are refused.`
      })
    }),
    success: response(ConnectToken),
    error: ForbiddenError
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "experimental.mcp.client.token",
      summary: "Create client MCP WebSocket token",
      description: "Create a short-lived single-use ticket for opening a client MCP WebSocket connection from a browser."
    })
  )
).middleware(locationMiddleware).add(
  get("mcp.client", MCP_CLIENT_PATH, {
    query: Struct({
      ...McpClientQuery.fields,
      [PTY_CONNECT_TICKET_QUERY]: optional(String).annotateKey({
        description: "Single-use ticket from experimental.mcp.client.token, which authorizes the connection without the usual credentials."
      })
    }),
    success: Boolean,
    error: [ForbiddenError, LocationNotFoundError]
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "experimental.mcp.client",
      summary: "Attach client MCP server",
      description: "Upgrade to a WebSocket over which the client hosts an MCP server named after `name`; its tools stay available while the socket is open. One JSON-RPC message per text frame. Experimental: may change without compatibility guarantees.",
      transform: (operation) => ({ ...operation, "x-websocket": true })
    })
  )
).annotateMerge(annotations({ title: "mcp", description: "MCP server and resource routes." }));

export { MCP_CLIENT_PATH, hasMcpClientTicketURL, makeMcpGroup };
