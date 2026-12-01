import { homedir } from 'node:os';
import { join } from 'node:path';
import { defaultEnsureTiming } from './service-timing.mjs';
import { matchesVersion } from './service-version.mjs';

function decide(service, options) {
  if (!matchesVersion(service.version, options))
    return { _tag: "replace", pty: service.state === "ready" ? "handoff" : "clear" };
  if (!service.compatible)
    return fail(
      "Background service uses an incompatible health protocol. Update this client or explicitly restart the service."
    );
  if (service.state === "ready") return { _tag: "reuse" };
  if (service.state === "failed") return fail("Background service failed to start");
  return { _tag: "wait" };
}
function fail(message) {
  return { _tag: "fail", error: new Error(message) };
}
function fallback() {
  return join(process.env["XDG_STATE_HOME"] || join(homedir(), ".local", "state"), "opencode", "service.json");
}
function same(left, right) {
  return left.id === right.id && left.version === right.version && left.url === right.url && left.pid === right.pid;
}
async function probeResult(info, timeout = defaultEnsureTiming.requestTimeout) {
  const endpoint = {
    url: info.url,
    auth: info.password === void 0 ? void 0 : { type: "basic", username: "opencode", password: info.password }
  };
  const signal = AbortSignal.timeout(timeout);
  const result = await fetch(new URL("/api/info", info.url), { headers: headers(endpoint), signal }).then(async (response2) => ({
    response: response2,
    body: response2.status === 404 ? void 0 : await response2.json()
  })).catch(() => void 0);
  if (result === void 0) return { service: void 0, timedOut: signal.aborted };
  const response = result.response;
  if (response.status === 404)
    return {
      service: {
        info,
        endpoint,
        version: info.version,
        state: "ready",
        compatible: false
      },
      timedOut: false
    };
  const serverInfo = decodeInfo(result.body);
  if (serverInfo === void 0) return { service: void 0, timedOut: false };
  if (serverInfo.pid !== info.pid) return { service: void 0, timedOut: false };
  if (info.version !== void 0 && serverInfo.version !== info.version) return { service: void 0, timedOut: false };
  return {
    service: {
      info,
      endpoint,
      version: serverInfo.version,
      state: response.ok ? "ready" : response.status === 500 ? "failed" : "waiting",
      compatible: true
    },
    timedOut: false
  };
}
function headers(endpoint) {
  if (endpoint.auth === void 0) return void 0;
  return {
    authorization: "Basic " + Buffer.from(endpoint.auth.username + ":" + endpoint.auth.password).toString("base64")
  };
}
function decodeInfo(input) {
  if (typeof input !== "object" || input === null) return;
  if (!("version" in input) || typeof input.version !== "string") return;
  if (!("pid" in input) || typeof input.pid !== "number" || !Number.isInteger(input.pid) || input.pid < 0) return;
  return { version: input.version, pid: input.pid };
}

export { decide, fallback, headers, probeResult, same };
