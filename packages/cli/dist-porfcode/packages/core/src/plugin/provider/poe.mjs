import { define } from '../../../../plugin/src/effect/plugin.mjs';
import { OAuth } from '../../credential.mjs';
import { ID, MethodID } from '../../integration.mjs';
import { pkce, listenLoopback, answer } from '../../oauth/loopback.mjs';
import { cancelled as cancelled$1, error } from '../../oauth/page.mjs';
import { pasted } from '../../oauth/redirect.mjs';
import { Struct, optional, NullOr, Int, isGreaterThanOrEqualTo, Trim, isNonEmpty, isPattern, decodeUnknownOption, fromJsonString, String } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, gen, flatMap, asVoid, tap, tapError, onInterrupt, sync, succeed as succeed$2, fail as fail$2, mapError, orElseSucceed } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { HttpClient } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClient.mjs';
import { make, doneUnsafe, fail as fail$1, succeed as succeed$1, await as _await } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Deferred.mjs';
import { fail, succeed } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Exit.mjs';
import { currentTimeMillis } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';
import { post, bodyUrlParams } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientRequest.mjs';
import { getOrUndefined } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { schemaBodyJson } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpIncomingMessage.mjs';

const integrationID = ID.make("poe");
const methodID = MethodID.make("browser");
const clientID = "client_728290227fc048cc9262091a1ea197ea";
const issuer = "https://poe.com";
const maxExpiry = 864e13;
const Token = Struct({
  api_key: Trim.check(isNonEmpty(), isPattern(/^\S+$/)),
  api_key_expires_in: optional(NullOr(Int.check(isGreaterThanOrEqualTo(0))))
});
const decodeError = decodeUnknownOption(
  fromJsonString(
    Struct({ error: optional(String), error_description: optional(String) })
  )
);
const PoePlugin = define({
  id: "opencode.provider.poe",
  effect: fn(function* (ctx) {
    const http = yield* HttpClient;
    yield* ctx.integration.transform((editor) => {
      editor.method.update({
        integrationID,
        method: { id: methodID, type: "oauth", label: "Login with Poe (browser)" },
        // Poe-issued API keys remain usable until expiry, then require another login.
        refresh: (value) => currentTimeMillis.pipe(
          flatMap(
            (now) => value.expires > now ? succeed$2(value) : fail$2(new Error("Poe API key expired. Log in with Poe again."))
          )
        ),
        authorize: () => gen(function* () {
          const { verifier, challenge } = yield* pkce();
          const state = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");
          const callback = yield* make();
          const { port } = yield* listenLoopback({
            port: 0,
            closeConnections: true,
            handler: (request, response) => {
              const url = new URL(request.url ?? "/", "http://127.0.0.1");
              if (request.method !== "GET" || url.pathname !== "/callback") {
                response.writeHead(404).end();
                return;
              }
              const error$1 = callbackError(url.searchParams, state);
              if (error$1) {
                response.writeHead(400, { "Content-Type": "text/html" }).end(
                  cancelled(url.searchParams, state) ? cancelled$1({ provider: "Poe" }) : error(error$1, { provider: "Poe" })
                );
                doneUnsafe(callback, fail(new Error(error$1)));
                return;
              }
              if (!doneUnsafe(callback, succeed({ code: url.searchParams.get("code") ?? "", response })))
                response.writeHead(409).end("OAuth callback already received");
            }
          });
          const redirect = `http://127.0.0.1:${port}/callback`;
          return {
            mode: "auto",
            url: `${issuer}/oauth/authorize?${new URLSearchParams({
              response_type: "code",
              client_id: clientID,
              redirect_uri: redirect,
              scope: "apikey:create",
              code_challenge: challenge,
              code_challenge_method: "S256",
              state
            }).toString()}`,
            instructions: "Complete authorization in your browser. This window will close automatically.",
            callback: gen(function* () {
              const request = yield* _await(callback);
              const respond = (error) => answer(request.response, "Poe", error);
              return yield* exchangeCode(http, { code: request.code, redirect, verifier }).pipe(
                tap(() => respond()),
                tapError((error) => respond(error.message)),
                // Bun's server.closeAllConnections() leaves an unanswered callback response pending.
                onInterrupt(() => sync(() => request.response?.destroy()))
              );
            }),
            // Not `OauthRedirect.submit`: a pasted redirect also has to pass Poe's issuer check.
            submit: (pasted$1) => pasted(pasted$1, state).pipe(
              flatMap((result) => {
                const error = callbackError(result.params, state);
                return error ? fail$1(callback, new Error(error)) : succeed$1(callback, { code: result.params.get("code") ?? "" });
              }),
              asVoid
            )
          };
        })
      });
    });
  })
});
function callbackError(params, state) {
  if (params.get("state") !== state) return "Invalid OAuth state";
  if (params.has("iss") && params.get("iss") !== issuer) return "Invalid OAuth issuer";
  if (params.has("error")) {
    const detail = params.get("error_description") || params.get("error") || "Authorization denied";
    return detail.includes(state) ? "Poe authorization failed" : detail;
  }
  return params.get("code")?.trim() ? void 0 : "Missing authorization code";
}
function cancelled(params, state) {
  return params.get("state") === state && (!params.has("iss") || params.get("iss") === issuer) && params.get("error") === "access_denied";
}
function exchangeCode(http, input) {
  return gen(function* () {
    const response = yield* http.execute(
      post("https://api.poe.com/token").pipe(
        bodyUrlParams({
          grant_type: "authorization_code",
          client_id: clientID,
          code: input.code,
          redirect_uri: input.redirect,
          code_verifier: input.verifier
        })
      )
    ).pipe(mapError(() => new Error("Poe token exchange request failed")));
    if (response.status < 200 || response.status >= 300) {
      const error = getOrUndefined(decodeError(yield* response.text.pipe(orElseSucceed(() => ""))));
      const detail = error?.error_description || error?.error;
      return yield* fail$2(
        new Error(
          detail && ![input.code, input.verifier].some((secret) => detail.includes(secret)) ? `Poe token exchange failed: ${detail}` : `Poe token exchange failed (${response.status})`
        )
      );
    }
    const token = yield* schemaBodyJson(Token)(response).pipe(
      mapError(() => new Error("Invalid Poe token response"))
    );
    const expires = token.api_key_expires_in == null ? maxExpiry : (yield* currentTimeMillis) + token.api_key_expires_in * 1e3;
    if (!Number.isSafeInteger(expires) || expires > maxExpiry)
      return yield* fail$2(new Error("Invalid Poe API key expiry"));
    return OAuth.make({ type: "oauth", methodID, access: token.api_key, refresh: "", expires });
  });
}

export { PoePlugin };
