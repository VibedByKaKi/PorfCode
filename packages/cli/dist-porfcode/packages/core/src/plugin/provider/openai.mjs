import { define } from '../../../../plugin/src/effect/plugin.mjs';
import { useragent } from '../../app.mjs';
import { OAuth } from '../../credential.mjs';
import { MethodID, ID as ID$1 } from '../../integration.mjs';
import { cancelled, error, success } from '../../oauth/page.mjs';
import { submit } from '../../oauth/redirect.mjs';
import { ID } from '../../provider.mjs';
import { get } from '../../session/affinity.mjs';
import { configuredSettings } from './configured.mjs';
import { storedCredential } from './credential-settings.mjs';
import { track } from './openai-subscription-models.mjs';
import { onSwitch, reloadIfChanged } from './refresh.mjs';
import { fromJsonString, Struct, optional, String, Array as ArraySchema, decodeUnknownOption, is, Literal } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, gen, orElseSucceed, sync, promise, addFinalizer, flatMap, map, tryPromise, fail as fail$1, sleep, as, catchIf, ignore, andThen, callback, void as void_ } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { mergeOverlay, mergeHeaders } from '../../aisdk-native.mjs';
import { makeUnsafe } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Semaphore.mjs';
import { make, doneUnsafe, await as _await } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Deferred.mjs';
import { fail, succeed } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Exit.mjs';
import { getOrUndefined } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const clientID = "app_EMoamEEZ73f0CkXaXp7hrann";
const issuer = "https://auth.openai.com";
const callbackPort = 1455;
const callbackFallbackPort = 1457;
const callbackBindAttempts = 10;
const callbackBindRetryDelay = 200;
const pollingSafetyMargin = 3e3;
const codexBaseURL = "https://chatgpt.com/backend-api/codex";
const browserMethodID = MethodID.make("chatgpt-browser");
const headlessMethodID = MethodID.make("chatgpt-headless");
const codexDisallowed = /* @__PURE__ */ new Set(["gpt-5.6"]);
const codexImageModels = /* @__PURE__ */ new Set(["gpt-image-2"]);
const Claims = fromJsonString(
  Struct({
    chatgpt_account_id: optional(String),
    organizations: optional(ArraySchema(Struct({ id: String }))),
    "https://api.openai.com/auth": optional(
      Struct({ chatgpt_account_id: optional(String) })
    )
  })
);
const decodeClaims = decodeUnknownOption(Claims);
const browser = (app) => ({
  integrationID: ID$1.make("openai"),
  method: {
    id: browserMethodID,
    type: "oauth",
    label: "Codex browser (legacy)"
  },
  authorize: () => gen(function* () {
    const pkce = yield* promise(generatePKCE);
    const state = base64UrlEncode(crypto.getRandomValues(new Uint8Array(32)).buffer);
    const code = yield* make();
    const { createServer } = yield* promise(() => import('node:http'));
    const server = createServer((request2, response) => {
      const url = new URL(request2.url ?? "/", "http://localhost");
      if (url.pathname !== "/auth/callback") {
        response.writeHead(404).end("Not found");
        return;
      }
      const error$1 = url.searchParams.get("error_description") ?? url.searchParams.get("error");
      const value = url.searchParams.get("code");
      if (error$1) {
        doneUnsafe(code, fail(new Error(error$1)));
        response.writeHead(400, { "Content-Type": "text/html" }).end(
          url.searchParams.get("state") === state && url.searchParams.get("error") === "access_denied" ? cancelled({ provider: "ChatGPT" }) : error(error$1, { provider: "ChatGPT" })
        );
        return;
      }
      if (!value || url.searchParams.get("state") !== state) {
        const message = value ? "Invalid OAuth state" : "Missing authorization code";
        doneUnsafe(code, fail(new Error(message)));
        response.writeHead(400, { "Content-Type": "text/html" }).end(error(message, { provider: "ChatGPT" }));
        return;
      }
      doneUnsafe(code, succeed(value));
      response.writeHead(200, { "Content-Type": "text/html" }).end(success({ provider: "ChatGPT" }));
    });
    const port = yield* listen(server);
    yield* addFinalizer(() => sync(() => server.close()));
    const redirect = `http://localhost:${port}/auth/callback`;
    return {
      mode: "auto",
      url: authorizeURL(redirect, pkce, state),
      instructions: "Complete authorization in your browser. This window will close automatically.",
      callback: _await(code).pipe(
        flatMap((value) => exchange(value, redirect, pkce, app)),
        map((tokens) => credential(browserMethodID, tokens))
      ),
      submit: submit({ state, callback: code, received: (value) => value })
    };
  }),
  refresh: (value) => refresh(browserMethodID, value, app)
});
function listen(server) {
  return bind(server, callbackPort).pipe(
    as(callbackPort),
    catchIf(
      addressInUse,
      () => cancel(callbackPort).pipe(
        ignore,
        andThen(sleep(callbackBindRetryDelay)),
        andThen(bindWithRetry(server, callbackPort, callbackBindAttempts - 1)),
        as(callbackPort),
        catchIf(
          addressInUse,
          () => bindWithRetry(server, callbackFallbackPort, callbackBindAttempts).pipe(
            as(callbackFallbackPort),
            catchIf(
              addressInUse,
              () => fail$1(
                new Error(
                  `OpenAI browser login needs local port ${callbackPort} or ${callbackFallbackPort}, but both are already in use. Stop the processes using those ports or choose Codex device code (legacy), then try again.`
                )
              )
            )
          )
        )
      )
    )
  );
}
function bindWithRetry(server, port, attempts) {
  return bind(server, port).pipe(
    catchIf(
      (error) => addressInUse(error) && attempts > 1,
      () => sleep(callbackBindRetryDelay).pipe(andThen(bindWithRetry(server, port, attempts - 1)))
    )
  );
}
function bind(server, port) {
  return callback((resume) => {
    const onError = (error) => resume(fail$1(error));
    server.once("error", onError);
    server.listen(port, "localhost", () => {
      server.off("error", onError);
      resume(void_);
    });
  });
}
function cancel(port) {
  return tryPromise({
    try: (signal) => fetch(`http://localhost:${port}/cancel`, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(2e3)])
    }),
    catch: (cause) => cause
  });
}
function addressInUse(error) {
  return "code" in error && error.code === "EADDRINUSE";
}
const headless = (app) => ({
  integrationID: ID$1.make("openai"),
  method: {
    id: headlessMethodID,
    type: "oauth",
    label: "Codex device code (legacy)"
  },
  authorize: () => gen(function* () {
    const device = yield* request(
      `${issuer}/api/accounts/deviceauth/usercode`,
      {
        method: "POST",
        headers: headers("application/json", app),
        body: JSON.stringify({ client_id: clientID })
      }
    );
    const interval = Math.max(Number.parseInt(device.interval) || 5, 1) * 1e3;
    return {
      mode: "auto",
      url: `${issuer}/codex/device`,
      instructions: `Enter code: ${device.user_code}`,
      callback: gen(function* () {
        while (true) {
          const response = yield* tryPromise({
            try: (signal) => fetch(`${issuer}/api/accounts/deviceauth/token`, {
              method: "POST",
              headers: headers("application/json", app),
              body: JSON.stringify({ device_auth_id: device.device_auth_id, user_code: device.user_code }),
              signal
            }),
            catch: (cause) => cause
          });
          if (response.ok) {
            const data = yield* promise(() => response.json());
            return credential(
              headlessMethodID,
              yield* exchange(
                data.authorization_code,
                `${issuer}/deviceauth/callback`,
                { verifier: data.code_verifier},
                app
              )
            );
          }
          if (response.status !== 403 && response.status !== 404) {
            return yield* fail$1(new Error(`Device authorization failed: ${response.status}`));
          }
          yield* sleep(interval + pollingSafetyMargin);
        }
      })
    };
  }),
  refresh: (value) => refresh(headlessMethodID, value, app)
});
const OpenAIPlugin = define({
  id: "opencode.provider.openai",
  effect: fn(function* (ctx) {
    const loading = makeUnsafe(1);
    let chatgpt;
    const load = fn("OpenAIPlugin.load")(function* () {
      const { credential: credential2 } = yield* storedCredential(ctx, "openai");
      const previous = chatgpt;
      chatgpt = credential2?.type === "oauth" && (credential2.methodID === browserMethodID || credential2.methodID === headlessMethodID) ? credential2 : void 0;
      return previous === void 0 !== (chatgpt === void 0) || previous?.metadata?.accountID !== chatgpt?.metadata?.accountID;
    });
    yield* ctx.integration.transform((editor) => {
      editor.method.update(browser(ctx.app));
      editor.method.update(headless(ctx.app));
    });
    yield* load();
    const plan = yield* track("openai-codex", ctx.provider.reload());
    const configured = yield* configuredSettings(ID.openai);
    yield* ctx.provider.transform((providers) => {
      const item = providers.get(ID.openai);
      if (!item) return;
      const account = chatgpt?.metadata?.accountID;
      providers.update(item.provider.id, (provider) => {
        provider.settings = mergeOverlay(provider.settings, {
          transport: provider.settings?.transport ?? "websocket",
          ...chatgpt ? { baseURL: codexBaseURL } : {},
          // The ChatGPT backend rejects uncompressed bodies over ~1 MiB and decodes zstd.
          ...chatgpt && configured?.baseURL === void 0 ? { encoding: provider.settings?.encoding ?? "zstd" } : {}
        });
        if (!chatgpt) return;
        provider.headers = mergeHeaders(provider.headers, {
          originator: "opencode",
          "x-codex-beta-features": "remote_compaction_v2",
          ...typeof account === "string" ? { "chatgpt-account-id": account } : {}
        });
      });
    });
    yield* ctx.model.transform((models) => {
      for (const model of models.list(ID.openai)) {
        models.update(model.providerID, model.id, (draft) => {
          if (!chatgpt) return;
          if (plan.current) {
            if (plan.current.has(draft.id)) draft.cost = [];
            else draft.enabled = false;
            return;
          }
          if (is(Struct({ mode: Literal("pro") }))(draft.body?.reasoning)) {
            draft.enabled = false;
            return;
          }
          const apiID = draft.modelID ?? draft.id;
          if (draft.type === "image") {
            if (codexImageModels.has(apiID)) draft.cost = [];
            else draft.enabled = false;
            return;
          }
          const match = apiID.match(/^gpt-(\d+)(?:\.(\d+))?/);
          const major = Number(match?.[1]);
          const minor = Number(match?.[2] ?? 0);
          if (codexDisallowed.has(apiID) || !match || !(major > 5 || major === 5 && minor > 5)) {
            draft.enabled = false;
            return;
          }
          draft.cost = [];
        });
      }
    });
    yield* ctx.session.hook(
      "model.request",
      (evt) => gen(function* () {
        if (!chatgpt) return;
        if (evt.baseURL && URL.canParse(evt.baseURL) && new URL(evt.baseURL).origin === "https://api.openai.com")
          evt.baseURL = codexBaseURL;
        const session = yield* ctx.session.get({ sessionID: evt.sessionID }).pipe(orElseSucceed(() => void 0));
        evt.headers.originator = "opencode";
        evt.headers["session-id"] = session ? get(session) : evt.sessionID;
      }),
      { providerID: ID.openai }
    );
    const omitOutputLimit = (evt) => sync(() => {
      delete evt.options.maxTokens;
    });
    for (const name of ["context", "compaction"])
      yield* ctx.session.hook(name, omitOutputLimit, { providerID: ID.openai });
    yield* onSwitch(
      "openai",
      loading.withPermit(reloadIfChanged(load(), ctx.provider.reload()))
    );
  })
});
function headers(contentType, app) {
  return { "Content-Type": contentType, "User-Agent": useragent(app) };
}
function exchange(code, redirect, pkce, app) {
  return request(`${issuer}/oauth/token`, {
    method: "POST",
    headers: headers("application/x-www-form-urlencoded", app),
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: redirect,
      client_id: clientID,
      code_verifier: pkce.verifier
    }).toString()
  });
}
function refresh(methodID, value, app) {
  return request(`${issuer}/oauth/token`, {
    method: "POST",
    headers: headers("application/x-www-form-urlencoded", app),
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: value.refresh,
      client_id: clientID
    }).toString()
  }).pipe(
    map((tokens) => {
      const next = credential(methodID, tokens);
      return OAuth.make({ ...next, metadata: next.metadata ?? value.metadata });
    })
  );
}
function request(url, init) {
  return tryPromise({
    try: async (signal) => {
      const response = await fetch(url, { ...init, signal });
      if (!response.ok) throw new Error(`Request failed: ${response.status}`);
      return response.json();
    },
    catch: (cause) => cause
  });
}
function credential(methodID, tokens) {
  const accountID = extractAccountID(tokens);
  return OAuth.make({
    type: "oauth",
    methodID,
    refresh: tokens.refresh_token,
    access: tokens.access_token,
    expires: Date.now() + (tokens.expires_in ?? 3600) * 1e3,
    metadata: accountID ? { accountID } : void 0
  });
}
async function generatePKCE() {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~";
  const verifier = Array.from(crypto.getRandomValues(new Uint8Array(43)), (byte) => chars[byte % chars.length]).join("");
  const challenge = base64UrlEncode(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  return { verifier, challenge };
}
function base64UrlEncode(buffer) {
  return Buffer.from(buffer).toString("base64url");
}
function authorizeURL(redirect, pkce, state) {
  return `${issuer}/oauth/authorize?${new URLSearchParams({
    response_type: "code",
    client_id: clientID,
    redirect_uri: redirect,
    scope: "openid profile email offline_access",
    code_challenge: pkce.challenge,
    code_challenge_method: "S256",
    id_token_add_organizations: "true",
    codex_cli_simplified_flow: "true",
    state,
    originator: "opencode"
  })}`;
}
function extractAccountID(tokens) {
  return claim(tokens.id_token) ?? claim(tokens.access_token);
}
function claim(token) {
  const part = token.split(".")[1];
  if (!part) return;
  const claims = getOrUndefined(decodeClaims(Buffer.from(part, "base64url").toString()));
  if (!claims) return;
  return claims.chatgpt_account_id ?? claims["https://api.openai.com/auth"]?.chatgpt_account_id ?? claims.organizations?.[0]?.id;
}

export { OpenAIPlugin };
