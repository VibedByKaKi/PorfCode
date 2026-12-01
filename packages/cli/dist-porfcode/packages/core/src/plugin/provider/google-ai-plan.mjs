import { define } from '../../../../plugin/src/effect/plugin.mjs';
import { OAuth } from '../../credential.mjs';
import { enabled } from '../../flag.mjs';
import { ID as ID$1, MethodID } from '../../integration.mjs';
import { Key, key, proof } from '../../oauth/dpop.mjs';
import { error, success } from '../../oauth/page.mjs';
import { pasted } from '../../oauth/redirect.mjs';
import { ID, Info } from '../../provider.mjs';
import { resolve } from '../../variant.mjs';
import { onSwitch } from './refresh.mjs';
import { Struct, Number as Number$1, String, optional, decodeUnknownOption, fromJsonString, Union } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, sync, promise, gen, runSync, addFinalizer, tryPromise, fail as fail$1, flatMap, asVoid, tap, tapError, onInterrupt, void as void_, timeout, mapError, orElseSucceed } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { HttpClient } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClient.mjs';
import { getOrUndefined } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { make, fail, succeed, await as _await } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Deferred.mjs';
import { currentTimeMillis } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';
import { post as post$1, bodyUrlParams, setHeader } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientRequest.mjs';

