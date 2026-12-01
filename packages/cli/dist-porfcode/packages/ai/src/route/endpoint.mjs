import * as Endpoint from "./endpoint.mjs";
const path = (value, options = {}) => ({
  ...options,
  path: value
});
const merge = (base, patch) => ({
  ...base,
  ...patch,
  baseURL: patch.baseURL ?? base.baseURL,
  path: patch.path ?? base.path,
  query: patch.query === void 0 ? base.query : { ...base.query, ...patch.query }
});
const trimBaseUrl = (value) => value.replace(/\/+$/, "");
const renderPart = (part, input) => typeof part === "function" ? part(input) : part;
const render = (endpoint, input) => {
  const url = new URL(`${trimBaseUrl(endpoint.baseURL ?? "")}${renderPart(endpoint.path, input)}`);
  for (const [key, value] of Object.entries(endpoint.query ?? {})) url.searchParams.set(key, value);
  return url;
};

export { merge, path, render, trimBaseUrl };
