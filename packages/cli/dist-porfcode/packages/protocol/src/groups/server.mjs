import { UnauthorizedError } from '../errors.mjs';
import { make } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiGroup.mjs';
import { get, post } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiEndpoint.mjs';
import { annotations } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/OpenApi.mjs';
import { String, Struct, optional, Boolean, Array as ArraySchema, Int, isGreaterThanOrEqualTo } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const ServerInfo = Struct({
  version: String,
  // 0 means the runtime has no OS process identity (e.g. workerd).
  pid: Int.check(isGreaterThanOrEqualTo(0)),
  // The machine's name, absent where the runtime has none (e.g. workerd).
  hostname: optional(String),
  urls: ArraySchema(String),
  paths: Struct({
    tmp: String
  }),
  // Optional at every level so clients still decode servers that predate a capability.
  capabilities: optional(
    Struct({
      persistentPty: optional(Boolean)
    })
  )
}).annotate({ identifier: "ServerInfo" });
const PairingCode = Struct({
  code: String,
  expires_in: Int
}).annotate({ identifier: "PairingCode" });
const PairingSession = Struct({
  token: String
}).annotate({ identifier: "PairingSession" });
const PAIRING_CONNECT_PATH = "/auth/connect/:code";
const PAIRING_CONNECT_URL = /^\/auth\/connect\/[^/]+$/;
function isPairingConnectURL(url) {
  return PAIRING_CONNECT_URL.test(url.pathname);
}
const ServerGroup = make("server.server").add(
  get("server.info", "/api/info", {
    success: ServerInfo
  }).annotateMerge(
    annotations({
      identifier: "server.info",
      summary: "Get server info",
      description: "Return the server identity, connection URLs, paths, and readiness status."
    })
  )
).add(
  post("server.pair", "/api/pair", {
    success: PairingCode
  }).annotateMerge(
    annotations({
      identifier: "server.pair",
      summary: "Create pairing code",
      description: "Create a short-lived, single-use code for a /auth/connect/:code pairing link."
    })
  )
).add(
  get("server.connect", PAIRING_CONNECT_PATH, {
    params: { code: String },
    success: PairingSession,
    error: UnauthorizedError
  }).annotateMerge(
    annotations({
      identifier: "server.connect",
      summary: "Redeem pairing code",
      description: "Redeem a pairing code. Browsers receive a session cookie and a redirect to the web app; requests that accept JSON receive a session token to use as the password."
    })
  )
).annotateMerge(annotations({ title: "server" }));

export { PAIRING_CONNECT_PATH, PairingCode, PairingSession, ServerGroup, ServerInfo, isPairingConnectURL };
