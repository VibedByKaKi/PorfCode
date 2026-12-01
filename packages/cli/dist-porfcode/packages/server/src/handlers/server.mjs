import { hostname } from 'node:os';
import '../../../core/src/persistent-pty/index.mjs';
import { UnauthorizedError } from '../../../protocol/src/errors.mjs';
import { Api } from '../api.mjs';
import { Config, issueSession, sessionCookieName, SESSION_TTL_SECONDS } from '../auth.mjs';
import { Service as Service$1 } from '../server-info.mjs';
import { Service } from '../pairing.mjs';
import { group } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiBuilder.mjs';
import { gen, fn } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { available } from '../../../core/src/persistent-pty/binary.node.mjs';
import { HttpServerRequest } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpServerRequest.mjs';
import { text, redirect, setCookieUnsafe } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpServerResponse.mjs';
import { seconds } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';

const ServerHandler = group(
  Api,
  "server.server",
  (handlers) => gen(function* () {
    const pairing = yield* Service;
    const auth = yield* Config;
    return handlers.handle(
      "server.info",
      () => gen(function* () {
        const info = yield* Service$1;
        return {
          version: info.app.version ?? "unknown",
          pid: process.pid ?? 0,
          hostname: hostname() || void 0,
          urls: info.urls(),
          paths: info.paths,
          capabilities: { persistentPty: available }
        };
      })
    ).handle("server.pair", () => pairing.issue()).handle(
      "server.connect",
      fn(function* (ctx) {
        const request = yield* HttpServerRequest;
        const browser = request.headers.accept?.includes("text/html") === true;
        const token = (yield* pairing.consume(ctx.params.code)) ? issueSession(auth) : void 0;
        if (token === void 0) {
          if (!browser) return yield* new UnauthorizedError({ message: "Pairing link expired or already used" });
          return text(
            "This pairing link expired or was already used. Run `opencode pair` to get a new one.",
            { status: 401 }
          );
        }
        if (!browser) return { token };
        return redirect("/").pipe(
          setCookieUnsafe(sessionCookieName(request.headers.host), token, {
            path: "/",
            httpOnly: true,
            sameSite: "lax",
            maxAge: seconds(SESSION_TTL_SECONDS)
          })
        );
      })
    );
  })
);

export { ServerHandler };
