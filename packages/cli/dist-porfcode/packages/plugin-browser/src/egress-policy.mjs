import * as EgressPolicy from "./egress-policy.mjs";
import { isIP } from 'node:net';

class EgressDeniedError extends Error {
  code = "POLICY_DENIED";
  constructor(message) {
    super(message);
    this.name = "EgressDeniedError";
  }
}
const BLOCKED_MANAGEMENT_PORTS = /* @__PURE__ */ new Set([
  22,
  23,
  25,
  111,
  135,
  137,
  138,
  139,
  445,
  2375,
  2376,
  6443,
  10250
]);
const METADATA_HOSTS = /* @__PURE__ */ new Set([
  "metadata",
  "metadata.google.internal",
  "metadata.goog",
  "instance-data",
  "instance-data.ec2.internal",
  "metadata.azure.internal",
  "metadata.packet.net",
  "metadata.platformequinix.com"
]);
function readAllowPrivateLanEnv(env = process.env) {
  const value = env.OPENCODE_BROWSER_ALLOW_PRIVATE_LAN?.trim().toLowerCase();
  return value === "1" || value === "true" || value === "yes";
}
function makePolicy(options = {}) {
  const granted = /* @__PURE__ */ new Map();
  const allowPrivateLan = options.allowPrivateLan ?? readAllowPrivateLanEnv();
  const reservedLocalPorts = options.reservedLocalPorts ?? (() => /* @__PURE__ */ new Set());
  const isReservedPort = (port) => BLOCKED_MANAGEMENT_PORTS.has(port) || reservedLocalPorts().has(port);
  const isGranted = (host, port) => granted.get(normalizeHost(host))?.has(port) ?? false;
  return {
    /**
     * Grants one attachment access to an explicit private preview host/port (and optional HMR ports).
     * Refuses reserved metadata hostnames/IPs and management or server-owned ports.
     */
    grant(host, port, extraPorts = []) {
      const normalized = normalizeHost(host);
      if (!normalized || isMetadataHost(normalized)) {
        throw new EgressDeniedError(`Cannot grant reserved metadata host: ${host}`);
      }
      const literal = parseIpLiteral(normalized);
      if (literal) {
        const cls = classifyIp(literal.address);
        if (cls === "metadata" || cls === "reserved") {
          throw new EgressDeniedError(`Cannot grant reserved address: ${host}`);
        }
      }
      const ports = [port, ...extraPorts];
      for (const candidate of ports) {
        if (!Number.isInteger(candidate) || candidate < 1 || candidate > 65535) {
          throw new EgressDeniedError(`Invalid port in grant: ${candidate}`);
        }
        if (isReservedPort(candidate)) {
          throw new EgressDeniedError(`Cannot grant protected management port ${candidate}.`);
        }
      }
      const existing = granted.get(normalized) ?? /* @__PURE__ */ new Set();
      ports.forEach((candidate) => existing.add(candidate));
      granted.set(normalized, existing);
    },
    evaluateAddress(host, port, address) {
      const normalized = normalizeHost(host);
      if (!normalized || isMetadataHost(normalized)) {
        return { allowed: false, addressClass: "metadata", reason: "Access to cloud metadata endpoints is blocked." };
      }
      const cls = classifyIp(address);
      if (cls === "metadata" || cls === "reserved") {
        return {
          allowed: false,
          addressClass: cls,
          reason: `Access to ${cls} address ${address} is blocked by egress policy.`
        };
      }
      if (cls === "loopback") {
        if (isReservedPort(port)) {
          return {
            allowed: false,
            addressClass: cls,
            reason: `Access to protected local management port ${port} is blocked by egress policy.`
          };
        }
        if (isLoopbackHostName(normalized) || isGranted(normalized, port)) {
          return { allowed: true, addressClass: cls };
        }
        return {
          allowed: false,
          addressClass: cls,
          reason: `Blocked DNS rebinding: non-loopback host "${normalized}" resolved to loopback address ${address}.`
        };
      }
      if (cls === "private") {
        if (isReservedPort(port)) {
          return {
            allowed: false,
            addressClass: cls,
            reason: `Access to protected private management port ${port} is blocked by egress policy.`
          };
        }
        if (allowPrivateLan || isGranted(normalized, port)) {
          return { allowed: true, addressClass: cls };
        }
        return {
          allowed: false,
          addressClass: cls,
          reason: `Access to private network target ${normalized}:${port} (${address}) is blocked by egress policy.`
        };
      }
      return { allowed: true, addressClass: "public" };
    },
    /**
     * Resolves `target.host` once on the server, validates EVERY resolved address against policy,
     * and returns the complete verified list so the socket can try another address without resolving again.
     */
    async resolveTarget(target) {
      const normalized = normalizeHost(target.host);
      if (!normalized) throw new EgressDeniedError("Target host is empty.");
      if (isMetadataHost(normalized)) {
        throw new EgressDeniedError(`Access to metadata host "${normalized}" is blocked by egress policy.`);
      }
      const literal = parseIpLiteral(normalized);
      const resolved = literal ? [literal] : await (options.resolve ?? defaultResolve)(normalized);
      if (resolved.length === 0) {
        throw new Error(`Could not resolve target host: ${normalized}`);
      }
      for (const candidate of resolved) {
        const decision = this.evaluateAddress(normalized, target.port, candidate.address);
        if (!decision.allowed) throw new EgressDeniedError(decision.reason);
      }
      return resolved;
    }
  };
}
async function resolveAndConnect(target, policy, options = {}) {
  if (options.signal?.aborted) throw new Error("Browser tunnel connection was cancelled.");
  const verified = await policy.resolveTarget(target);
  if (options.signal?.aborted) throw new Error("Browser tunnel connection was cancelled.");
  const { createConnection } = await import('node:net');
  const socket = createConnection({
    host: verified.length === 1 ? verified[0].address : target.host,
    autoSelectFamily: true,
    lookup: (_host, options2, callback) => {
      if (options2.all) return callback(null, [...verified]);
      callback(null, verified[0].address, verified[0].family);
    },
    port: target.port,
    allowHalfOpen: true
  });
  const timeoutMs = options.timeoutMs ?? 1e4;
  return await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      socket.destroy();
      reject(new Error("Browser tunnel target connection timed out."));
    }, timeoutMs);
    const onAbort = () => {
      cleanup();
      socket.destroy();
      reject(new Error("Browser tunnel connection was cancelled."));
    };
    const onConnect = () => {
      cleanup();
      socket.setNoDelay(true);
      resolve(socket);
    };
    const onError = (error) => {
      cleanup();
      socket.destroy();
      reject(error);
    };
    const onClose = () => {
      cleanup();
      reject(new Error("Browser tunnel closed while connecting."));
    };
    const cleanup = () => {
      clearTimeout(timer);
      options.signal?.removeEventListener("abort", onAbort);
      socket.off("connect", onConnect);
      socket.off("error", onError);
      socket.off("close", onClose);
    };
    options.signal?.addEventListener("abort", onAbort, { once: true });
    socket.once("connect", onConnect);
    socket.once("error", onError);
    socket.once("close", onClose);
    if (options.signal?.aborted) onAbort();
  });
}
async function defaultResolve(host) {
  const { lookup } = await import('node:dns/promises');
  const results = await lookup(host, { all: true, verbatim: true });
  return results.filter((entry) => entry.family === 4 || entry.family === 6).map((entry) => ({ address: entry.address, family: entry.family }));
}
function normalizeHost(host) {
  return host.trim().replace(/^\[|\]$/g, "").replace(/\.+$/, "").toLowerCase();
}
function isMetadataHost(host) {
  const normalized = normalizeHost(host);
  return METADATA_HOSTS.has(normalized) || normalized.endsWith(".metadata.google.internal");
}
function isLoopbackHostName(host) {
  const normalized = normalizeHost(host);
  if (normalized === "localhost" || normalized.endsWith(".localhost")) return true;
  const literal = parseIpLiteral(normalized);
  return literal !== void 0 && classifyIp(literal.address) === "loopback";
}
function parseIpLiteral(host) {
  const normalized = normalizeHost(host);
  if (!normalized) return void 0;
  const zoneIndex = normalized.indexOf("%");
  const bare = zoneIndex >= 0 ? normalized.slice(0, zoneIndex) : normalized;
  const kind = isIP(bare);
  if (kind === 4) return { address: bare, family: 4 };
  if (kind === 6) return { address: bare, family: 6 };
  if (!bare.includes(":") && /^[0-9a-fx.]+$/i.test(bare)) {
    const parsed = URL.parse(`http://${bare}/`);
    if (parsed && isIP(parsed.hostname) === 4) return { address: parsed.hostname, family: 4 };
  }
  return void 0;
}
function classifyIp(input) {
  const zoneIndex = input.indexOf("%");
  const address = (zoneIndex >= 0 ? input.slice(0, zoneIndex) : input).trim().toLowerCase();
  const kind = isIP(address);
  if (kind === 4) return classifyIpv4(parseIpv4(address));
  if (kind === 6) return classifyIpv6(parseIpv6(address));
  return "reserved";
}
function parseIpv4(address) {
  const parts = address.split(".");
  return (Number(parts[0]) << 24 >>> 0 | Number(parts[1]) << 16 >>> 0 | Number(parts[2]) << 8 >>> 0 | Number(parts[3]) >>> 0) >>> 0;
}
function classifyIpv4(ip) {
  const a = ip >>> 24 & 255;
  const b = ip >>> 16 & 255;
  const c = ip >>> 8 & 255;
  const d = ip & 255;
  if (a === 169 && b === 254) return "metadata";
  if (a === 100 && b === 100 && c === 100 && d === 200) return "metadata";
  if (a === 0 || a >= 224) return "reserved";
  if (a === 127) return "loopback";
  if (a === 10) return "private";
  if (a === 172 && b >= 16 && b <= 31) return "private";
  if (a === 192 && b === 168) return "private";
  if (a === 100 && b >= 64 && b <= 127) return "private";
  return "public";
}
function parseIpv6(address) {
  const bytes = new Uint8Array(16);
  let working = address;
  const lastColon = working.lastIndexOf(":");
  const tail = lastColon >= 0 ? working.slice(lastColon + 1) : "";
  if (tail.includes(".")) {
    const v4 = parseIpv4(tail);
    const hi = (v4 >>> 16 & 65535).toString(16);
    const lo = (v4 & 65535).toString(16);
    working = `${working.slice(0, lastColon)}:${hi}:${lo}`;
  }
  const halves = working.split("::");
  const left = halves[0] ? halves[0].split(":").filter(Boolean) : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(":").filter(Boolean) : [];
  const groups = new Uint16Array(8);
  left.forEach((part, index) => {
    groups[index] = parseInt(part, 16);
  });
  const rightStart = 8 - right.length;
  right.forEach((part, index) => {
    groups[rightStart + index] = parseInt(part, 16);
  });
  for (let i = 0; i < 8; i++) {
    bytes[i * 2] = groups[i] >>> 8 & 255;
    bytes[i * 2 + 1] = groups[i] & 255;
  }
  return bytes;
}
function classifyIpv6(bytes) {
  const allZero = bytes.every((value) => value === 0);
  if (allZero) return "reserved";
  let isLoopback = bytes[15] === 1;
  for (let i = 0; i < 15 && isLoopback; i++) {
    if (bytes[i] !== 0) isLoopback = false;
  }
  if (isLoopback) return "loopback";
  const isV4Mapped = bytes[0] === 0 && bytes[1] === 0 && bytes[2] === 0 && bytes[3] === 0 && bytes[4] === 0 && bytes[5] === 0 && bytes[6] === 0 && bytes[7] === 0 && bytes[8] === 0 && bytes[9] === 0 && bytes[10] === 255 && bytes[11] === 255;
  if (isV4Mapped) return classifyIpv4(readUint32(bytes, 12));
  const isV4Translated = bytes[0] === 0 && bytes[1] === 0 && bytes[2] === 0 && bytes[3] === 0 && bytes[4] === 0 && bytes[5] === 0 && bytes[6] === 0 && bytes[7] === 0 && bytes[8] === 255 && bytes[9] === 255 && bytes[10] === 0 && bytes[11] === 0;
  if (isV4Translated) return classifyIpv4(readUint32(bytes, 12));
  const isNat64WellKnown = bytes[0] === 0 && bytes[1] === 100 && bytes[2] === 255 && bytes[3] === 155 && bytes[4] === 0 && bytes[5] === 0 && bytes[6] === 0 && bytes[7] === 0 && bytes[8] === 0 && bytes[9] === 0 && bytes[10] === 0 && bytes[11] === 0;
  if (isNat64WellKnown) return classifyIpv4(readUint32(bytes, 12));
  if (bytes[0] === 0 && bytes[1] === 100 && bytes[2] === 255 && bytes[3] === 155 && bytes[4] === 0 && bytes[5] === 1) {
    return classifyIpv4(readUint32(bytes, 12));
  }
  if (bytes[0] === 32 && bytes[1] === 2) return classifyIpv4(readUint32(bytes, 2));
  if (bytes[0] === 254 && (bytes[1] & 192) === 128) return "metadata";
  const isAwsV6Imds = bytes[0] === 253 && bytes[1] === 0 && bytes[2] === 14 && bytes[3] === 194 && bytes[4] === 0 && bytes[5] === 0 && bytes[6] === 0 && bytes[7] === 0 && bytes[8] === 0 && bytes[9] === 0 && bytes[10] === 0 && bytes[11] === 0 && bytes[12] === 0 && bytes[13] === 0 && bytes[14] === 2 && bytes[15] === 84;
  if (isAwsV6Imds) return "metadata";
  if (bytes[0] === 255) return "reserved";
  if (bytes[0] === 1 && bytes[1] === 0 && bytes[2] === 0 && bytes[3] === 0 && bytes[4] === 0 && bytes[5] === 0 && bytes[6] === 0 && bytes[7] === 0) {
    return "reserved";
  }
  if ((bytes[0] & 254) === 252) return "private";
  return "public";
}
function readUint32(bytes, offset) {
  return (bytes[offset] << 24 >>> 0 | bytes[offset + 1] << 16 >>> 0 | bytes[offset + 2] << 8 >>> 0 | bytes[offset + 3] >>> 0) >>> 0;
}

export { BLOCKED_MANAGEMENT_PORTS, EgressDeniedError, classifyIp, isLoopbackHostName, isMetadataHost, makePolicy, normalizeHost, parseIpLiteral, readAllowPrivateLanEnv, resolveAndConnect };
