import * as ServerInfo from "./server-info.mjs";
import { networkInterfaces } from 'node:os';
import { succeed } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { Service as Service$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';

class Service extends Service$1()("@opencode/server/ServerInfo") {
}
function layer(urls, tmp, app = {}) {
  return succeed(Service, Service.of({ urls, app, paths: { tmp } }));
}
function connectionURLs(value, requestedHostname) {
  const url = new URL(value);
  const hostname = requestedHostname ?? url.hostname;
  const family = hostname === "0.0.0.0" ? "IPv4" : hostname === "::" || hostname === "[::]" ? "IPv6" : void 0;
  if (family === void 0) return [value];
  const loopback = new URL(value);
  loopback.hostname = family === "IPv6" ? "[::1]" : "127.0.0.1";
  return [
    .../* @__PURE__ */ new Set([
      loopback.toString().replace(/\/$/, ""),
      ...Object.values(networkInterfaces()).flatMap((entries) => entries ?? []).filter((entry) => !entry.internal && entry.family === family).map((entry) => {
        const result = new URL(value);
        result.hostname = family === "IPv6" ? `[${entry.address}]` : entry.address;
        return result.toString().replace(/\/$/, "");
      })
    ])
  ];
}

export { Service, connectionURLs, layer };
