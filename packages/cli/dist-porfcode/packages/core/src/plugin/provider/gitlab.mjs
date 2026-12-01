import os__default from 'os';
import { useragent } from '../../app.mjs';
import { define } from '../../../../plugin/src/effect/plugin.mjs';
import { Fields } from '../../../../schema/src/form.mjs';
import { OAuth } from '../../credential.mjs';
import { ID as ID$1, MethodID } from '../../integration.mjs';
import { key } from '../../integration/connection.mjs';
import { Info, ID as ID$2 } from '../../model.mjs';
import { pkce, listenLoopback, answer } from '../../oauth/loopback.mjs';
import { cancelled, error } from '../../oauth/page.mjs';
import { submit } from '../../oauth/redirect.mjs';
import { ID, Service } from '../../provider.mjs';
import { credentialSettings, metadataSettings } from './credential-settings.mjs';
import { reloadIfChanged, onSwitch } from './refresh.mjs';
import { Struct, NonEmptyString, optional, Number as Number$1, decodeUnknownOption, fromJsonString, String } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, orElseSucceed, tryPromise, timeout, catch as catch_, logWarning, as, gen, fail, flatMap, tap, tapError, onInterrupt, sync, void as void_, forkScoped, promise, mapError, map, onExit } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { HttpClient } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClient.mjs';
import { equals } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Equal.mjs';
import { make, doneUnsafe, await as _await, makeUnsafe as makeUnsafe$1 } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Deferred.mjs';
import { fail as fail$1, succeed, isSuccess, isFailure } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Exit.mjs';
import { post, bodyUrlParams } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientRequest.mjs';
import { aisdk } from '../../aisdk-native.mjs';
import { makeUnsafe } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Semaphore.mjs';
import { getOrUndefined } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { schemaBodyJson } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpIncomingMessage.mjs';
import { currentTimeMillis } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';

