import { define } from '../../../../plugin/src/effect/plugin.mjs';
import { useragent } from '../../app.mjs';
import { Service, OAuth } from '../../credential.mjs';
import { ID as ID$1, MethodID } from '../../integration.mjs';
import { cancelled, error, success } from '../../oauth/page.mjs';
import { submit } from '../../oauth/redirect.mjs';
import { ID } from '../../provider.mjs';
import { get } from '../../session/affinity.mjs';
import { configuredSettings } from './configured.mjs';
import { storedCredential } from './credential-settings.mjs';
import { track } from './openai-subscription-models.mjs';
import { onSwitch, reloadIfChanged } from './refresh.mjs';
import { Struct, Boolean as Boolean$1, String, optional, Array as ArraySchema, Int, isGreaterThan, decodeUnknownOption, fromJsonString, Literal, is } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, forEach, void as void_, gen, sync, orElseSucceed, tapError, promise, addFinalizer, fail as fail$1, tap, onInterrupt, tryPromise, timeout, map, callback, succeed as succeed$1 } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { equals } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Equal.mjs';
import { getOrUndefined, isSome, getOrElse } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { mergeOverlay } from '../../aisdk-native.mjs';
import { makeUnsafe } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Semaphore.mjs';
import { make, doneUnsafe, await as _await } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Deferred.mjs';
import { fail, succeed } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Exit.mjs';

