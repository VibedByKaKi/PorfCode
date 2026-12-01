import * as RequestSite from "./request-site.mjs";
import { isAllowedRequestOrigin } from './cors.mjs';
import { make } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpMiddleware.mjs';
import { gen } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { HttpServerRequest } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpServerRequest.mjs';
import { jsonUnsafe } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpServerResponse.mjs';

const ARTIFACT_VIEW = /^\/api\/experimental\/artifacts\/[^/]+\/view(\/|$)/;
function rejected(request, options) {
  const site = request.headers["sec-fetch-site"];
  if (site !== "cross-site" && site !== "same-site") return false;
  const pathname = new URL(request.url, "http://localhost").pathname;
  if (pathname !== "/api" && !pathname.startsWith("/api/")) return false;
  if (ARTIFACT_VIEW.test(pathname)) return false;
  if (request.headers["sec-fetch-mode"] === "navigate") return true;
  const origin = request.headers.origin;
  return origin !== void 0 && !isAllowedRequestOrigin(origin, request.headers.host, options);
}
const middleware = (options) => make(
  (app) => gen(function* () {
    const request = yield* HttpServerRequest;
    if (!rejected(request, options)) return yield* app;
    return jsonUnsafe(
      { _tag: "ForbiddenError", message: "Cross-site requests to the API are not allowed" },
      { status: 403 }
    );
  })
);

export { middleware, rejected };