const providerID = ID.gitlab;
const integrationID = ID$1.make("gitlab");
const methodID = MethodID.make("pkce");
const bundledClientID = "fd180700a8f9c5d5557aca231632dd0611a1135a3bb510a741d5a988a3394fa7";
const legacyClientID = "1d89f9fdb23ee96d4e603201f6861dab6e143c5c3c00469a018a2d94bdc03d4e";
const gitlabComHost = "gitlab.com";
const oauthScope = "api";
const callbackHost = "127.0.0.1";
const callbackPort = 8080;
const redirectURI = `http://${callbackHost}:${callbackPort}/callback`;
const Token = Struct({
  access_token: NonEmptyString,
  refresh_token: NonEmptyString,
  expires_in: optional(Number$1)
});
const decodeError = decodeUnknownOption(
  fromJsonString(
    Struct({ error: optional(String), error_description: optional(String) })
  )
);
const discoveryTimeout = "10 seconds";
const refreshing = /* @__PURE__ */ new Map();
const refreshRetention = 6e4;
const GitLabPlugin = define({
  id: "opencode.provider.gitlab",
  effect: fn(function* (ctx) {
    const providers = yield* Service;
    const http = yield* HttpClient;
    const loading = makeUnsafe(1);
    const loaded = {};
    const load = fn("GitLabPlugin.load")(function* () {
      const connection = yield* ctx.integration.connection.active(integrationID);
      const stored = connection?.type === "credential" ? connection : void 0;
      const credential2 = stored ? yield* ctx.integration.connection.resolve(stored).pipe(orElseSucceed(() => void 0)) : void 0;
      if (!stored || !credential2 || credential2.type === "external") {
        const changed2 = loaded.models !== void 0 || loaded.connection !== void 0;
        loaded.models = void 0;
        loaded.connection = void 0;
        return changed2;
      }
      const provider = yield* providers.get(providerID);
      const instanceUrl = credential2.type === "oauth" && typeof credential2.metadata?.instanceUrl === "string" ? credential2.metadata.instanceUrl : typeof provider?.settings?.instanceUrl === "string" ? provider.settings.instanceUrl : resolveDefaultInstanceUrl();
      const headers = credential2.type === "oauth" ? { Authorization: `Bearer ${credential2.access}` } : { "PRIVATE-TOKEN": credential2.key };
      const remote = yield* tryPromise({
        try: async (signal) => {
          const { discoverWorkflowModels } = await import('../../../../../node_modules/.bun/gitlab-ai-provider@6.24.0_d6bacfe47322fc58/node_modules/gitlab-ai-provider/dist/index.mjs');
          return discoverWorkflowModels(
            {
              instanceUrl,
              getHeaders: () => headers,
              fetch: Object.assign(
                (input, init) => fetch(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, signal]) : signal }),
                { preconnect: fetch.preconnect }
              )
            },
            { workingDirectory: ctx.location.directory, cacheKey: stored.id }
          );
        },
        catch: (cause) => cause
      }).pipe(
        // Discovered models are tied to this connection, so an unresponsive host would
        // otherwise keep the provider hidden and hold the permit for later switches.
        timeout(discoveryTimeout),
        catch_(
          (cause) => logWarning("failed to discover GitLab workflow models", { cause }).pipe(as(void 0))
        )
      );
      if (key(connection) !== key(yield* ctx.integration.connection.active(integrationID)))
        return false;
      const changed = !equals(remote?.models, loaded.models) || !equals(connection, loaded.connection);
      loaded.models = remote?.models;
      loaded.connection = connection;
      return changed;
    });
    yield* ctx.integration.transform((editor) => {
      editor.method.update({
        integrationID,
        method: {
          id: methodID,
          type: "oauth",
          label: "Login with GitLab (OAuth)",
          form: Fields.make([
            {
              type: "string",
              key: "instanceUrl",
              title: "GitLab instance URL",
              description: "Leave the default to use gitlab.com, or enter your self-managed GitLab URL.",
              placeholder: resolveDefaultInstanceUrl(),
              default: resolveDefaultInstanceUrl(),
              pattern: "^https?://\\S+$"
            }
          ])
        },
        label: (value) => new URL(credentialInstanceUrl(value.metadata)).host,
        refresh: (value) => {
          const instanceUrl = credentialInstanceUrl(value.metadata);
          const clientID = credentialClientID(value.metadata);
          return singleFlight(
            `${instanceUrl}\0${value.refresh}`,
            exchange(
              http,
              instanceUrl,
              clientID,
              { grant_type: "refresh_token", refresh_token: value.refresh, redirect_uri: redirectURI },
              describeRefreshFailure
            ).pipe(flatMap((tokens) => credential(instanceUrl, clientID, tokens)))
          );
        },
        // Revoking the refresh token also revokes the access tokens issued with it.
        revoke: (value) => http.execute(
          post(`${credentialInstanceUrl(value.metadata)}/oauth/revoke`).pipe(
            bodyUrlParams({
              token: value.refresh,
              token_type_hint: "refresh_token",
              client_id: credentialClientID(value.metadata)
            })
          )
        ).pipe(
          flatMap(
            (response) => response.status >= 200 && response.status < 300 ? void_ : fail(new Error(`GitLab revocation failed: HTTP ${response.status}`))
          ),
          // Removal waits on this, so give up quickly; an unrevoked token just expires unused.
          timeout("5 seconds")
        ),
        authorize: (answer$1) => gen(function* () {
          const override = process.env.GITLAB_OAUTH_CLIENT_ID?.trim();
          const clientID = override || bundledClientID;
          const url = new URL(
            (typeof answer$1.instanceUrl === "string" ? answer$1.instanceUrl.trim() : "") || resolveDefaultInstanceUrl()
          );
          const instanceUrl = `${url.origin}${url.pathname.replace(/\/+$/, "")}`;
          if (!override && url.host !== gitlabComHost)
            return yield* fail(
              new Error(
                `The bundled GitLab OAuth application only exists on ${gitlabComHost}. To sign in to ${url.host}, register an OAuth application there with redirect URI ${redirectURI} and the \`${oauthScope}\` scope (not marked "Confidential"), then set GITLAB_OAUTH_CLIENT_ID to its application ID.`
              )
            );
          const { verifier, challenge } = yield* pkce();
          const state = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");
          const callback = yield* make();
          yield* listenLoopback({
            port: callbackPort,
            host: callbackHost,
            // GitLab matches redirect_uri exactly, so the port cannot be ephemeral.
            inUse: (port) => `GitLab login needs local port ${port}, but it is already in use. Stop the process using that port and try again.`,
            closeConnections: true,
            handler: (request, response) => {
              const url2 = new URL(request.url ?? "/", `http://${callbackHost}`);
              if (request.method !== "GET" || url2.pathname !== "/callback") {
                response.writeHead(404).end();
                return;
              }
              const error$1 = callbackError(url2.searchParams, state);
              if (error$1) {
                response.writeHead(400, { "Content-Type": "text/html" }).end(
                  url2.searchParams.get("state") === state && url2.searchParams.get("error") === "access_denied" ? cancelled({ provider: "GitLab" }) : error(error$1, { provider: "GitLab" })
                );
                doneUnsafe(callback, fail$1(new Error(error$1)));
                return;
              }
              if (!doneUnsafe(callback, succeed({ code: url2.searchParams.get("code") ?? "", response })))
                response.writeHead(409).end("OAuth callback already received");
            }
          });
          return {
            mode: "auto",
            url: `${instanceUrl}/oauth/authorize?${new URLSearchParams({
              client_id: clientID,
              redirect_uri: redirectURI,
              response_type: "code",
              state,
              scope: oauthScope,
              code_challenge: challenge,
              code_challenge_method: "S256"
            }).toString()}`,
            instructions: "Complete authorization in your browser. This window will close automatically.",
            callback: gen(function* () {
              const request = yield* _await(callback);
              const respond = (error) => answer(request.response, "GitLab", error);
              return yield* exchange(
                http,
                instanceUrl,
                clientID,
                {
                  grant_type: "authorization_code",
                  code: request.code,
                  redirect_uri: redirectURI,
                  code_verifier: verifier
                },
                describeGrantFailure
              ).pipe(
                flatMap((tokens) => credential(instanceUrl, clientID, tokens)),
                tap(() => respond()),
                tapError((error) => respond(error.message)),
                // Bun's server.closeAllConnections() leaves an unanswered callback response pending.
                onInterrupt(() => sync(() => request.response?.destroy()))
              );
            }),
            submit: submit({ state, callback, received: (code) => ({ code }) })
          };
        })
      });
    });
    const login = yield* credentialSettings(
      ctx,
      integrationID,
      (value) => value.type === "oauth" ? metadataSettings(value.metadata, ["instanceUrl"]) : {}
    );
    yield* ctx.provider.transform((editor) => {
      if (login.settings.instanceUrl && editor.get(providerID))
        editor.update(providerID, (provider) => {
          provider.settings = { ...provider.settings, ...login.settings };
        });
      const item = editor.get(providerID);
      if (!item || !loaded.models?.length) return;
      editor.add({
        info: item.provider,
        sourceConnection: loaded.connection,
        models: [
          ...item.models.values(),
          ...loaded.models.filter((model) => !item.models.has(model.id)).map((model) => ({
            ...Info.default(providerID, ID$2.make(model.id)),
            name: `Agent Platform (${model.name})`,
            package: aisdk("gitlab-ai-provider"),
            settings: { workflowRef: model.ref },
            capabilities: { tools: true, input: ["text", "image", "pdf"], output: ["text"] },
            limit: { context: model.context, output: model.output }
          }))
        ]
      });
    });
    const refresh = loading.withPermit(reloadIfChanged(load(), ctx.provider.reload()));
    yield* onSwitch(integrationID, refresh);
    yield* refresh.pipe(forkScoped);
    yield* ctx.aisdk.hook(
      "sdk",
      fn(function* (evt) {
        if (evt.package !== "gitlab-ai-provider") return;
        const mod = yield* promise(() => import('../../../../../node_modules/.bun/gitlab-ai-provider@6.24.0_d6bacfe47322fc58/node_modules/gitlab-ai-provider/dist/index.mjs'));
        evt.sdk = mod.createGitLab({
          ...evt.options,
          instanceUrl: typeof evt.options.instanceUrl === "string" ? evt.options.instanceUrl : process.env.GITLAB_INSTANCE_URL ?? "https://gitlab.com",
          apiKey: typeof evt.options.apiKey === "string" ? evt.options.apiKey : process.env.GITLAB_TOKEN,
          aiGatewayHeaders: {
            "User-Agent": `${useragent(ctx.app)} gitlab-ai-provider/${mod.VERSION} (${os__default.platform()} ${os__default.release()}; ${os__default.arch()})`,
            "anthropic-beta": "context-1m-2025-08-07",
            ...evt.options.aiGatewayHeaders
          },
          featureFlags: {
            duo_agent_platform_agentic_chat: true,
            duo_agent_platform: true,
            ...evt.options.featureFlags
          }
        });
      })
    );
    yield* ctx.aisdk.hook(
      "language",
      fn(function* (evt) {
        const featureFlags = typeof evt.options.featureFlags === "object" && evt.options.featureFlags ? evt.options.featureFlags : {};
        const id = evt.model.modelID ?? evt.model.id;
        if (id.startsWith("duo-workflow-")) {
          const gitlab = yield* promise(() => import('../../../../../node_modules/.bun/gitlab-ai-provider@6.24.0_d6bacfe47322fc58/node_modules/gitlab-ai-provider/dist/index.mjs'));
          const workflowRef = typeof evt.model.settings?.workflowRef === "string" ? evt.model.settings.workflowRef : void 0;
          const workflowDefinition = typeof evt.model.settings?.workflowDefinition === "string" ? evt.model.settings.workflowDefinition : void 0;
          const language = evt.sdk.workflowChat(gitlab.isWorkflowModel(id) ? id : "duo-workflow", {
            featureFlags,
            workflowDefinition
          });
          if (workflowRef) language.selectedModelRef = workflowRef;
          evt.language = language;
          return;
        }
        evt.language = evt.sdk.agenticChat(id, {
          aiGatewayHeaders: evt.options.aiGatewayHeaders,
          featureFlags
        });
      }),
      { providerID: ID.gitlab }
    );
  })
});
function resolveDefaultInstanceUrl() {
  return process.env.GITLAB_INSTANCE_URL ?? "https://gitlab.com";
}
function credentialInstanceUrl(metadata) {
  const value = metadata?.instanceUrl;
  return typeof value === "string" && value ? value : resolveDefaultInstanceUrl();
}
function credentialClientID(metadata) {
  return (typeof metadata?.clientID === "string" ? metadata.clientID : void 0) || process.env.GITLAB_OAUTH_CLIENT_ID?.trim() || legacyClientID;
}
function describeClient(clientID) {
  const source = clientID === bundledClientID ? "bundled default" : clientID === legacyClientID ? "opencode-gitlab-auth application" : "from GITLAB_OAUTH_CLIENT_ID";
  return `client_id used: ${clientID.slice(0, 12)}... (${source})`;
}
function describeGrantFailure(detail, clientID) {
  const custom = clientID !== bundledClientID;
  const hints = [
    "the authorization code was already used, or came from an older login attempt. Codes are single-use and bound to one PKCE verifier, so a stale browser tab or a reloaded callback page fails here. Start a completely fresh login.",
    `redirect_uri sent: ${redirectURI} — the application must register this exactly`,
    describeClient(clientID)
  ];
  if (custom) {
    hints.push(
      'confirm that application registers the redirect URI above, grants the `api` scope, and is NOT marked "Confidential" (PKCE requires a public client). Unset GITLAB_OAUTH_CLIENT_ID to fall back to the bundled application.'
    );
  }
  return `${detail}

Likely causes:
- ${hints.join("\n- ")}`;
}
function describeRefreshFailure(detail, clientID) {
  return `${detail}

The GitLab refresh token was revoked, expired, or issued to a different OAuth application (${describeClient(clientID)}). Sign in to GitLab again.`;
}
function exchange(http, instanceUrl, clientID, body, describe) {
  return gen(function* () {
    const response = yield* http.execute(
      post(`${instanceUrl}/oauth/token`).pipe(
        bodyUrlParams({ ...body, client_id: clientID })
      )
    ).pipe(mapError(() => new Error("GitLab token exchange request failed")));
    if (response.status < 200 || response.status >= 300) {
      const parsed = getOrUndefined(decodeError(yield* response.text.pipe(orElseSucceed(() => ""))));
      const detail = parsed?.error_description || parsed?.error || `HTTP ${response.status}`;
      const rejected = parsed?.error === "invalid_grant" || parsed?.error === "invalid_client";
      return yield* fail(new Error(rejected ? describe(detail, clientID) : detail));
    }
    return yield* schemaBodyJson(Token)(response).pipe(
      mapError(() => new Error("Invalid GitLab token response"))
    );
  });
}
function credential(instanceUrl, clientID, tokens) {
  return map(
    currentTimeMillis,
    (now) => OAuth.make({
      type: "oauth",
      methodID,
      access: tokens.access_token,
      refresh: tokens.refresh_token,
      expires: now + (tokens.expires_in ?? 7200) * 1e3,
      metadata: { instanceUrl, clientID }
    })
  );
}
function singleFlight(key, effect) {
  return gen(function* () {
    const now = yield* currentTimeMillis;
    refreshing.forEach((entry, entryKey) => {
      if (entry.until < now) refreshing.delete(entryKey);
    });
    const existing = refreshing.get(key);
    if (existing) return yield* _await(existing.attempt);
    const attempt = makeUnsafe$1();
    refreshing.set(key, { attempt, until: Number.POSITIVE_INFINITY });
    return yield* effect.pipe(
      onExit(
        (exit) => map(currentTimeMillis, (settledAt) => {
          if (isSuccess(exit)) refreshing.set(key, { attempt, until: settledAt + refreshRetention });
          if (isFailure(exit)) refreshing.delete(key);
          doneUnsafe(attempt, exit);
        })
      )
    );
  });
}
function callbackError(params, state) {
  if (params.get("state") !== state) return "Invalid OAuth state";
  if (params.has("error")) return params.get("error_description") || params.get("error") || "Authorization denied";
  return params.get("code")?.trim() ? void 0 : "Missing authorization code";
}

export { GitLabPlugin };
