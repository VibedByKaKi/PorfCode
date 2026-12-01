import * as WebUi from "./web-ui.mjs";
import { FSUtil } from '../../../util/src/fs-util.mjs';
import { createHash } from 'node:crypto';
import { load } from '../app-assets.mjs';
import { fn, succeed, cached, provideService, gen, catchIf, flatMap } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { FileSystem } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/FileSystem.mjs';
import { HttpServerRequest } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpServerRequest.mjs';
import { empty, raw } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpServerResponse.mjs';
import { HttpServerError } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpServerError.mjs';

const handler = fn("cli.web-ui.handler")(function* (options) {
  const fileSystem = yield* FileSystem;
  const assets = options?.assets ? succeed({ files: options.assets, brotli: options.brotli }) : yield* cached(load().pipe(provideService(FileSystem, fileSystem)));
  return (api) => gen(function* () {
    const request = yield* HttpServerRequest;
    const url = new URL(request.url, "http://localhost");
    if (url.pathname === "/api" || url.pathname.startsWith("/api/") || url.pathname.startsWith("/auth/") || url.pathname === "/openapi.json")
      return yield* api.pipe(
        catchIf(isRouteNotFound, () => succeed(empty({ status: 404 })))
      );
    return yield* assets.pipe(flatMap((loaded) => serveUI(request, url, loaded.files, loaded.brotli)));
  });
});
function serveUI(request, url, assets, brotli) {
  const key = url.pathname.replace(/^\//, "");
  const encoded = key !== "index.html" && acceptsBrotli(request.headers["accept-encoding"]) ? brotli?.[key] : void 0;
  const requested = encoded ?? assets[key];
  if ((key.startsWith("_assets/") || key.startsWith("icons/")) && requested === void 0)
    return succeed(empty({ status: 404, headers: { "cache-control": "no-store" } }));
  const name = requested !== void 0 ? key : "index.html";
  const file = requested ?? assets["index.html"];
  if (file === void 0) return succeed(empty({ status: 404 }));
  if (request.method !== "GET" && request.method !== "HEAD")
    return succeed(empty({ status: 405 }));
  const html = name === "index.html";
  const revalidate = html || name === "sw.js" || name === "registerSW.js";
  const headers = {
    "content-type": FSUtil.mimeType(name),
    "cache-control": revalidate ? "no-cache" : "public, max-age=31536000, immutable",
    "content-security-policy": html ? cspForHtml(typeof file === "string" ? file : Buffer.from(file).toString()) : csp(),
    "x-content-type-options": "nosniff",
    ...!html && brotli?.[name] !== void 0 ? { vary: "accept-encoding" } : {},
    ...encoded ? { "content-encoding": "br" } : {}
  };
  return succeed(
    request.method === "HEAD" ? empty({ status: 200, headers }) : raw(file, { headers, contentType: headers["content-type"] })
  );
}
function acceptsBrotli(header) {
  return (header ?? "").split(",").some((entry) => {
    const parts = entry.split(";").map((part) => part.trim().toLowerCase());
    return parts[0] === "br" && !parts.slice(1).some((part) => /^q=0(?:\.0*)?$/.test(part));
  });
}
function isRouteNotFound(error) {
  return error instanceof HttpServerError && error.reason._tag === "RouteNotFound";
}
function csp(hash = "") {
  return `default-src 'self'; script-src 'self' 'wasm-unsafe-eval'${hash ? ` 'sha256-${hash}'` : ""}; style-src 'self' 'unsafe-inline'; img-src 'self' data: https: blob:; font-src 'self' data:; media-src 'self' data:; connect-src * data: blob:; worker-src 'self' blob:; frame-src 'self' blob:; object-src 'self' blob:`;
}
function cspForHtml(body) {
  const match = body.match(
    /<script\b(?![^>]*\bsrc\s*=)[^>]*\bid=(["'])oc-theme-preload-script\1[^>]*>([\s\S]*?)<\/script>/i
  );
  return csp(match ? createHash("sha256").update(match[2]).digest("base64") : "");
}

export { handler };
