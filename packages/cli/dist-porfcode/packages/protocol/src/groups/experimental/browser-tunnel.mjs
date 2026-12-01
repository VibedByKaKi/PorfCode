import { ForbiddenError } from '../../errors.mjs';
import { isWebSocketUpgrade } from '../machine.mjs';
import { get } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiEndpoint.mjs';
import { Boolean } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { annotations } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/OpenApi.mjs';

const BROWSER_TUNNEL_PATH = "/api/experimental/browser/tunnel";
const BROWSER_TUNNEL_TICKET_HEADER = "x-opencode-browser-ticket";
const BROWSER_TUNNEL_SESSION_HEADER = "x-opencode-browser-session";
const BROWSER_TUNNEL_CONNECTION_HEADER = "x-opencode-browser-connection";
const BROWSER_TUNNEL_PROTOCOL_HEADER = "x-opencode-browser-protocol";
const BROWSER_TUNNEL_PROTOCOL_VERSION = 1;
function hasBrowserTunnelUpgrade(request) {
  return request.url.split("?", 1)[0] === BROWSER_TUNNEL_PATH && isWebSocketUpgrade(request) && !!request.headers[BROWSER_TUNNEL_TICKET_HEADER]?.trim();
}
const BrowserTunnelEndpoint = get("browser.tunnel", BROWSER_TUNNEL_PATH, {
  success: Boolean,
  error: [ForbiddenError]
}).annotateMerge(
  annotations({
    identifier: "experimental.browser.tunnel",
    summary: "Open a browser attachment binary stream tunnel",
    description: "Upgrade to a binary WebSocket carrying multiplexed TCP streams for one live desktop browser attachment. Requires a short-lived, single-use attachment-bound ticket in the x-opencode-browser-ticket header minted through authenticated browser RPC. Never accepts a session ID or browser cookie alone. Experimental: may change without compatibility guarantees.",
    transform: (operation) => ({ ...operation, "x-websocket": true, tags: ["experimental"] })
  })
);

export { BROWSER_TUNNEL_CONNECTION_HEADER, BROWSER_TUNNEL_PATH, BROWSER_TUNNEL_PROTOCOL_HEADER, BROWSER_TUNNEL_PROTOCOL_VERSION, BROWSER_TUNNEL_SESSION_HEADER, BROWSER_TUNNEL_TICKET_HEADER, BrowserTunnelEndpoint, hasBrowserTunnelUpgrade };