const registrationClientID = "dynamic_agent_client";
const agentName = "OpenCode";
const issuer = "https://auth.openai.com";
const tokenURL = `${issuer}/api/accounts/oauth/token`;
const revokeURL = `${issuer}/api/accounts/oauth/revoke`;
const resource = "https://api.openai.com/v1";
const tokenSharingScope = "chatgpt.tokens.use.direct";
const providerID = ID.openai;
const integrationID = ID$1.make("openai");
const methodID = MethodID.make("chatgpt-token-sharing");
const modelCacheKey = (clientID) => `models:${clientID}`;
const expiredKey = "chatgpt-expired-clients";
const fallbackModels = /* @__PURE__ */ new Set([
  "gpt-5.6-luna",
  "gpt-5.6-luna-fast",
  "gpt-5.6-sol",
  "gpt-5.6-sol-fast",
  "gpt-5.6-terra",
  "gpt-5.6-terra-fast",
  "gpt-6-astra",
  "gpt-6-astra-fast",
  "gpt-6-luna",
  "gpt-6-luna-fast",
  "gpt-6-sol",
  "gpt-6-sol-fast",
  "gpt-6.1-sol",
  "gpt-6.1-sol-fast",
  "gpt-6.1-terra",
  "gpt-6.1-terra-fast",
  "gpt-6.2-astra",
  "gpt-6.2-astra-fast",
  "gpt-6.2-sol",
  "gpt-6.2-sol-fast"
]);
const nonRetryableSharingCodes = [
  "subscription_sharing_usage_limit_exceeded",
  "subscription_sharing_workplace_individual_usage_limit_exceeded",
  "subscription_sharing_user_not_eligible",
  "subscription_sharing_unsupported_capability",
  "subscription_sharing_route_not_supported",
  "subscription_sharing_invalid_user",
  "chatpass_v2_scope_not_authorized",
  "chatpass_v2_invalid_authorization_context"
];
const RemoteModel = Struct({
  slug: String,
  display_name: String,
  visibility: String,
  supported_in_api: Boolean$1,
  context_window: Int.check(isGreaterThan(1)),
  input_modalities: ArraySchema(String),
  supported_reasoning_levels: optional(ArraySchema(Struct({ effort: String })))
});
const decodeCachedModels = decodeUnknownOption(ArraySchema(RemoteModel));
const decodeInvalidGrant = decodeUnknownOption(
  fromJsonString(Struct({ error: Literal("invalid_grant") }))
);
const decodeExpired = decodeUnknownOption(ArraySchema(String));
const expiredClients = (storage) => storage.get(expiredKey).pipe(map((value) => getOrElse(decodeExpired(value), () => [])));
const Metadata = Struct({
  clientID: String,
  scopes: optional(ArraySchema(String)),
  email: optional(String)
});
const decodeMetadata = decodeUnknownOption(
  Struct({
    ...Metadata.fields,
    models: optional(ArraySchema(RemoteModel))
  })
);
const signIn = (app, active, storage) => ({
  integrationID,
  method: {
    id: methodID,
    type: "oauth",
    label: "Sign in with ChatGPT"
  },
  authorize: () => gen(function* () {
    const storedHostID = yield* storage.get("chatgpt-agent-host-id");
    const hostID = typeof storedHostID === "string" ? storedHostID : `urn:uuid:${crypto.randomUUID()}`;
    if (typeof storedHostID !== "string") yield* storage.set("chatgpt-agent-host-id", hostID);
    const pkce = yield* promise(generatePKCE);
    const state = randomValue();
    const nonce = randomValue();
    const metadata = getOrUndefined(decodeMetadata(active()?.metadata));
    const expired = yield* expiredClients(storage);
    const reconnect = metadata && expired.includes(metadata.clientID) ? metadata : void 0;
    const savedID = reconnect?.clientID;
    const received = yield* make();
    const { createServer } = yield* promise(() => import('node:http'));
    const server = createServer((request2, response) => {
      const url = new URL(request2.url ?? "/", "http://127.0.0.1");
      if (url.pathname !== "/auth/callback") {
        response.writeHead(404).end("Not found");
        return;
      }
      const error$1 = url.searchParams.get("error_description") ?? url.searchParams.get("error");
      const authorizationCode = url.searchParams.get("code");
      if (error$1) {
        doneUnsafe(received, fail(new Error(error$1)));
        response.writeHead(400, { "Content-Type": "text/html" }).end(
          url.searchParams.get("state") === state && url.searchParams.get("error") === "access_denied" ? cancelled({ provider: "ChatGPT" }) : error(error$1, { provider: "ChatGPT" })
        );
        return;
      }
      if (!authorizationCode || url.searchParams.get("state") !== state) {
        const message = authorizationCode ? "Invalid OAuth state" : "Missing authorization code";
        doneUnsafe(received, fail(new Error(message)));
        response.writeHead(400, { "Content-Type": "text/html" }).end(error(message, { provider: "ChatGPT" }));
        return;
      }
      if (!doneUnsafe(
        received,
        succeed({
          code: authorizationCode,
          clientID: url.searchParams.get("client_id") ?? void 0,
          response
        })
      ))
        response.writeHead(409).end("OAuth callback already received");
    });
    const port = yield* listen(server);
    yield* addFinalizer(() => sync(() => server.close()));
    const redirect = `http://127.0.0.1:${port}/auth/callback`;
    return {
      mode: "auto",
      url: authorizeURL(redirect, pkce, state, nonce, savedID, hostID, reconnect),
      instructions: "Complete authorization in your browser. This window will close automatically.",
      callback: gen(function* () {
        const result = yield* _await(received);
        const respond = (error$1) => sync(
          () => result.response?.writeHead(error$1 ? 400 : 200, { "Content-Type": "text/html" }).end(
            error$1 ? error(error$1, { provider: "ChatGPT" }) : success({ provider: "ChatGPT" })
          )
        );
        return yield* gen(function* () {
          if (savedID && result.clientID && result.clientID !== savedID)
            return yield* fail$1(
              new Error("ChatGPT returned a different client than this connection. Connect again.")
            );
          const clientID = savedID ?? result.clientID;
          if (!clientID)
            return yield* fail$1(new Error("ChatGPT sign-in did not return a client ID. Connect again."));
          const tokens = yield* exchange(result.code, clientID, redirect, pkce, app);
          if (!tokens.scope?.split(" ").includes(tokenSharingScope))
            return yield* fail$1(
              new Error(
                "ChatGPT sign-in finished without token sharing. Sign in again and allow token sharing, or connect OpenAI with an API key."
              )
            );
          if (!tokens.id_token) return yield* fail$1(new Error("ChatGPT sign-in did not return an ID token."));
          const email = yield* verifyIDToken(tokens.id_token, clientID, nonce);
          const stale = yield* expiredClients(storage);
          if (stale.includes(clientID))
            yield* storage.set(
              expiredKey,
              stale.filter((id) => id !== clientID)
            );
          return credential(tokens, { clientID, email });
        }).pipe(
          tap(() => respond()),
          tapError((error) => respond(error instanceof Error ? error.message : "ChatGPT sign-in failed")),
          onInterrupt(() => sync(() => result.response?.destroy()))
        );
      }),
      submit: submit({
        state,
        callback: received,
        received: (code, params) => ({ code, clientID: params.get("client_id") ?? void 0 })
      })
    };
  }),
  refresh: (value) => refresh(value, app).pipe(
    tapError(
      (error) => gen(function* () {
        const clientID = getOrUndefined(decodeMetadata(value.metadata))?.clientID;
        if (!(error instanceof SignInExpired) || !clientID) return;
        const expired = yield* expiredClients(storage);
        if (!expired.includes(clientID)) yield* storage.set(expiredKey, [...expired, clientID]);
      })
    )
  ),
  revoke: (value) => revoke(value, app)
});
function listen(server) {
  return callback((resume) => {
    const onError = (error) => resume(fail$1(error));
    server.once("error", onError);
    server.listen(0, "127.0.0.1", () => {
      server.off("error", onError);
      const address = server.address();
      if (!address || typeof address === "string") return resume(fail$1(new Error("Missing OAuth callback port")));
      resume(succeed$1(address.port));
    });
  });
}
const ChatGPTPlugin = define({
  id: "opencode.provider.chatgpt",
  effect: fn(function* (ctx) {
    const credentials = yield* Service;
    const loading = makeUnsafe(1);
    let chatgpt;
    let source;
    const load = fn("ChatGPTPlugin.load")(function* () {
      const { connection, credential: credential2 } = yield* storedCredential(ctx, integrationID);
      chatgpt = credential2?.type === "oauth" && credential2.methodID === methodID ? credential2 : void 0;
      const previous = source;
      source = chatgpt ? connection : void 0;
      return !equals(previous, source);
    });
    yield* ctx.integration.transform((editor) => {
      editor.method.update(signIn(ctx.app, () => chatgpt, ctx.storage));
    });
    yield* forEach(
      yield* credentials.list(ID$1.make("openai")),
      (entry) => {
        const value = entry.value;
        if (value.type !== "oauth" || value.methodID !== MethodID.make("chatgpt-browser"))
          return void_;
        const metadata = getOrUndefined(decodeMetadata(value.metadata));
        if (!metadata) return void_;
        return gen(function* () {
          const saved = yield* ctx.storage.get(modelCacheKey(metadata.clientID));
          if (!isSome(decodeCachedModels(saved)) && metadata.models)
            yield* ctx.storage.set(modelCacheKey(metadata.clientID), metadata.models);
          const { models: _, ...rest } = value.metadata ?? {};
          yield* credentials.update(entry.id, {
            value: OAuth.make({ ...value, methodID, metadata: rest })
          });
        });
      },
      { discard: true }
    );
    yield* load();
    const plan = yield* track("openai-chatgpt", ctx.provider.reload());
    yield* ctx.session.hook(
      "retry",
      (event) => sync(() => {
        if (!chatgpt || !nonRetryableSharingCodes.some((code) => event.error.response?.body.includes(code))) return;
        event.decision = { retry: false };
      }),
      { providerID }
    );
    yield* ctx.session.hook(
      "model.request",
      (evt) => gen(function* () {
        if (!chatgpt) return;
        const session = yield* ctx.session.get({ sessionID: evt.sessionID }).pipe(orElseSucceed(() => void 0));
        evt.headers["session-id"] = session ? get(session) : evt.sessionID;
        evt.headers["thread-id"] = evt.sessionID;
        evt.headers["x-client-request-id"] = evt.sessionID;
      }),
      { providerID }
    );
    const configured = yield* configuredSettings(providerID);
    yield* ctx.provider.transform((providers) => {
      const item = providers.get(providerID);
      if (!item) return;
      if (!chatgpt || !source) return;
      providers.update(providerID, (provider) => {
        provider.settings = mergeOverlay(provider.settings, {
          baseURL: resource,
          transport: "http",
          compaction: { type: "summary" },
          // ChatGPT sign-in rejects uncompressed bodies over ~1 MiB and decodes zstd.
          ...configured?.baseURL === void 0 ? { encoding: provider.settings?.encoding ?? "zstd" } : {}
        });
      });
      const updated = providers.get(providerID);
      if (!updated) return;
      providers.add({
        info: updated.provider,
        models: Array.from(item.models.values()).filter((model) => (plan.current ?? fallbackModels).has(model.id)),
        sourceConnection: source
      });
    });
    yield* ctx.model.transform((models) => {
      for (const model of models.list(providerID)) {
        models.update(model.providerID, model.id, (draft) => {
          if (!chatgpt) return;
          draft.compatibility = { ...draft.compatibility, supportsEffortUpdates: false };
          draft.settings = { ...draft.settings, compaction: { type: "summary" } };
          if (is(Struct({ mode: Literal("pro") }))(draft.body?.reasoning)) {
            draft.enabled = false;
            return;
          }
          draft.cost = [];
        });
      }
    });
    yield* onSwitch(
      integrationID,
      loading.withPermit(reloadIfChanged(load(), ctx.provider.reload()))
    );
  })
});
function headers(app) {
  return { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": useragent(app) };
}
function exchange(code, clientID, redirect, pkce, app) {
  return request(tokenURL, {
    method: "POST",
    headers: headers(app),
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: clientID,
      code,
      code_verifier: pkce.verifier,
      redirect_uri: redirect,
      resource
    }).toString()
  });
}
function refresh(value, app, url = tokenURL) {
  return gen(function* () {
    const metadata = getOrUndefined(decodeMetadata(value.metadata));
    if (!metadata)
      return yield* fail$1(new Error("This ChatGPT connection has no registered client ID. Connect again."));
    const tokens = yield* request(
      url,
      {
        method: "POST",
        headers: headers(app),
        body: new URLSearchParams({
          grant_type: "refresh_token",
          client_id: metadata.clientID,
          refresh_token: value.refresh,
          resource
        }).toString()
      },
      "This ChatGPT sign-in has expired or was revoked. Connect again."
    );
    return credential(tokens, metadata);
  });
}
function revoke(value, app, url = revokeURL) {
  return gen(function* () {
    const metadata = getOrUndefined(decodeMetadata(value.metadata));
    if (!metadata) return yield* fail$1(new Error("This ChatGPT connection has no registered client ID."));
    yield* tryPromise({
      try: async (signal) => {
        const response = await fetch(url, {
          method: "POST",
          headers: headers(app),
          body: new URLSearchParams({
            token: value.refresh,
            token_type_hint: "refresh_token",
            client_id: metadata.clientID
          }).toString(),
          signal
        });
        if (!response.ok) throw new Error(`Revocation failed: ${response.status}`);
      },
      catch: (cause) => cause
    }).pipe(
      // Logout waits on this, so give up quickly; an unrevoked token just expires unused.
      timeout("5 seconds")
    );
  });
}
function verifyIDToken(token, clientID, nonce, jwksURL = new URL(`${issuer}/.well-known/jwks.json`)) {
  return tryPromise({
    try: async () => {
      const { createRemoteJWKSet, jwtVerify } = await import('../../../../../node_modules/.bun/jose@6.0.11/node_modules/jose/dist/webapi/index.mjs');
      const { payload } = await jwtVerify(token, createRemoteJWKSet(jwksURL), {
        issuer,
        audience: clientID,
        algorithms: ["RS256"],
        requiredClaims: ["exp", "nonce", "sub"]
      });
      if (typeof payload.sub !== "string" || !payload.sub.trim()) throw new Error("ID token subject is missing");
      if (payload.nonce !== nonce) throw new Error("ID token nonce does not match this sign-in attempt");
      return typeof payload.email === "string" ? payload.email : void 0;
    },
    catch: (cause) => new Error("ChatGPT sign-in returned an invalid ID token.", { cause })
  });
}
class SignInExpired extends Error {
}
function request(url, init, rejected) {
  return tryPromise({
    try: async (signal) => {
      const response = await fetch(url, { ...init, signal });
      if (response.ok) return response.json();
      if (rejected && isSome(decodeInvalidGrant(await response.text()))) throw new SignInExpired(rejected);
      throw new Error(`Request failed: ${response.status}`);
    },
    catch: (cause) => cause
  });
}
function credential(tokens, metadata) {
  return OAuth.make({
    type: "oauth",
    methodID,
    refresh: tokens.refresh_token,
    access: tokens.access_token,
    expires: Date.now() + (tokens.expires_in ?? 3600) * 1e3,
    metadata: {
      clientID: metadata.clientID,
      scopes: tokens.scope?.split(" ").filter(Boolean) ?? metadata.scopes ?? [],
      ...metadata.email ? { email: metadata.email } : {}
    }
  });
}
async function generatePKCE() {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~";
  const verifier = Array.from(crypto.getRandomValues(new Uint8Array(43)), (byte) => chars[byte % chars.length]).join("");
  const challenge = base64UrlEncode(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  return { verifier, challenge };
}
function randomValue() {
  return base64UrlEncode(crypto.getRandomValues(new Uint8Array(32)).buffer);
}
function base64UrlEncode(buffer) {
  return Buffer.from(buffer).toString("base64url");
}
function authorizeURL(redirect, pkce, state, nonce, savedID, hostID, account) {
  return `${issuer}/api/accounts/authorize?${new URLSearchParams({
    client_id: savedID ?? registrationClientID,
    ...savedID ? {} : { agent_name_hint: agentName },
    ext_agent_host_id: hostID,
    // Preselect the account being reconnected.
    ...account?.email ? { login_hint: account.email } : {},
    // Enable only for user-requested consent retries after OpenAI confirms deployment;
    // ordinary sign-ins must not force reconsent.
    // force_reconsent: "true",
    response_type: "code",
    redirect_uri: redirect,
    scope: `openid profile email offline_access resource.invoke ${tokenSharingScope}`,
    resource,
    state,
    nonce,
    code_challenge_method: "S256",
    code_challenge: pkce.challenge
  })}`;
}

export { ChatGPTPlugin, refresh, revoke, verifyIDToken };
