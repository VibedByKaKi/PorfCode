import * as ConfigProviderOptionsV1 from "./provider-options.mjs";
import { isRecord } from '../../../../util/src/record.mjs';

function provider(options) {
  const headers = options.headers;
  const body = options.body;
  const settings = Object.fromEntries(Object.entries(options).filter(([key]) => key !== "headers" && key !== "body"));
  const headerOverlay = isRecord(headers) ? Object.fromEntries(
    Object.entries(headers).filter((entry) => typeof entry[1] === "string")
  ) : void 0;
  const bodyOverlay = isRecord(body) ? { ...body } : void 0;
  return {
    settings,
    headers: headerOverlay,
    body: bodyOverlay
  };
}
function model(options) {
  return { ...options };
}
const COMPATIBLE_KEYS = /* @__PURE__ */ new Set([
  "apiKey",
  "baseURL",
  "headers",
  "body",
  "extraBody",
  "timeout",
  "chunkTimeout",
  "headerTimeout",
  "disabled",
  "reasoningEffort",
  "textVerbosity",
  "user",
  "strictJsonSchema"
]);
function compatibleModel(options) {
  const entries = Object.entries(options);
  const body = Object.fromEntries(entries.filter(([key]) => !COMPATIBLE_KEYS.has(key)));
  return {
    settings: Object.fromEntries(entries.filter(([key]) => COMPATIBLE_KEYS.has(key))),
    body: Object.keys(body).length ? body : void 0
  };
}

export { compatibleModel, model, provider };
