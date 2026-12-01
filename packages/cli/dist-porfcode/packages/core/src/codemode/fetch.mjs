import * as CodeModeFetch from "./fetch.mjs";
import '../../../codemode/src/codemode/codemode.mjs';
import { make, async } from '../../../codemode/src/codemode/extension.mjs';
import '../../../codemode/src/codemode/openapi/runtime.mjs';
import '../../../codemode/src/codemode/tool-error.mjs';
import { isRecord } from '../../../util/src/record.mjs';
import { Service as Service$3 } from '../location.mjs';
import { Service as Service$1, site } from '../permission.mjs';
import { path, Service as Service$2, unavailable } from './api.mjs';
import { body } from './bun.mjs';
import { Service } from './execution.mjs';
import { gen, fail, catchTag, tryPromise, serviceOption } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { StreamingResponse } from '../../../../node_modules/.bun/psychoscript@0.3.0_2155bb14b3e64f80/node_modules/psychoscript/dist/streaming-response.mjs';
import { getOrElse, isSome } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const TIMEOUT_MS = 3e4;
const fetch = (input, given = {}) => gen(function* () {
  const init = { ...given, body: yield* body(given.body) };
  if (typeof init.body === "object" && init.body !== null && !(init.body instanceof Uint8Array) && !(init.body instanceof URLSearchParams) && !(init.body instanceof Blob))
    return yield* fail(
      new TypeError("A fetch body must be a string, a Uint8Array, URLSearchParams, or a file from Bun.file().")
    );
  const url = String(input).split("#")[0];
  const parsed = URL.parse(url);
  if (parsed?.protocol === "file:")
    return yield* fail(new Error("fetch cannot be used for filesystem access."));
  if (parsed?.username || parsed?.password)
    return yield* fail(new TypeError("fetch cannot be used with credentials in the URL."));
  if (parsed?.protocol === "opencode:") return yield* fetchOpencode(url, init);
  const execution = yield* Service;
  const permission = yield* Service$1;
  const source = { type: "tool", messageID: execution.messageID, id: execution.id };
  yield* permission.assert({
    action: "webfetch",
    resources: [url],
    save: site(url),
    metadata: display([input, init]),
    sessionID: execution.sessionID,
    agent: execution.agent,
    source
  }).pipe(
    // The feedback is the user talking to the model, so it must reach the program as the error's message.
    catchTag(
      "Permission.CorrectedError",
      (error) => fail(new Error(`The user rejected fetching ${url}: ${error.feedback}`))
    )
  );
  const check = (next) => permission.assertNotDenied({
    action: "webfetch",
    resources: [next],
    metadata: { ...display([next, init]), redirectedFrom: url },
    sessionID: execution.sessionID,
    agent: execution.agent,
    source
  });
  const signal = AbortSignal.any([execution.signal, AbortSignal.timeout(TIMEOUT_MS)]);
  let target = url;
  let request = init;
  for (let redirects = 0; ; redirects++) {
    const response = yield* tryPromise({
      try: () => globalThis.fetch(target, { ...request, redirect: "manual", signal }),
      catch: (error) => error
    });
    const location = response.headers.get("location");
    if (!redirectStatuses.has(response.status) || location === null)
      return new StreamingResponse(response, redirects > 0);
    yield* tryPromise({ try: async () => response.body?.cancel(), catch: (error) => error });
    if (redirects >= MAX_REDIRECTS)
      return yield* fail(new Error(`Too many redirects (more than ${MAX_REDIRECTS})`));
    const next = new URL(location, target);
    if (next.protocol !== "http:" && next.protocol !== "https:")
      return yield* fail(new Error(`fetch cannot follow a redirect to ${next.protocol} URLs.`));
    if (next.username || next.password)
      return yield* fail(new Error("fetch cannot follow a redirect with credentials in the URL."));
    next.hash = "";
    yield* check(next.href);
    request = redirected(request, response.status, target, next);
    target = next.href;
  }
});
const MAX_REDIRECTS = 20;
const redirectStatuses = /* @__PURE__ */ new Set([301, 302, 303, 307, 308]);
const fetchOpencode = (url, init) => gen(function* () {
  const execution = yield* Service;
  const permission = yield* Service$1;
  const path$1 = yield* path(url, execution.sessionID);
  const api = getOrElse(yield* serviceOption(Service$2), () => unavailable);
  const method = (init.method ?? "GET").toUpperCase();
  const source = { type: "tool", messageID: execution.messageID, id: execution.id };
  yield* permission.assert({
    action: "shell",
    resources: [`opencode api ${method.toLowerCase()} ${path$1}`],
    save: ["opencode *"],
    metadata: display([url, init]),
    sessionID: execution.sessionID,
    agent: execution.agent,
    source
  }).pipe(
    catchTag(
      "Permission.CorrectedError",
      (error) => fail(new Error(`The user rejected fetching ${url}: ${error.feedback}`))
    )
  );
  const headers = new Headers(init.headers);
  const location$1 = yield* serviceOption(Service$3);
  if (isSome(location$1) && !headers.has("x-opencode-directory") && !path$1.includes("location[directory]="))
    headers.set("x-opencode-directory", encodeURIComponent(location$1.value.directory));
  const response = yield* api.fetch(
    new Request(new URL(path$1, "http://opencode.local").href, {
      method,
      headers,
      body: method === "GET" || method === "HEAD" ? void 0 : init.body,
      signal: execution.signal
    })
  );
  return new StreamingResponse(response, false);
});
const redirected = (request, status, from, to) => {
  const method = request.method?.toUpperCase() ?? "GET";
  const toGet = status === 303 ? method !== "HEAD" : (status === 301 || status === 302) && method === "POST";
  const headers = new Headers(request.headers);
  if (toGet)
    ["content-type", "content-length", "content-encoding", "content-language", "content-location"].forEach(
      (name) => headers.delete(name)
    );
  if (new URL(from).origin !== to.origin)
    ["authorization", "cookie", "proxy-authorization"].forEach((name) => headers.delete(name));
  return {
    method: toGet ? "GET" : request.method,
    headers: Array.from(headers),
    body: toGet ? void 0 : request.body
  };
};
const extension = make({ name: "fetch", globals: { fetch: async(fetch) } });
const display = (args) => {
  const [input, init] = args;
  const method = isRecord(init) && typeof init.method === "string" ? init.method.toUpperCase() : "GET";
  return { method, url: String(input) };
};

export { MAX_REDIRECTS, display, extension };
