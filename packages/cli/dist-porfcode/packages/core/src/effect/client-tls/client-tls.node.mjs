import * as ClientTls from "./client-tls.node.mjs";
import { u as undiciExports } from '../../../../../_virtual/index78.mjs';

const agents = /* @__PURE__ */ new Map();
function sender(tls) {
  const id = JSON.stringify([tls.cert, tls.key, tls.passphrase]);
  const agent = agents.get(id) ?? new undiciExports.Agent({ connect: { cert: tls.cert, key: tls.key, passphrase: tls.passphrase } });
  agents.set(id, agent);
  return { fetch: undiciExports.fetch, init: { dispatcher: agent } };
}

export { sender };