const providerID = ID.make("google-ai-plan");
const integrationID = ID$1.make("google-ai-plan");
const methodID = MethodID.make("google");
const plan = "Google AI Ultra";
const name = `${plan} plan`;
const label = "Sign in with Google (AI Ultra)";
const plansURL = "https://one.google.com/ai";
const clientID = "680186431664-n77kagmc2shlutibutg718vdv027dpl1.apps.googleusercontent.com";
const clientSecret = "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";
const tokenURL = "https://oauth2.googleapis.com/token";
const revokeURL = "https://oauth2.googleapis.com/revoke";
const quotaScope = "https://www.googleapis.com/auth/generative-language.peruserquota";
const baseURL = "https://generativelanguage.googleapis.com/v1beta";
const modelPackage = "@opencode/ai/providers/google/interactions";
const reconsentKey = "google-ai-plan-reconsent";
const models = {
  "gemini-4-hydrogen": "Gemini 4 Hydrogen",
  "gemini-4-neon": "Gemini 4 Neon",
  "gemini-4-carbon": "Gemini 4 Carbon",
  "gemini-3.5-flash-lite": "Gemini 3.5 Flash-Lite",
  "gemini-flash-lite-latest": "Gemini Flash-Lite Latest"
};
const Tokens = Struct({
  access_token: String,
  refresh_token: optional(String),
  expires_in: Number$1,
  id_token: optional(String),
  scope: optional(String)
});
const decodeTokens = decodeUnknownOption(fromJsonString(Tokens));
const decodeError = decodeUnknownOption(
  fromJsonString(
    Struct({
      error: Union([String, Struct({ message: optional(String) })])
    })
  )
);
const decodeClaims = decodeUnknownOption(
  fromJsonString(
    Struct({
      iss: String,
      aud: String,
      exp: Number$1,
      sub: String,
      email: optional(String),
      nonce: optional(String)
    })
  )
);
const Metadata = Struct({
  email: optional(String),
  sub: String,
  dpopKey: Key,
  dpopNonce: optional(String)
});
const decodeMetadata = decodeUnknownOption(Metadata);
const GoogleAIPlanPlugin = define({
  id: "opencode.provider.google-ai-plan",
  effect: fn(function* (ctx) {
    if (!(yield* enabled("google_ai_plan"))) return;
    const http = yield* HttpClient;
    yield* ctx.integration.transform((editor) => {
      editor.update(integrationID, (integration) => {
        integration.name = name;
      });
      editor.method.update({
        integrationID,
        method: { id: methodID, type: "oauth", label },
        label: (value) => getOrUndefined(decodeMetadata(value.metadata))?.email,
        refresh: (value) => refresh(http, value),
        authorize: () => authorize(http, ctx.storage),
        revoke: (value) => revoke(http, value)
      });
      const google = ID$1.make("google");
      if (editor.get(google))
        editor.update(google, (integration) => {
          integration.name = "Gemini API key";
        });
      const key = editor.method.list(google).find((method) => method.type === "key");
      if (key?.type === "key")
        editor.method.update({ integrationID: google, method: { ...key, label: "Gemini API key" } });
    });
    yield* ctx.provider.transform((editor) => {
      const google = editor.get(ID.make("google"));
      if (!google) return;
      editor.add({
        info: {
          ...Info.empty(providerID),
          name,
          integrationID,
          package: modelPackage,
          settings: { baseURL }
        },
        // In the order of `models`, so Hydrogen, Google's recommended default, is the first choice after sign-in.
        models: Object.keys(models).flatMap((id) => Array.from(google.models.values()).filter((model) => model.id === id)).map((model) => ({
          ...model,
          providerID,
          name: models[model.id] ?? model.name,
          package: modelPackage,
          // The catalog may have spelled the efforts for generateContent; respell them for Interactions.
          variants: resolve({ ...model, package: modelPackage }, [
            { type: "effort", values: model.variants.map((variant) => variant.id) }
          ]),
          // Show thinking with Google's default thinking level too, not only with a named effort.
          settings: { ...model.settings, thinkingSummaries: "auto" },
          // Usage counts against the plan.
          cost: []
        }))
      });
    });
    yield* ctx.model.transform((editor) => {
      if (editor.default.get() || !editor.get(providerID, "gemini-4-hydrogen")) return;
      editor.default.set(providerID, "gemini-4-hydrogen");
    });
    yield* onSwitch(integrationID, ctx.provider.reload());
    yield* ctx.session.hook(
      "http.request",
      (event) => sync(() => {
        const token = event.request.headers.get("x-goog-api-key");
        const url = new URL(event.request.url);
        url.pathname = url.pathname.replace(/\/interactions$/, "/interactions:createPerUserQuota");
        const request = new Request(url.toString(), event.request);
        request.headers.delete("x-goog-api-key");
        if (token) request.headers.set("authorization", `Bearer ${token}`);
        request.headers.set(
          "user-agent",
          `opencode/${/^\d+\.\d+\.\d+/.test(ctx.app.version) ? ctx.app.version : "0.0.0"}`
        );
        event.request = request;
      }),
      { providerID }
    );
    yield* ctx.session.hook(
      "http.response",
      fn(function* (event) {
        const status = event.response.status;
        if (status !== 400 && status !== 402 && status !== 403 && status !== 429) return;
        const text = yield* promise(() => event.response.clone().text());
        const error = getOrUndefined(decodeError(text))?.error;
        if (!error) return;
        const message = typeof error === "string" ? error : error.message ?? "";
        const wait = retryAfter(event.response.headers.get("retry-after")) || retryIn(message);
        const unavailable = unsupported(status, message, wait);
        const copy = unavailable ?? describe(status, message, text, wait);
        if (!copy) return;
        yield* promise(() => event.response.body?.cancel() ?? Promise.resolve());
        const keep = status === 429 && !unavailable;
        event.response = Response.json(
          { error: { message: copy } },
          { status: keep ? 429 : 402, headers: keep ? event.response.headers : void 0 }
        );
      }),
      { providerID }
    );
    yield* ctx.session.hook(
      "retry",
      (event) => sync(() => {
        if (!event.decision.retry || event.error.status !== 503 && event.error.status !== 504) return;
        event.decision = event.attempt > 3 ? { retry: false } : { retry: true, delay: 2e3 * 2 ** (event.attempt - 2) };
      }),
      { providerID }
    );
  })
});
const authorize = (http, storage) => gen(function* () {
  const reconsent = (yield* storage.get(reconsentKey)) === true;
  const verifier = random();
  const challenge = yield* promise(() => sha256(verifier));
  const state = random();
  const nonce = random();
  const key$1 = yield* promise(key);
  const callback = yield* make();
  const { createServer } = yield* promise(() => import('node:http'));
  const { EventEmitter } = yield* promise(() => import('node:events'));
  const server = createServer((request, response) => {
    const url = new URL(request.url ?? "/", "http://127.0.0.1");
    if (request.method !== "GET" || url.pathname !== "/oauth2callback") {
      response.writeHead(404).end();
      return;
    }
    if (url.searchParams.get("state") !== state) {
      response.writeHead(400).end("Invalid OAuth state");
      return;
    }
    const error$1 = callbackError(url.searchParams);
    if (error$1) {
      response.writeHead(400, { "Content-Type": "text/html" }).end(error(error$1, { provider: name }));
      runSync(fail(callback, new Error(error$1)));
      return;
    }
    if (!runSync(succeed(callback, { code: url.searchParams.get("code") ?? "", response })))
      response.writeHead(409).end("OAuth callback already received");
  });
  yield* addFinalizer(
    () => sync(() => {
      server.close();
      server.closeAllConnections();
    })
  );
  yield* tryPromise(() => EventEmitter.once(server.listen(0, "127.0.0.1"), "listening"));
  const address = server.address();
  if (!address || typeof address === "string") return yield* fail$1(new Error("Missing OAuth callback port"));
  const redirect = `http://127.0.0.1:${address.port}/oauth2callback`;
  return {
    mode: "auto",
    url: `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
      client_id: clientID,
      redirect_uri: redirect,
      response_type: "code",
      scope: `openid email profile ${quotaScope}`,
      access_type: "offline",
      code_challenge: challenge,
      code_challenge_method: "S256",
      state,
      nonce,
      // Google's guidance: omit prompt, unless the last sign-in came back without a refresh token.
      ...reconsent ? { prompt: "consent" } : {}
    }).toString()}`,
    instructions: "Complete Google sign-in in your browser.",
    callback: gen(function* () {
      const request = yield* _await(callback);
      const respond = (error$1) => sync(
        () => request.response?.writeHead(error$1 ? 400 : 200, { "Content-Type": "text/html" }).end(
          error$1 ? error(error$1, { provider: name }) : success({ provider: name })
        )
      );
      return yield* signIn(http, storage, { code: request.code, redirect, verifier, nonce, key: key$1 }).pipe(
        tap(() => respond()),
        tapError((error) => respond(error.message)),
        // Bun's server.closeAllConnections() leaves an unanswered callback response pending.
        onInterrupt(() => sync(() => request.response?.destroy()))
      );
    }),
    // Not `OauthRedirect.submit`: a pasted cancellation gets the same neutral message as the browser's.
    submit: (pasted$1) => pasted(pasted$1, state).pipe(
      flatMap((result) => {
        const error = callbackError(result.params);
        return error ? fail(callback, new Error(error)) : succeed(callback, { code: result.params.get("code") ?? "" });
      }),
      asVoid
    )
  };
});
const signIn = (http, storage, input) => gen(function* () {
  const result = yield* post(
    http,
    {
      grant_type: "authorization_code",
      code: input.code,
      code_verifier: input.verifier,
      redirect_uri: input.redirect
    },
    { key: input.key, jti: yield* promise(() => sha256(input.code)) }
  );
  const tokens = parse(result);
  if (!tokens) return yield* fail$1(failed(result));
  if (!tokens.refresh_token) {
    yield* storage.set(reconsentKey, true);
    return yield* fail$1(new Error("Google didn't return a refresh token. Sign in again to approve access."));
  }
  if (!tokens.id_token)
    return yield* fail$1(new Error("Google didn't return the expected tokens. Sign in again."));
  if (!tokens.scope?.split(" ").includes(quotaScope))
    return yield* fail$1(new Error("Google didn't grant access to your plan. Sign in again and approve access."));
  const now = yield* currentTimeMillis;
  const claims = getOrUndefined(
    decodeClaims(Buffer.from(tokens.id_token.split(".")[1] ?? "", "base64url").toString())
  );
  if (!claims || !["https://accounts.google.com", "accounts.google.com"].includes(claims.iss) || claims.aud !== clientID || claims.nonce !== input.nonce || claims.exp * 1e3 < now - 6e4)
    return yield* fail$1(new Error("Google returned an unexpected identity. Sign in again."));
  const credential = yield* refresh(
    http,
    OAuth.make({
      type: "oauth",
      methodID,
      access: tokens.access_token,
      refresh: tokens.refresh_token,
      expires: now + tokens.expires_in * 1e3,
      metadata: { email: claims.email, sub: claims.sub, dpopKey: input.key }
    })
  );
  yield* storage.set(reconsentKey, false);
  return credential;
});
const refresh = (http, value) => gen(function* () {
  const metadata = getOrUndefined(decodeMetadata(value.metadata));
  if (!metadata) return yield* fail$1(new Error(`Sign in again to keep using your ${name}.`));
  const form = { grant_type: "refresh_token", refresh_token: value.refresh };
  const key = metadata.dpopKey;
  const first = yield* post(http, form, { key, jti: random(24), nonce: metadata.dpopNonce });
  const result = first.status === 400 && first.error === "use_dpop_nonce" && first.nonce ? yield* post(http, form, { key, jti: random(24), nonce: first.nonce }) : first;
  if (result.error === "invalid_grant" || result.error === "unauthorized_client")
    return yield* fail$1(new Error(`Your ${name} sign-in expired. Sign in with Google again.`));
  const tokens = parse(result);
  if (!tokens) return yield* fail$1(failed(result));
  return OAuth.make({
    ...value,
    access: tokens.access_token,
    refresh: tokens.refresh_token ?? value.refresh,
    expires: (yield* currentTimeMillis) + tokens.expires_in * 1e3,
    metadata: { ...metadata, dpopNonce: result.nonce ?? first.nonce ?? metadata.dpopNonce }
  });
});
const revoke = (http, value) => http.execute(post$1(revokeURL).pipe(bodyUrlParams({ token: value.refresh }))).pipe(
  flatMap(
    (response) => response.status === 200 ? void_ : fail$1(new Error(`Google revoke failed: HTTP ${response.status}`))
  ),
  // Removal waits on this, so give up quickly.
  timeout("5 seconds")
);
const post = (http, form, proof$1) => gen(function* () {
  const iat = Math.floor((yield* currentTimeMillis) / 1e3);
  const dpop = yield* promise(() => proof({ ...proof$1, url: tokenURL, iat }));
  const response = yield* http.execute(
    post$1(tokenURL).pipe(
      setHeader("DPoP", dpop),
      bodyUrlParams({ ...form, client_id: clientID, client_secret: clientSecret })
    )
  ).pipe(mapError(() => new Error("Couldn't reach Google. Check your connection and try again.")));
  const text = yield* response.text.pipe(orElseSucceed(() => ""));
  const error = getOrUndefined(decodeError(text))?.error;
  return {
    status: response.status,
    text,
    error: typeof error === "string" ? error : void 0,
    nonce: response.headers["dpop-nonce"]
  };
});
function parse(result) {
  return result.status === 200 ? getOrUndefined(decodeTokens(result.text)) : void 0;
}
function failed(result) {
  return new Error(`Google sign-in failed: ${result.error ?? `HTTP ${result.status}`}`);
}
function callbackError(params) {
  if (params.get("error") === "access_denied") return "Google sign-in was cancelled.";
  if (params.has("error")) return "Google sign-in didn't finish. Try again.";
  return params.get("code")?.trim() ? void 0 : "Missing authorization code";
}
function unsupported(status, message, retryAfter2) {
  const copy = `This model or feature isn't available on the ${name}. Switch to another Gemini model or use a Gemini API key.`;
  if (status === 400)
    return /not supported for per-user quota|(?:isn't|aren't) supported for this request/i.test(message) ? copy : void 0;
  if (status !== 429 || !/per day|today's .*limit|daily limit/i.test(message)) return;
  if (/please upgrade your tier/i.test(message) && retryAfter2 <= 0 || /limit: 0\b/i.test(message)) return copy;
}
function describe(status, message, body, retryAfter2) {
  if (status === 400)
    return /location is not supported|not available in your current location/i.test(message) ? "Gemini API access isn't available in your region. See https://ai.google.dev/gemini-api/docs/available-regions." : void 0;
  if (status === 429) {
    if (!/today's .*limit|per day|daily limit/i.test(message))
      return "Google is limiting requests right now. Retrying shortly.";
    const reset = retryAfter2 > 0 ? ` It resets in ${duration(retryAfter2)}.` : "";
    return `You've reached today's ${name} usage limit for this model.${reset} Switch to another Gemini model or use a Gemini API key.`;
  }
  if (/scope|SERVICE_DISABLED|serviceusage|oauth client is not authorized/i.test(body)) return;
  const link = /https:\/\/one\.google\.com\/\S+/.exec(message)?.[0].replace(/[.,)]+$/, "") ?? plansURL;
  return `Your Google account doesn't have an eligible ${name}. Upgrade to ${plan} at ${link} or use a Gemini API key.`;
}
function retryAfter(value) {
  if (!value) return 0;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return seconds;
  const date = Date.parse(value);
  return Number.isNaN(date) ? 0 : Math.max(0, (date - Date.now()) / 1e3);
}
function retryIn(message) {
  const match = /retry in ((?:\d+(?:\.\d+)?[hms])+)/i.exec(message)?.[1];
  if (!match) return 0;
  const unit = { h: 3600, m: 60, s: 1 };
  return [...match.matchAll(/(\d+(?:\.\d+)?)([hms])/gi)].reduce(
    (sum, part) => sum + Number(part[1]) * unit[part[2].toLowerCase()],
    0
  );
}
function duration(seconds) {
  const total = Math.max(1, Math.round(seconds / 60));
  return total >= 60 ? `${Math.floor(total / 60)}h ${total % 60}m` : `${total}m`;
}
function random(bytes = 32) {
  return Buffer.from(crypto.getRandomValues(new Uint8Array(bytes))).toString("base64url");
}
async function sha256(text) {
  return Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))).toString("base64url");
}

export { GoogleAIPlanPlugin };
