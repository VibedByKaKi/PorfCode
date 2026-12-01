import { authorized, sessionCookieName, verifySession, Config, required } from '../auth.mjs';
import { UnauthorizedError } from '../../../protocol/src/errors.mjs';
import { Authorization } from '../../../protocol/src/middleware/authorization.mjs';
import { PTY_CONNECT_PATH, PTY_CONNECT_TICKET_QUERY } from '../../../protocol/src/groups/pty.mjs';
import { PERSISTENT_PTY_CONNECT_PATH } from '../../../protocol/src/groups/persistent-pty.mjs';
import { MCP_CLIENT_PATH } from '../../../protocol/src/groups/mcp.mjs';
import { BROWSER_TUNNEL_PATH, hasBrowserTunnelUpgrade } from '../../../protocol/src/groups/experimental/browser-tunnel.mjs';
import { MACHINE_LINK_PATH, isWebSocketUpgrade } from '../../../protocol/src/groups/machine.mjs';
import { PAIRING_CONNECT_PATH } from '../../../protocol/src/groups/server.mjs';
import { map, succeed, gen, fromResult, match } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { jsonUnsafe, setHeader } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpServerResponse.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { HttpServerRequest } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpServerRequest.mjs';
import { RouteContext } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpRouter.mjs';
import { appendPreResponseHandler } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpEffect.mjs';
import { decodeString } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/encoding/Base64.mjs';
import { make } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Redacted.mjs';

const AUTH_TOKEN_QUERY = "auth_token";
const WWW_AUTHENTICATE = 'Basic realm="Secure Area"';
function emptyCredential() {
  return { username: "", password: make("") };
}
function decodeCredential(input) {
  return fromResult(decodeString(input)).pipe(
    match({
      onFailure: emptyCredential,
      onSuccess: (header) => {
        const separator = header.indexOf(":");
        if (separator === -1) return emptyCredential();
        return { username: header.slice(0, separator), password: make(header.slice(separator + 1)) };
      }
    })
  );
}
function credentialFromRequest(request) {
  const url = new URL(request.url, "http://localhost");
  const token = url.searchParams.get(AUTH_TOKEN_QUERY);
  if (token) return decodeCredential(token);
  const match = /^Basic\s+(.+)$/i.exec(request.headers.authorization ?? "");
  if (match) return decodeCredential(match[1]);
  return succeed(emptyCredential());
}
const UNAUTHORIZED_MESSAGE = "Authentication required";
function challengeRequest(request) {
  const mode = request.headers["sec-fetch-mode"];
  return mode === void 0 || mode === "navigate";
}
function unauthorizedResponse(request) {
  return jsonUnsafe(
    { _tag: "UnauthorizedError", message: UNAUTHORIZED_MESSAGE },
    { status: 401, headers: challengeRequest(request) ? { "www-authenticate": WWW_AUTHENTICATE } : void 0 }
  );
}
function authorizedRequest(request, config) {
  return credentialFromRequest(request).pipe(
    map((credential) => authorized(credential, config) || authorizedSessionCookie(request, config))
  );
}
function authorizedSessionCookie(request, config) {
  const token = request.cookies[sessionCookieName(request.headers.host)];
  if (!token) return false;
  const origin = request.headers.origin;
  if (origin !== void 0 && URL.parse(origin)?.host !== request.headers.host) return false;
  return verifySession(token, config);
}
const authorizationLayer = effect(
  Authorization,
  gen(function* () {
    const config = yield* Config;
    if (!required(config)) return Authorization.of((effect) => effect);
    return Authorization.of(
      (effect) => gen(function* () {
        const request = yield* HttpServerRequest;
        const route = yield* RouteContext;
        const url = new URL(request.url, "http://localhost");
        if ((route.route.path === PTY_CONNECT_PATH || route.route.path === PERSISTENT_PTY_CONNECT_PATH || route.route.path === MCP_CLIENT_PATH) && !!url.searchParams.get(PTY_CONNECT_TICKET_QUERY) || route.route.path === PAIRING_CONNECT_PATH)
          return yield* effect;
        if (route.route.path === MACHINE_LINK_PATH && isWebSocketUpgrade(request)) return yield* effect;
        if (route.route.path === BROWSER_TUNNEL_PATH && hasBrowserTunnelUpgrade(request)) return yield* effect;
        if (yield* authorizedRequest(request, config)) return yield* effect;
        if (challengeRequest(request))
          yield* appendPreResponseHandler(
            (_request, response) => succeed(setHeader(response, "www-authenticate", WWW_AUTHENTICATE))
          );
        return yield* new UnauthorizedError({ message: UNAUTHORIZED_MESSAGE });
      })
    );
  })
);

export { Authorization, authorizationLayer, authorizedRequest, unauthorizedResponse };
