import * as McpOAuth from "./oauth.mjs";
import { It as OAuthError, Lt as OAuthErrorCode, wt as resourceUrlFromServerUrl, Ct as checkResourceAllowed } from '../../../../node_modules/.bun/@modelcontextprotocol_client@2.4.0/node_modules/@modelcontextprotocol/client/dist/src-CeKsbNLO.mjs';
import { b as extractWWWAuthenticateParams, d as auth, s as UnauthorizedError, T as parseErrorResponse, _ as discoverOAuthServerInfo, D as refreshAuthorization, z as IssuerMismatchError, m as discoverAuthorizationServerMetadata } from '../../../../node_modules/.bun/@modelcontextprotocol_client@2.4.0/node_modules/@modelcontextprotocol/client/dist/public-CvV4ZHkX.mjs';
import '../../../../node_modules/.bun/@modelcontextprotocol_client@2.4.0/node_modules/@modelcontextprotocol/client/dist/ajvProvider-BIwGVY6G.mjs';
import { pr as LATEST_PROTOCOL_VERSION } from '../../../../node_modules/.bun/@modelcontextprotocol_core@2.4.0/node_modules/@modelcontextprotocol/core/dist/schemas-DscsoNZN.mjs';
import { s as OAuthMetadataSchema, d as OpenIdProviderDiscoveryMetadataSchema } from '../../../../node_modules/.bun/@modelcontextprotocol_core@2.4.0/node_modules/@modelcontextprotocol/core/dist/auth-UMQCo-ad.mjs';
import { Service, expiring, OAuth } from '../credential.mjs';
import { listenLoopback, answer } from '../oauth/loopback.mjs';
import { error, cancelled } from '../oauth/page.mjs';
import { submit } from '../oauth/redirect.mjs';
import { from } from '../util/error-summary.mjs';
import { withoutDialParams } from './target.mjs';
import { gen, context, annotateLogs, logInfo, tryPromise, map, timeout, orElseSucceed, promise, fail, onError, logWarning, fnUntraced, runPromiseWith, catch as catch_, tapError, void as void_, andThen, logDebug, flatMap, runForkWith, tap, onInterrupt, sync, onErrorIf, exit, forkScoped, succeedNone } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { make, doneUnsafe, await as _await, done } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Deferred.mjs';
import { currentTimeMillis } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';
import { squash, hasInterruptsOnly } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';
import { Fetch } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/FetchHttpClient.mjs';
import { getOrElse } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { TaggedError } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Data.mjs';
import { succeed, fail as fail$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Exit.mjs';
import { decodeUnknownOption, Struct, optional, catchDecoding, String as String$1, StructWithRest, Record, Unknown, Array as ArraySchema } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { seconds } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';

const CLIENT_METADATA_URL = "https://opencode.ai/oauth/opencode/client.json";
class RefreshRejected extends TaggedError("McpOAuth.RefreshRejected") {
}
class IssuerChanged extends TaggedError("McpOAuth.IssuerChanged") {
}
const REFRESH_AHEAD = seconds(30);
const rejections = /* @__PURE__ */ new Set([
  OAuthErrorCode.InvalidGrant,
  OAuthErrorCode.InvalidClient,
  OAuthErrorCode.UnauthorizedClient
]);
const loggedFetch = (fields) => gen(function* () {
  const run = runPromiseWith(yield* context());
  const fetch = yield* Fetch;
  const send = (url, init) => fetch(url, { ...init, timeout: false });
  const request = (url, init) => {
    const grant = init?.body instanceof URLSearchParams ? init.body.get("grant_type") : void 0;
    const operation = grant === "refresh_token" ? "refresh" : grant === "authorization_code" ? "exchange" : void 0;
    const started = Date.now();
    return run(
      gen(function* () {
        if (operation) yield* logInfo("mcp oauth request started");
        const response = yield* tryPromise({ try: () => send(url, init), catch: (error) => error });
        const result = { status: response.status, durationMs: Date.now() - started };
        if (operation && !response.ok) {
          const error = yield* tryPromise(async () => parseErrorResponse(await response.clone().text())).pipe(
            orElseSucceed(() => void 0)
          );
          yield* logWarning("mcp oauth request rejected", {
            ...result,
            error: error?.code,
            message: error?.message
          });
        }
        if (operation && response.ok) {
          yield* logInfo("mcp oauth request succeeded", result);
        }
        if (!operation && (response.status === 401 || response.status === 403)) {
          yield* logWarning("mcp http authentication rejected", result);
        }
        return response;
      }).pipe(
        onError((cause) => {
          if (init?.signal?.aborted) return logDebug("mcp http request aborted");
          return logWarning("mcp http request failed", {
            errors: from(squash(cause)),
            durationMs: Date.now() - started
          });
        }),
        annotateLogs({
          ...fields,
          requestID: crypto.randomUUID(),
          origin: new URL(url).origin,
          method: init?.method ?? "GET",
          ...operation ? { operation } : {}
        })
      )
    );
  };
  return request;
});
const configuredDiscovery = async (input) => {
  if (!input.target.metadata) return void 0;
  const response = await input.fetchFn(input.target.metadata, { headers: { accept: "application/json" } });
  if (!response.ok) throw new Error(`HTTP ${response.status} trying to load OAuth authorization server metadata`);
  const body = await response.json();
  const metadata = OAuthMetadataSchema.safeParse(body).data ?? OpenIdProviderDiscoveryMetadataSchema.parse(body);
  return {
    authorizationServerUrl: metadata.issuer,
    authorizationServerMetadata: metadata,
    resourceMetadata: { resource: resourceUrlFromServerUrl(input.target.url).toString() }
  };
};
const slashOnly = (error) => error instanceof IssuerMismatchError && error.kind === "metadata" && error.received !== void 0 && error.expected !== void 0 && error.expected.replace(/\/$/, "") === error.received.replace(/\/$/, "");
const discover = (serverUrl, options) => discoverOAuthServerInfo(serverUrl, options).catch(async (error) => {
  if (!slashOnly(error)) throw error;
  const info = await discoverOAuthServerInfo(serverUrl, { ...options, skipIssuerMetadataValidation: true });
  if (info.authorizationServerMetadata?.issuer !== error.received) throw error;
  return info;
});
const discoverMetadata = (authorizationServer, fetchFn) => discoverAuthorizationServerMetadata(authorizationServer, { fetchFn }).catch(async (error) => {
  if (!slashOnly(error)) throw error;
  const metadata = await discoverAuthorizationServerMetadata(authorizationServer, {
    fetchFn,
    skipIssuerValidation: true
  });
  if (metadata?.issuer !== error.received) throw error;
  return metadata;
});
const provider = (options) => {
  const oauth = options.target.config.oauth || void 0;
  const client = oauth?.client_id ? { client_id: oauth.client_id, client_secret: oauth.client_secret } : void 0;
  const redirect = options.redirect;
  let discovery = options.discovery;
  return {
    get redirectUrl() {
      return redirect.url();
    },
    discoveryState: async () => discovery,
    saveDiscoveryState: (state) => {
      discovery = state;
    },
    validateResourceURL: async (_serverUrl, resource) => selectResource(options.target, resource),
    ...options.clientMetadataUrl ? { clientMetadataUrl: options.clientMetadataUrl } : {},
    state: () => redirect.state,
    clientMetadata: {
      redirect_uris: redirect.registered,
      client_name: "opencode",
      client_uri: "https://opencode.ai",
      logo_uri: "https://opencode.ai/web-app-manifest-512x512.png",
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: client?.client_secret ? "client_secret_post" : "none",
      ...oauth?.scope ? { scope: oauth.scope } : {}
    },
    clientInformation: async () => client ?? await options.store.clientInformation(),
    saveClientInformation: (info) => options.store.saveClientInformation(info),
    tokens: () => options.store.tokens(),
    saveTokens: (tokens) => options.store.saveTokens(tokens),
    redirectToAuthorization: (url) => {
      if (url.protocol !== "http:" && url.protocol !== "https:")
        throw new Error(
          `MCP server "${options.target.config.url}" returned a ${url.protocol} authorization URL; only http and https are supported`
        );
      if (url.hostname === "accounts.google.com" && !url.searchParams.has("access_type"))
        url.searchParams.set("access_type", "offline");
      return redirect.open(url);
    },
    saveCodeVerifier: (verifier) => options.store.saveCodeVerifier(verifier),
    codeVerifier: async () => {
      const verifier = await options.store.codeVerifier();
      if (!verifier) throw new Error("Missing PKCE code verifier for MCP OAuth flow");
      return verifier;
    }
  };
};
const selectResource = (target, resource) => {
  const identity = new URL(target.url);
  identity.hash = "";
  if (!resource) return identity;
  if (!checkResourceAllowed({ requestedResource: identity, configuredResource: resource }))
    throw new Error(`Protected resource ${resource} does not cover ${identity}`);
  return withoutDialParams(new URL(resource), identity);
};
const memoryStore = () => {
  let tokens;
  let client;
  let verifier;
  return {
    tokens: async () => tokens,
    saveTokens: async (value) => {
      tokens = value;
    },
    clientInformation: async () => client,
    saveClientInformation: async (value) => {
      client = value;
    },
    codeVerifier: async () => verifier,
    saveCodeVerifier: async (value) => {
      verifier = value;
    }
  };
};
const Discovery = Struct({ authorizationServer: String$1, resource: String$1 });
const Client = StructWithRest(
  Struct({
    client_id: String$1,
    client_secret: optional(String$1),
    redirect_uris: optional(ArraySchema(String$1))
  }),
  [Record(String$1, Unknown)]
);
const lenient = (schema) => optional(schema.pipe(catchDecoding(() => succeedNone)));
const Metadata = Struct({
  scope: lenient(String$1),
  issuer: lenient(String$1),
  discovery: lenient(Discovery),
  client: lenient(Client)
});
const decodeMetadata = decodeUnknownOption(Metadata);
const metadataOf = (credential) => getOrElse(decodeMetadata(credential.metadata ?? {}), () => ({}));
const clientFromCredential = (credential) => metadataOf(credential).client;
const coversRedirects = (client, registered) => client.redirect_uris === void 0 || registered.every((uri) => client.redirect_uris?.includes(uri));
const registeredPort = (client, path) => {
  const uri = (client?.redirect_uris ?? []).flatMap((value) => URL.parse(value) ?? []).find((url) => url.hostname === "127.0.0.1" && url.pathname === path && url.port);
  return uri ? Number(uri.port) : void 0;
};
const toCredential = (input) => OAuth.make({
  type: "oauth",
  methodID: input.methodID,
  access: input.tokens.access_token,
  refresh: input.tokens.refresh_token ?? "",
  // 0 means the server gave no lifetime, so the token is only refreshed after a 401.
  expires: input.tokens.expires_in ? input.now + input.tokens.expires_in * 1e3 : 0,
  metadata: {
    serverUrl: input.serverUrl,
    tokenType: input.tokens.token_type,
    ...input.tokens.scope ?? input.scope ? { scope: input.tokens.scope ?? input.scope } : {},
    ...input.tokens.issuer ? { issuer: input.tokens.issuer } : {},
    ...input.discovery ? { discovery: input.discovery } : {},
    ...input.client ? { client: input.client } : {}
  }
});
const connectProvider = fnUntraced(function* (input) {
  const found = input.credential;
  if (found?.value.type !== "oauth") return { token: async () => void 0 };
  const id = found.id;
  const credentials = yield* Service;
  const fetchFn = yield* loggedFetch({ server: input.server });
  const run = runPromiseWith(yield* context());
  const read = credentials.get(id).pipe(map((row) => row?.value.type === "oauth" ? row.value : void 0));
  const refresh = (stale, resourceMetadataUrl) => credentials.refresh(id, {
    stale,
    refresh: (current) => exchange({ target: input.target, fetchFn, current, resourceMetadataUrl }).pipe(
      tapError(
        (error) => error instanceof RefreshRejected ? logWarning("mcp oauth credential invalidated", { credentialID: id, reason: error.message }).pipe(
          andThen(credentials.remove(id))
        ) : void_
      )
    )
  });
  const due = (current, now) => expiring(current, now, REFRESH_AHEAD);
  const refused = () => new UnauthorizedError(`MCP server "${input.target.config.url}" requires user authorization`);
  let presented;
  return {
    token: () => run(
      gen(function* () {
        const current = yield* read;
        const ahead = current?.refresh && metadataOf(current).discovery && due(current, yield* currentTimeMillis);
        const value = ahead ? yield* refresh(due).pipe(orElseSucceed(() => current)) : current;
        presented = value?.access;
        return presented;
      })
    ),
    onUnauthorized: (context) => run(
      gen(function* () {
        const rejected = presented;
        if (!(yield* read)?.refresh) return yield* fail(refused());
        const value = yield* refresh(
          (current) => current.access === rejected,
          extractWWWAuthenticateParams(context.response).resourceMetadataUrl
        ).pipe(
          catch_(
            (error) => error instanceof RefreshRejected || error instanceof IssuerChanged ? fail(refused()) : (
              // Not a lost login: keep the credential and fail this attempt so the next one tries again. An OAuth
              // error names only its code: its description can quote the server's whole response.
              fail(
                new OAuthError(
                  OAuthErrorCode.TemporarilyUnavailable,
                  `Could not refresh the OAuth token: ${error instanceof OAuthError ? error.code : error instanceof Error ? error.message : String(error)}`
                )
              )
            )
          )
        );
        if (!value) return yield* fail(refused());
      })
    )
  };
});
const exchange = (input) => tryPromise({
  try: async (signal) => {
    const fetchFn = async (url, init) => {
      const response = await input.fetchFn(url, { ...init, signal });
      if (init?.method === "POST" && (response.status === 429 || response.status >= 500))
        throw new Error(`HTTP ${response.status}`);
      return response;
    };
    const oauth = input.target.config.oauth || void 0;
    const metadata = metadataOf(input.current);
    const client = oauth?.client_id ? { client_id: oauth.client_id, client_secret: oauth.client_secret } : metadata.client;
    if (!client) throw new RefreshRejected({ message: "no OAuth client information" });
    const saved = metadata.discovery;
    const configured = await configuredDiscovery({ target: input.target, fetchFn });
    const server = configured ?? (saved ? {
      authorizationServerUrl: saved.authorizationServer,
      authorizationServerMetadata: await discoverMetadata(saved.authorizationServer, fetchFn),
      resourceMetadata: void 0
    } : await discover(input.target.url, { resourceMetadataUrl: input.resourceMetadataUrl, fetchFn }));
    const found = server.authorizationServerMetadata?.issuer ?? server.authorizationServerUrl;
    const issuer = metadata.issuer;
    if (issuer !== void 0 && found.replace(/\/$/, "") !== issuer.replace(/\/$/, ""))
      throw new IssuerChanged({ message: `issued by ${issuer}, but discovery names ${found}` });
    const resource = saved?.resource ?? selectResource(input.target, server.resourceMetadata?.resource).toString();
    const scope = metadata.scope ?? oauth?.scope;
    const tokens = await refreshAuthorization(server.authorizationServerUrl, {
      metadata: server.authorizationServerMetadata,
      clientInformation: client,
      refreshToken: input.current.refresh,
      scope,
      resource,
      fetchFn
    });
    return {
      methodID: input.current.methodID,
      serverUrl: input.target.config.url,
      tokens: {
        refresh_token: input.current.refresh,
        ...tokens,
        issuer: found
      },
      client: metadata.client,
      scope,
      // A configured metadata URL is read on every refresh, so changing it applies at once.
      discovery: configured ? void 0 : { authorizationServer: server.authorizationServerUrl, resource }
    };
  },
  catch: (error) => error instanceof RefreshRejected || error instanceof IssuerChanged ? error : error instanceof OAuthError && rejections.has(error.code) ? new RefreshRejected({ message: error.message }) : error
}).pipe(flatMap((fields) => map(currentTimeMillis, (now) => toCredential({ ...fields, now }))));
const authorize = (input) => gen(function* () {
  const fields = { server: input.name, methodID: input.methodID, oauthAttemptID: crypto.randomUUID() };
  const context$1 = yield* context();
  const run = runPromiseWith(context$1);
  const runFork = runForkWith(context$1);
  const credentials = yield* Service;
  const fetchFn = yield* loggedFetch({ server: input.name }).pipe(annotateLogs(fields));
  yield* logInfo("mcp oauth authorization started", fields);
  const oauth = input.target.config.oauth || void 0;
  const store = memoryStore();
  const previous = (yield* credentials.list(input.integrationID)).at(-1)?.value;
  const registeredClient = previous?.type === "oauth" ? clientFromCredential(previous) : void 0;
  const code = yield* make();
  const redirect = input.target.redirect;
  const redirectPath = redirect?.pathname ?? "/callback";
  const state = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");
  const handler = (request, response) => {
    const url = new URL(request.url ?? "/", "http://127.0.0.1");
    if (url.pathname !== redirectPath) {
      response.writeHead(404).end("Not found");
      return;
    }
    const fail = (reason, failure) => {
      runFork(logWarning("mcp oauth callback rejected", { ...fields, reason: failure }));
      doneUnsafe(code, fail$1(new Error(reason)));
      response.writeHead(400, { "Content-Type": "text/html" }).end(
        failure === "authorization_error" && url.searchParams.get("state") === state && url.searchParams.get("error") === "access_denied" ? cancelled({ provider: input.name }) : error(reason, { provider: input.name })
      );
    };
    const error$1 = url.searchParams.get("error_description") ?? url.searchParams.get("error");
    if (error$1) return fail(error$1, "authorization_error");
    const returned = url.searchParams.get("state");
    const value = url.searchParams.get("code");
    if (returned === null && !value) {
      response.writeHead(400, { "Content-Type": "text/html" }).end(error("Missing authorization code", { provider: input.name }));
      return;
    }
    if (returned !== state) return fail("OAuth state mismatch", "state_mismatch");
    if (!value) return fail("Missing authorization code", "missing_code");
    if (!doneUnsafe(
      code,
      succeed({
        code: value,
        iss: url.searchParams.get("iss") ?? void 0,
        host: request.headers.host,
        response
      })
    ))
      response.writeHead(409).end("OAuth callback already received");
  };
  const redirectPort = Number(redirect?.port) || void 0;
  const pinned = oauth?.callback_port ?? redirectPort;
  const reusable = pinned === void 0 ? registeredPort(registeredClient, redirectPath) : void 0;
  const { port } = yield* listenLoopback({
    port: pinned ?? reusable ?? 0,
    fallbackPort: pinned === void 0 && reusable !== void 0 ? 0 : void 0,
    handler
  });
  const challenge = yield* tryPromise(
    (signal) => fetchFn(input.target.url, {
      method: "POST",
      headers: {
        ...input.target.config.headers,
        "content-type": "application/json",
        accept: "application/json, text/event-stream"
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 0,
        method: "initialize",
        params: { protocolVersion: LATEST_PROTOCOL_VERSION, capabilities: {}, clientInfo: { name: "opencode" } }
      }),
      signal
    })
  ).pipe(
    map((response) => extractWWWAuthenticateParams(response)),
    timeout("5 seconds"),
    orElseSucceed(() => ({ resourceMetadataUrl: void 0, scope: void 0 }))
  );
  const resourceMetadataUrl = challenge.resourceMetadataUrl;
  const discovery = yield* tryPromise({
    try: async () => await configuredDiscovery({ target: input.target, fetchFn }) ?? discover(input.target.url, { resourceMetadataUrl, fetchFn }),
    catch: (error) => error instanceof Error ? error : new Error(String(error))
  });
  const cimd = !oauth?.client_id && !oauth?.redirect_uri && discovery.authorizationServerMetadata?.client_id_metadata_document_supported === true && (discovery.authorizationServerMetadata.token_endpoint_auth_methods_supported?.includes("none") ?? false);
  yield* logInfo("mcp oauth client registration selected", {
    ...fields,
    registration: oauth?.client_id ? "static" : cimd ? "cimd" : "dcr"
  });
  const loopback = (host) => `http://${host}:${port}${redirectPath}`;
  const registered = oauth?.redirect_uri ? [oauth.redirect_uri] : [loopback("127.0.0.1"), loopback("localhost")];
  if (registeredClient && coversRedirects(registeredClient, registered))
    yield* promise(() => store.saveClientInformation(registeredClient));
  let reached = "127.0.0.1";
  let authorizationUrl;
  const oauthProvider = provider({
    target: input.target,
    store,
    clientMetadataUrl: cimd ? CLIENT_METADATA_URL : void 0,
    discovery: { ...discovery, resourceMetadataUrl: resourceMetadataUrl?.toString() },
    redirect: {
      url: () => oauth?.redirect_uri ?? loopback(reached),
      registered,
      state,
      open: (url) => {
        authorizationUrl = url;
        return run(logInfo("mcp oauth awaiting authorization", fields));
      }
    }
  });
  const finalize = gen(function* () {
    const tokens = yield* promise(() => store.tokens());
    if (!tokens) return yield* fail(new Error(`MCP server "${input.name}" did not return OAuth tokens`));
    const client = yield* promise(() => store.clientInformation());
    yield* logInfo("mcp oauth authorization completed", {
      ...fields,
      hasRefreshToken: Boolean(tokens.refresh_token),
      expiresIn: tokens.expires_in
    });
    return toCredential({
      methodID: input.methodID,
      serverUrl: input.target.config.url,
      tokens,
      client,
      now: yield* currentTimeMillis,
      scope: authorizationUrl?.searchParams.get("scope") ?? void 0,
      discovery: input.target.metadata ? void 0 : {
        authorizationServer: discovery.authorizationServerUrl,
        resource: selectResource(input.target, discovery.resourceMetadata?.resource).toString()
      }
    });
  });
  yield* tryPromise({
    try: () => auth(oauthProvider, { serverUrl: input.target.url, scope: oauth?.scope ?? challenge.scope, fetchFn }),
    catch: (error) => error instanceof Error ? error : new Error(String(error))
  });
  if (!authorizationUrl)
    return yield* fail(new Error(`MCP server "${input.name}" did not provide an authorization URL`));
  const completed = yield* make();
  yield* _await(code).pipe(
    flatMap((value) => {
      if (value.host === `localhost:${port}`) reached = "localhost";
      const respond = (error) => answer(value.response, input.name, error);
      return tryPromise({
        try: () => auth(oauthProvider, {
          serverUrl: input.target.url,
          authorizationCode: value.code,
          iss: value.iss,
          scope: oauth?.scope ?? challenge.scope,
          fetchFn
        }),
        catch: (error) => error instanceof Error ? error : new Error(String(error))
      }).pipe(
        flatMap(() => finalize),
        tap(() => respond()),
        tapError((error) => respond(error.message)),
        onInterrupt(() => sync(() => value.response?.destroy()))
      );
    }),
    onErrorIf(
      (cause) => !hasInterruptsOnly(cause),
      (cause) => logWarning("mcp oauth authorization failed", { errors: from(squash(cause)) })
    ),
    annotateLogs(fields),
    exit,
    flatMap((exit) => done(completed, exit)),
    forkScoped({ startImmediately: true })
  );
  return {
    url: authorizationUrl.toString(),
    instructions: `Authorize ${input.name} in your browser. This window will close automatically.`,
    mode: "auto",
    callback: _await(completed),
    // A pasted URL is held to the same checks as the browser's redirect, but a wrong paste keeps the login waiting.
    submit: (pasted) => submit({
      state,
      callback: code,
      // The host tells which registered redirect the server sent the browser to, as in the callback above.
      received: (value, params, url) => ({ code: value, iss: params.get("iss") ?? void 0, host: url.host })
    })(pasted).pipe(tap(() => logInfo("mcp oauth redirect pasted", fields)))
  };
}).pipe(
  onError(
    (cause) => logWarning("mcp oauth authorization setup failed", {
      server: input.name,
      methodID: input.methodID,
      errors: from(squash(cause))
    })
  )
);

export { CLIENT_METADATA_URL, oauth as McpOAuth, authorize, clientFromCredential, connectProvider, loggedFetch };
