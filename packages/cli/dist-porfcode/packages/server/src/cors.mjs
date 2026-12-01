import { Reference } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';

const opencodeOrigin = /^https:\/\/([a-z0-9-]+\.)*opencode\.ai$/;
const CorsConfig = Reference("@opencode/ServerCorsConfig", {
  defaultValue: () => void 0
});
function isAllowedCorsOrigin(input, opts) {
  if (!input) return true;
  if (input.startsWith("http://localhost:")) return true;
  if (input.startsWith("http://127.0.0.1:")) return true;
  if (input.startsWith("oc://renderer")) return true;
  if (input === "tauri://localhost" || input === "http://tauri.localhost" || input === "https://tauri.localhost")
    return true;
  if (opencodeOrigin.test(input)) return true;
  return opts?.cors?.includes(input) ?? false;
}
function isAllowedRequestOrigin(input, host, opts) {
  if (!input) return true;
  if (host && sameHost(input, host)) return true;
  return isAllowedCorsOrigin(input, opts);
}
function sameHost(origin, host) {
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export { CorsConfig, isAllowedCorsOrigin, isAllowedRequestOrigin };
