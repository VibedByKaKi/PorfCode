import { Info, CreateInput, ID, UpdateInput } from '../../../schema/src/pty.mjs';
import { ConnectToken } from '../../../schema/src/pty-ticket.mjs';
import { response } from '../../../schema/src/location.mjs';
import { ServiceUnavailableError, PtyNotFoundError, ForbiddenError, LocationNotFoundError } from '../errors.mjs';
import { LocationQuery, locationQueryOpenApi } from './location.mjs';
import { make } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiGroup.mjs';
import { get, post, put, delete as del } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiEndpoint.mjs';
import { Array as ArraySchema, Struct, optional, String, Boolean } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { annotations } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/OpenApi.mjs';
import { NoContent } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiSchema.mjs';

const PTY_CONNECT_TICKET_QUERY = "ticket";
const PTY_CONNECT_TOKEN_HEADER = "x-opencode-ticket";
const PTY_CONNECT_TOKEN_HEADER_VALUE = "1";
const PTY_CONNECT_PATH = "/api/pty/:ptyID/connect";
const PTY_CONNECT_URL = /^\/api\/pty\/[^/]+\/connect$/;
function hasPtyConnectTicketURL(url) {
  return PTY_CONNECT_URL.test(url.pathname) && !!url.searchParams.get(PTY_CONNECT_TICKET_QUERY);
}
const makePtyGroup = (locationMiddleware) => make("server.pty").add(
  get("pty.list", "/api/pty", {
    query: LocationQuery,
    success: response(ArraySchema(Info))
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "pty.list",
      summary: "List PTY sessions",
      description: "List PTY sessions for a location, including exited sessions retained until removal."
    })
  )
).add(
  post("pty.create", "/api/pty", {
    query: LocationQuery,
    payload: CreateInput,
    success: response(Info),
    error: ServiceUnavailableError
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "pty.create",
      summary: "Create PTY session",
      description: "Create a pseudo-terminal session for a location."
    })
  )
).add(
  get("pty.get", "/api/pty/:ptyID", {
    params: { ptyID: ID },
    query: LocationQuery,
    success: response(Info),
    error: PtyNotFoundError
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "pty.get",
      summary: "Get PTY session",
      description: "Get one PTY session, including its exit code once exited."
    })
  )
).add(
  put("pty.update", "/api/pty/:ptyID", {
    params: { ptyID: ID },
    query: LocationQuery,
    payload: UpdateInput,
    success: response(Info),
    error: PtyNotFoundError
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "pty.update",
      summary: "Update PTY session",
      description: "Update the title or viewport size of one PTY session."
    })
  )
).add(
  del("pty.remove", "/api/pty/:ptyID", {
    params: { ptyID: ID },
    query: LocationQuery,
    success: NoContent,
    error: PtyNotFoundError
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "pty.remove",
      summary: "Remove PTY session",
      description: "Terminate and remove one PTY session."
    })
  )
).add(
  post("pty.connectToken", "/api/pty/:ptyID/connect-token", {
    params: { ptyID: ID },
    query: LocationQuery,
    headers: Struct({
      [PTY_CONNECT_TOKEN_HEADER]: optional(String).annotateKey({
        description: `Must be ${PTY_CONNECT_TOKEN_HEADER_VALUE}; requests without it are refused.`
      })
    }),
    success: response(ConnectToken),
    error: [ForbiddenError, PtyNotFoundError]
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "pty.connect.token",
      summary: "Create PTY WebSocket token",
      description: "Create a short-lived single-use ticket for opening a PTY WebSocket connection."
    })
  )
).middleware(locationMiddleware).add(
  // Query fields are decoded in the raw handler before upgrade work.
  get("pty.connect", PTY_CONNECT_PATH, {
    params: { ptyID: ID },
    success: Boolean,
    error: [ForbiddenError, PtyNotFoundError, LocationNotFoundError]
  }).annotateMerge(
    annotations({
      identifier: "pty.connect",
      summary: "Connect to PTY session",
      description: "Establish a WebSocket connection streaming PTY output and accepting terminal input.",
      transform: (operation) => ({
        ...operation,
        "x-websocket": true,
        parameters: [
          ...operation.parameters ?? [],
          ...Object.entries({
            "location[directory]": "Absolute path of the location directory. Omit to use the server's default location.",
            cursor: "Output offset to replay from. Use -1 to start at the current end; omit to replay all retained output.",
            [PTY_CONNECT_TICKET_QUERY]: "Single-use ticket from pty.connect.token, which authorizes the connection without the usual credentials."
          }).map(([name, description]) => ({ in: "query", name, description, schema: { type: "string" } }))
        ]
      })
    })
  )
).annotateMerge(annotations({ title: "pty", description: "Experimental location-scoped PTY routes." }));

export { PTY_CONNECT_PATH, PTY_CONNECT_TICKET_QUERY, PTY_CONNECT_TOKEN_HEADER, PTY_CONNECT_TOKEN_HEADER_VALUE, hasPtyConnectTicketURL, makePtyGroup };
