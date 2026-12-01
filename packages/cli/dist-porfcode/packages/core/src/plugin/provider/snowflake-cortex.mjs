import { define } from '../../../../plugin/src/effect/plugin.mjs';
import { Fields } from '../../../../schema/src/form.mjs';
import { useragent } from '../../app.mjs';
import { Service, OAuth } from '../../credential.mjs';
import { ID as ID$1, MethodID, Service as Service$1 } from '../../integration.mjs';
import { pkce, listenLoopback } from '../../oauth/loopback.mjs';
import { success, cancelled, error } from '../../oauth/page.mjs';
import { submit } from '../../oauth/redirect.mjs';
import { ID } from '../../provider.mjs';
import { configuredSettings } from './configured.mjs';
import { onSwitch, reloadIfChanged } from './refresh.mjs';
import { Struct, NonEmptyString, optional, Number, String as String$1, decodeUnknownOption, fromJsonString, Unknown } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, gen, fail, succeed as succeed$1, sync, promise, orDie } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { HttpClient } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClient.mjs';
import { post, setHeaders, bodyUrlParams } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientRequest.mjs';
import { schemaBodyJson } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpIncomingMessage.mjs';
import { currentTimeMillis } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';
import { make, doneUnsafe, await as _await } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Deferred.mjs';
import { fail as fail$1, succeed } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Exit.mjs';
import { getOrUndefined } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const providerID = ID.make("snowflake-cortex");
const integrationID = ID$1.make(providerID);
const methodID = MethodID.make("browser");
const clientID = "LOCAL_APPLICATION";
const accountForm = Fields.make([
  {
    type: "string",
    key: "account",
    title: "Snowflake account",
    placeholder: "myorg-myaccount",
    required: true
  }
]);
const Token = Struct({
  access_token: NonEmptyString,
  refresh_token: optional(String$1),
  expires_in: optional(Number)
});
const decodeError = decodeUnknownOption(
  fromJsonString(
    Struct({ message: optional(Unknown), error: optional(Unknown) })
  )
);
const SnowflakeCortexPlugin = define({
  id: "opencode.provider.snowflake.cortex",
  effect: fn(function* (ctx) {
    const http = yield* HttpClient;
    const credentials = yield* Service;
    const integrations = yield* Service$1;
    const configured = yield* configuredSettings(providerID);
    const account = { value: "" };
    const saved = gen(function* () {
      const connection = yield* integrations.connection.active(integrationID);
      return connection?.type === "credential" ? yield* credentials.get(connection.id) : void 0;
    });
    const token = fn(function* (account2, form) {
      if (!account2) return yield* fail(new Error("Snowflake account is required"));
      const response = yield* http.execute(
        post(`${issuer(account2)}/oauth/token-request`).pipe(
          setHeaders({
            Accept: "application/json",
            "User-Agent": useragent(ctx.app),
            // Same built-in OAuth client and Basic header as V1; this is not a user password.
            Authorization: `Basic ${Buffer.from(`${clientID}:${clientID}`).toString("base64")}`
          }),
          bodyUrlParams({ ...form, client_id: clientID })
        )
      );
      if (response.status < 200 || response.status >= 300)
        return yield* fail(
          new Error(`Snowflake token request failed (${response.status}): ${yield* response.text}`)
        );
      const tokens = yield* schemaBodyJson(Token)(response);
      const refresh2 = tokens.refresh_token || form.refresh_token;
      if (!refresh2) return yield* fail(new Error("Snowflake token response did not include refresh_token"));
      return OAuth.make({
        type: "oauth",
        methodID,
        access: tokens.access_token,
        refresh: refresh2,
        expires: (yield* currentTimeMillis) + (tokens.expires_in ?? 600) * 1e3,
        metadata: { account: account2 }
      });
    });
    const refresh = (value) => token(normalizeAccount(value.metadata?.account), { grant_type: "refresh_token", refresh_token: value.refresh });
    yield* ctx.integration.transform((editor) => {
      editor.method.update({
        integrationID,
        method: { type: "key", label: "Paste PAT or bearer token", form: accountForm }
      });
      editor.method.update({
        integrationID,
        method: { type: "env", names: ["SNOWFLAKE_CORTEX_TOKEN", "SNOWFLAKE_CORTEX_PAT"] }
      });
      editor.method.update({
        integrationID,
        method: {
          id: methodID,
          type: "oauth",
          label: "Login with Snowflake (External Browser)",
          form: [...accountForm, { type: "string", key: "role", title: "Snowflake role (optional)" }]
        },
        // An environment-token override must work even when the saved OAuth login has expired.
        refresh: (value) => envToken() ? succeed$1(value) : refresh(value),
        label: (value) => normalizeAccount(value.metadata?.account),
        authorize: (answer) => gen(function* () {
          const account2 = normalizeAccount(answer.account);
          if (!account2) return yield* fail(new Error("Snowflake account is required"));
          const role = typeof answer.role === "string" ? answer.role.trim() : "";
          const { verifier, challenge } = yield* pkce(48);
          const state = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");
          const code = yield* make();
          const { port } = yield* listenLoopback({
            port: 0,
            handler: (request, response) => {
              const url = new URL(request.url ?? "/", "http://127.0.0.1");
              if (url.pathname !== "/") {
                response.writeHead(404).end();
                return;
              }
              const value = url.searchParams.get("code");
              const error$1 = url.searchParams.get("state") !== state ? "Invalid OAuth state" : url.searchParams.get("error_description") || url.searchParams.get("error") || (!value ? "Missing authorization code" : void 0);
              doneUnsafe(code, error$1 ? fail$1(new Error(error$1)) : succeed(value ?? ""));
              response.writeHead(error$1 ? 400 : 200, { "Content-Type": "text/html" }).end(
                !error$1 ? success({ provider: "Snowflake" }) : url.searchParams.get("state") === state && url.searchParams.get("error") === "access_denied" ? cancelled({ provider: "Snowflake" }) : error(error$1, { provider: "Snowflake" })
              );
            }
          });
          const redirect = `http://127.0.0.1:${port}/`;
          return {
            mode: "auto",
            url: `${issuer(account2)}/oauth/authorize?${new URLSearchParams({
              client_id: clientID,
              response_type: "code",
              redirect_uri: redirect,
              state,
              scope: !role ? "refresh_token" : /^[-_A-Za-z0-9]+$/.test(role) ? `refresh_token session:role:${role}` : `refresh_token session:role-encoded:${encodeURIComponent(role)}`,
              code_challenge: challenge,
              code_challenge_method: "S256"
            }).toString()}`,
            instructions: "Complete Snowflake sign-in in your browser.",
            callback: gen(function* () {
              return yield* token(account2, {
                grant_type: "authorization_code",
                code: yield* _await(code),
                redirect_uri: redirect,
                code_verifier: verifier
              });
            }),
            submit: submit({ state, callback: code, received: (value) => value })
          };
        })
      });
    });
    const load = gen(function* () {
      const value = (yield* saved)?.value;
      const previous = account.value;
      account.value = normalizeAccount(process.env.SNOWFLAKE_ACCOUNT ?? value?.metadata?.account ?? configured?.account);
      return account.value !== previous;
    });
    yield* load;
    yield* ctx.provider.transform((providers) => {
      const item = providers.get(providerID);
      if (!item) return;
      const settings = { ...item.provider.settings, ...configured };
      providers.update(providerID, (provider) => {
        provider.settings = {
          ...settings,
          baseURL: endpoint(settings.baseURL, account.value),
          ...typeof settings.token === "string" ? { apiKey: settings.token } : {}
        };
      });
    });
    yield* ctx.model.transform((models) => {
      for (const item of models.list(providerID)) {
        models.update(providerID, item.id, (model) => {
          model.compatibility = { maxTokensField: "max_completion_tokens", ...model.compatibility };
          if ((model.modelID ?? model.id).includes("claude"))
            model.compatibility = { cacheFormat: "anthropic", ...model.compatibility };
          if (model.settings?.baseURL !== void 0)
            model.settings.baseURL = endpoint(model.settings.baseURL, account.value);
        });
      }
    });
    yield* onSwitch(integrationID, reloadIfChanged(load, ctx.provider.reload()));
    yield* ctx.session.hook(
      "http.request",
      (event) => sync(() => {
        const token2 = envToken();
        if (token2) event.request.headers.set("authorization", `Bearer ${token2}`);
        event.request.headers.set("user-agent", useragent(ctx.app));
      }),
      { providerID }
    );
    yield* ctx.session.hook(
      "http.response",
      fn(function* (event) {
        if (event.response.status !== 400) return;
        const error = getOrUndefined(decodeError(yield* promise(() => event.response.clone().text())));
        const message = String(error?.message || error?.error || "");
        if (!message.toLowerCase().includes("conversation complete")) return;
        event.response = new Response(
          'data: {"choices":[{"index":0,"delta":{},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n',
          { headers: { "content-type": "text/event-stream" } }
        );
      }),
      { providerID }
    );
    yield* ctx.session.hook(
      "retry",
      fn(function* (event) {
        if (event.error.status !== 401 || event.attempt !== 2 || envToken()) return;
        const current = yield* saved;
        if (current?.value.type !== "oauth" || current.value.methodID !== methodID) return;
        yield* credentials.update(current.id, { value: yield* refresh(current.value).pipe(orDie) });
        event.decision = { retry: true, delay: 0 };
      }),
      { providerID }
    );
  })
});
function normalizeAccount(value) {
  if (typeof value !== "string") return "";
  return value.trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "").replace(/\.snowflakecomputing\.com$/i, "");
}
function issuer(account) {
  return `https://${account}.snowflakecomputing.com`;
}
function endpoint(value, account) {
  const baseURL = typeof value === "string" ? value : `${issuer("${SNOWFLAKE_ACCOUNT}")}/api/v2/cortex/v1`;
  return account ? baseURL.replaceAll("${SNOWFLAKE_ACCOUNT}", account) : baseURL;
}
function envToken() {
  return process.env.SNOWFLAKE_CORTEX_TOKEN ?? process.env.SNOWFLAKE_CORTEX_PAT;
}

export { SnowflakeCortexPlugin };
