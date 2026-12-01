import { ReadResult, ReadLines, Info, CreateInput, Handoff, UpdateInput, Snapshot } from '../../../schema/src/persistent-pty.mjs';
import { ID as ID$1 } from '../../../schema/src/pty.mjs';
import { ConnectToken } from '../../../schema/src/pty-ticket.mjs';
import { ID } from '../../../schema/src/session.mjs';
import { ServiceUnavailableError, InvalidRequestError, PtyNotFoundError, PtyFeatureUnsupportedError, ForbiddenError } from '../errors.mjs';
import { PTY_CONNECT_TICKET_QUERY, PTY_CONNECT_TOKEN_HEADER, PTY_CONNECT_TOKEN_HEADER_VALUE } from './pty.mjs';
import { make } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiGroup.mjs';
import { get, post, put, delete as del } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiEndpoint.mjs';
import { Struct, NullOr, NumberFromString, decodeTo, optional, Array as ArraySchema, String, Boolean } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { annotations } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/OpenApi.mjs';
import { NoContent } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiSchema.mjs';

const PERSISTENT_PTY_CONNECT_PATH = "/api/experimental/persistent-pty/:ptyID/connect";
const PERSISTENT_PTY_CONNECT_URL = /^\/api\/experimental\/persistent-pty\/[^/]+\/connect$/;
function hasPersistentPtyConnectTicketURL(url) {
  return PERSISTENT_PTY_CONNECT_URL.test(url.pathname) && !!url.searchParams.get(PTY_CONNECT_TICKET_QUERY);
}
const errors = [InvalidRequestError, ServiceUnavailableError];
const terminalErrors = [PtyNotFoundError, ServiceUnavailableError];
const PersistentPtyGroup = make("server.experimental").add(
  get("persistentPty.read", "/api/experimental/session/:sessionID/terminal/read", {
    params: { sessionID: ID },
    query: {
      lines: NumberFromString.pipe(decodeTo(ReadLines), optional).annotateKey({
        description: "Number of trailing rows to read, up to 65535. Defaults to the live terminal height; larger counts include retained history."
      })
    },
    success: Struct({ data: NullOr(ReadResult) }),
    error: [ServiceUnavailableError]
  }).annotateMerge(
    annotations({
      identifier: "experimental.persistentPty.read",
      summary: "Read the session's most recently controlled terminal",
      description: "Read the last physical rows without changing selection or taking control. Omitted lines uses the live terminal height; larger counts include retained history. Blank rows are preserved. Screen dimensions and cursor remain relative to the live screen. Returns null when no current terminal exists. Selection is server-local and resets on restart. Experimental: may change without compatibility guarantees."
    })
  )
).add(
  get("persistentPty.list", "/api/experimental/session/:sessionID/terminal", {
    params: { sessionID: ID },
    success: Struct({ data: ArraySchema(Info) }),
    error: errors
  }).annotateMerge(annotations({ identifier: "experimental.persistentPty.list" }))
).add(
  post("persistentPty.create", "/api/experimental/session/:sessionID/terminal", {
    params: { sessionID: ID },
    payload: CreateInput,
    success: Struct({ data: Info }),
    error: errors
  }).annotateMerge(annotations({ identifier: "experimental.persistentPty.create" }))
).add(
  post("persistentPty.shutdown", "/api/experimental/persistent-pty/shutdown", {
    success: NoContent,
    error: [ServiceUnavailableError]
  }).annotateMerge(annotations({ identifier: "experimental.persistentPty.shutdown" }))
).add(
  post("persistentPty.handoff", "/api/experimental/persistent-pty/handoff", {
    success: Struct({ handoff: NullOr(Handoff) }),
    error: [ServiceUnavailableError]
  }).annotateMerge(annotations({ identifier: "experimental.persistentPty.handoff" }))
).add(
  get("persistentPty.get", "/api/experimental/persistent-pty/:ptyID", {
    params: { ptyID: ID$1 },
    success: Struct({ data: Info }),
    error: terminalErrors
  }).annotateMerge(annotations({ identifier: "experimental.persistentPty.get" }))
).add(
  put("persistentPty.update", "/api/experimental/persistent-pty/:ptyID", {
    params: { ptyID: ID$1 },
    payload: UpdateInput,
    success: Struct({ data: Info }),
    error: [...terminalErrors, PtyFeatureUnsupportedError]
  }).annotateMerge(
    annotations({
      identifier: "experimental.persistentPty.update",
      description: "Resize when size is present and rename when title is present; a null title clears the user title so the shell's title shows again. Renaming fails with 501 while the terminal service predates renaming."
    })
  )
).add(
  get("persistentPty.snapshot", "/api/experimental/persistent-pty/:ptyID/snapshot", {
    params: { ptyID: ID$1 },
    success: Struct({ data: Snapshot }),
    error: terminalErrors
  }).annotateMerge(annotations({ identifier: "experimental.persistentPty.snapshot" }))
).add(
  del("persistentPty.remove", "/api/experimental/persistent-pty/:ptyID", {
    params: { ptyID: ID$1 },
    success: NoContent,
    error: terminalErrors
  }).annotateMerge(annotations({ identifier: "experimental.persistentPty.remove" }))
).add(
  post("persistentPty.connectToken", "/api/experimental/persistent-pty/:ptyID/connect-token", {
    params: { ptyID: ID$1 },
    headers: Struct({
      [PTY_CONNECT_TOKEN_HEADER]: optional(String).annotateKey({
        description: `Must be ${PTY_CONNECT_TOKEN_HEADER_VALUE}; requests without it are refused.`
      })
    }),
    success: Struct({ data: ConnectToken }),
    error: [ForbiddenError, PtyNotFoundError, ServiceUnavailableError]
  }).annotateMerge(annotations({ identifier: "experimental.persistentPty.connectToken" }))
).add(
  get("persistentPty.connect", PERSISTENT_PTY_CONNECT_PATH, {
    params: { ptyID: ID$1 },
    success: Boolean,
    error: [ForbiddenError, PtyNotFoundError, ServiceUnavailableError]
  }).annotateMerge(
    annotations({
      identifier: "experimental.persistentPty.connect",
      summary: "Connect to a persistent PTY",
      description: "Stream persistent PTY output through the OpenCode server.",
      transform: (operation) => ({
        ...operation,
        "x-websocket": true,
        parameters: [
          ...operation.parameters ?? [],
          { in: "query", name: "attachment_id", schema: { type: "string" } },
          ...Object.entries({
            cursor: "Output offset to replay from. Defaults to 0.",
            role: "Attach as controller (the default) or observer.",
            takeover: "Set to true to take over control of the terminal.",
            input_protocol: "Set to 1 to send framed input messages instead of raw terminal input.",
            [PTY_CONNECT_TICKET_QUERY]: "Single-use ticket from experimental.persistentPty.connectToken, which authorizes the connection without the usual credentials."
          }).map(([name, description]) => ({ in: "query", name, description, schema: { type: "string" } }))
        ]
      })
    })
  )
).annotateMerge(annotations({ title: "persistentPty", description: "Prototype persistent PTY routes." }));

export { PERSISTENT_PTY_CONNECT_PATH, PTY_CONNECT_TICKET_QUERY, PTY_CONNECT_TOKEN_HEADER, PTY_CONNECT_TOKEN_HEADER_VALUE, PersistentPtyGroup, hasPersistentPtyConnectTicketURL };
