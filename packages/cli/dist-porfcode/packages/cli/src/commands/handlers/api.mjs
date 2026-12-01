import { EOL } from 'node:os';
import { Commands } from '../commands.mjs';
import { handler } from '../../framework/runtime.mjs';
import { Service } from '../../../../client/src/effect/service.mjs';
import { resolve } from '../../services/server-connection.mjs';
import { fn, fail, tryPromise, promise, succeed } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { getOrElse, getOrUndefined } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const methods = /* @__PURE__ */ new Set(["delete", "get", "head", "options", "patch", "post", "put"]);
const api = handler(
  Commands.commands.api,
  fn("cli.api")(function* (input) {
    const server = yield* resolve({
      mismatch: "ignore"
    });
    const endpoint = server.endpoint;
    const params = getOrElse(input.param, () => ({}));
    const request = yield* resolveRequest(endpoint, input.request, params);
    const headers = new Headers(Service.headers(endpoint));
    for (const header of input.header) {
      const index = header.indexOf(":");
      if (index < 1) return yield* fail(new Error(`Invalid header, expected name:value: ${header}`));
      headers.set(header.slice(0, index).trim(), header.slice(index + 1).trim());
    }
    const body = getOrUndefined(input.data);
    if (body !== void 0 && !headers.has("content-type")) headers.set("content-type", "application/json");
    const response = yield* tryPromise(
      () => fetch(new URL(request.path, endpoint.url), {
        method: request.method,
        headers,
        body
      })
    );
    const output = yield* promise(() => response.text());
    if (output) process.stdout.write(output + (output.endsWith(EOL) ? "" : EOL));
    if (!response.ok) {
      process.stderr.write(`HTTP ${response.status} ${response.statusText}${EOL}`);
      process.exitCode = 1;
    }
  })
);
function resolveOperation(spec, operationID, params) {
  for (const [path, operations] of Object.entries(spec.paths ?? {})) {
    for (const [method, operation] of Object.entries(operations)) {
      if (!methods.has(method) || operation.operationId !== operationID) continue;
      return { method: method.toUpperCase(), path: interpolate(path, params) };
    }
  }
  throw new Error(`Operation not found: ${operationID}`);
}
function rawRequest(input) {
  if (input.length !== 2 || !methods.has(input[0].toLowerCase()) || !input[1].startsWith("/")) return;
  return { method: input[0].toUpperCase(), path: input[1] };
}
function resolveRequest(endpoint, input, params) {
  const raw = rawRequest(input);
  if (raw) return succeed(raw);
  if (input.length !== 1) return fail(new Error("Expected an operation name or an HTTP method and path"));
  return tryPromise(async () => {
    const response = await fetch(new URL("/openapi.json", endpoint.url), { headers: Service.headers(endpoint) });
    if (!response.ok) throw new Error(`Failed to load OpenAPI document: HTTP ${response.status}`);
    return resolveOperation(await response.json(), input[0], params);
  });
}
function interpolate(path, params) {
  const used = /* @__PURE__ */ new Set();
  const pathname = path.replaceAll(/\{([^}]+)\}/g, (_, name) => {
    const value = params[name];
    if (value === void 0) throw new Error(`Missing path parameter: ${name}`);
    used.add(name);
    return encodeURIComponent(value);
  });
  const query = new URLSearchParams(Object.entries(params).filter(([name]) => !used.has(name))).toString();
  return query ? `${pathname}?${query}` : pathname;
}

export { api as default, rawRequest, resolveOperation };
