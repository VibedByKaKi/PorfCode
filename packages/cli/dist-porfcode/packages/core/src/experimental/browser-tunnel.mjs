import * as BrowserTunnelGateway from "./browser-tunnel.mjs";
import { randomBytes } from 'node:crypto';
import { MAX_WS_FRAME_BYTES as MAX_WS_FRAME_BYTES$1 } from '../../../plugin-browser/src/stream-wire.mjs';
import { BROWSER_TUNNEL_PATH } from '../../../plugin-browser/src/tunnel-host.mjs';
import { makeGlobalNode } from '../../../util/src/effect/app-node.mjs';
import { Service as Service$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fn, fail, orDie, sync } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { toMillis, fromInputUnsafe, seconds } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';
import { currentTimeMillis } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';

const MAX_WS_FRAME_BYTES = MAX_WS_FRAME_BYTES$1;
const DEFAULT_TTL = seconds(30);
const MAX_PENDING_TICKETS = 2048;
class Service extends Service$1()("@opencode/BrowserTunnelGateway") {
}
function attachmentKey(sessionID, connectionID, generation) {
  return `${sessionID}\0${connectionID}\0${generation}`;
}
function sameLocation(a, b) {
  return a.directory === b.directory && a.workspaceID === b.workspaceID;
}
const make = (ttl = DEFAULT_TTL) => gen(function* () {
  const ttlMs = Math.max(1e3, toMillis(fromInputUnsafe(ttl)));
  const expiresIn = Math.max(1, Math.round(ttlMs / 1e3));
  const tickets = /* @__PURE__ */ new Map();
  const byAttachment = /* @__PURE__ */ new Map();
  const reservedPorts = /* @__PURE__ */ new Set();
  const removeTicket = (ticket) => {
    const entry = tickets.get(ticket);
    if (!entry) return void 0;
    tickets.delete(ticket);
    const set = byAttachment.get(entry.attachmentKey);
    if (set) {
      set.delete(ticket);
      if (set.size === 0) byAttachment.delete(entry.attachmentKey);
    }
    return entry;
  };
  const sweep = (now) => {
    for (const [ticket, entry] of tickets) {
      if (entry.expiresAt <= now) removeTicket(ticket);
    }
  };
  const issueTicket = fn("BrowserTunnelGateway.issueTicket")(function* (binding) {
    const now = yield* currentTimeMillis;
    sweep(now);
    if (tickets.size >= MAX_PENDING_TICKETS) {
      return yield* fail(new Error("Too many pending browser tunnel upgrade tickets."));
    }
    const ticket = randomBytes(32).toString("base64url");
    const key = attachmentKey(binding.sessionID, binding.connectionID, binding.generation);
    tickets.set(ticket, { binding, attachmentKey: key, expiresAt: now + ttlMs });
    const set = byAttachment.get(key) ?? /* @__PURE__ */ new Set();
    set.add(ticket);
    byAttachment.set(key, set);
    return {
      ticket,
      expiresIn,
      protocol: binding.protocol,
      path: BROWSER_TUNNEL_PATH
    };
  });
  const consumeTicket = fn("BrowserTunnelGateway.consumeTicket")(function* (input) {
    const now = yield* currentTimeMillis;
    const entry = tickets.get(input.ticket);
    if (!entry) return void 0;
    if (entry.expiresAt <= now) {
      removeTicket(input.ticket);
      return void 0;
    }
    const binding = entry.binding;
    if (binding.sessionID !== input.sessionID || binding.connectionID !== input.connectionID || binding.protocol !== input.protocol || !sameLocation(binding.location, input.location)) {
      return void 0;
    }
    removeTicket(input.ticket);
    return binding;
  });
  const revokeAttachment = fn("BrowserTunnelGateway.revokeAttachment")(function* (sessionID, connectionID, generation) {
    const key = attachmentKey(sessionID, connectionID, generation);
    const set = byAttachment.get(key);
    if (!set) return;
    for (const ticket of Array.from(set)) removeTicket(ticket);
  });
  const gateway = {
    issueTicket,
    consumeTicket,
    revokeAttachment,
    addReservedLocalPort: (port) => sync(() => {
      if (Number.isInteger(port) && port >= 1 && port <= 65535) reservedPorts.add(port);
    }),
    removeReservedLocalPort: (port) => sync(() => {
      reservedPorts.delete(port);
    }),
    reservedLocalPorts: () => reservedPorts,
    hostForLocation: (enabled) => ({
      enabled,
      reservedLocalPorts: () => reservedPorts,
      issueTicket: (binding) => issueTicket(binding).pipe(orDie),
      revokeAttachment
    })
  };
  return Service.of(gateway);
});
const layer = effect(Service, make());
const node = makeGlobalNode({ service: Service, layer, deps: [] });

export { MAX_WS_FRAME_BYTES, Service, make, node };
