import { isRecord } from '../../../../util/src/record.mjs';
import { key } from '../../integration/connection.mjs';
import { OAuth } from '../../credential.mjs';
import { load, autoModel, derive, routeFor, auto } from '../../github-copilot/models.mjs';
import { useragent } from '../../app.mjs';
import { MethodID, ID as ID$3 } from '../../integration.mjs';
import { ID as ID$1, Ref } from '../../model.mjs';
import { ID as ID$2 } from '../../agent.mjs';
import { define } from '../../../../plugin/src/effect/plugin.mjs';
import { Service, ID } from '../../provider.mjs';
import { get as get$1 } from '../../session/affinity.mjs';
import { Service as Service$1, fingerprint } from '../../shared-cache.mjs';
import { credentialSettings, activeCredential } from './credential-settings.mjs';
import { start } from './refresh.mjs';
import { Struct, Number, String, optional, Boolean, decodeUnknownOption, fromJsonString, Unknown, Array as ArraySchema, NullOr, decodeUnknownEffect, decodeUnknownSync } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, flatMap, map, timeout, fail, orElseSucceed, gen, tapError, logWarning, option, sync, logDebug, promise, tryPromise, succeed, sleep, andThen } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { HttpClient, filterStatusOk } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClient.mjs';
import { Fetch } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/FetchHttpClient.mjs';
import { get, setHeaders, post, bodyJsonUnsafe } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientRequest.mjs';
import { schemaBodyJson } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpIncomingMessage.mjs';
import { mergeOverlay } from '../../aisdk-native.mjs';
import { currentTimeMillis } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';
import { isSome, getOrUndefined } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const clientID = "Ov23li8tweQw6odWQebz";
const apiVersion = "2026-08-01";
const userApiVersion = "2025-04-01";
const pollingSafetyMargin = 3e3;
const methodID = MethodID.make("device");
const Device = Struct({
  verification_uri: String,
  user_code: String,
  device_code: String,
  interval: Number
});
const Token = Struct({
  access_token: optional(String),
  error: optional(String),
  interval: optional(Number)
});
const User = Struct({
  chat_enabled: optional(Boolean),
  can_signup_for_limited: optional(Boolean),
  endpoints: optional(
    Struct({
      api: optional(String)
    })
  )
});
const decodeUser = decodeUnknownOption(User);
const AutoRoute = Struct({
  session_token: String,
  expires_at: Number,
  selected_model: Struct({ id: String })
});
const JsonBody = fromJsonString(Unknown);
const decodeBody = decodeUnknownOption(JsonBody);
const oauth = (app) => ({
  integrationID: ID$3.make("github-copilot"),
  method: {
    id: methodID,
    type: "oauth",
    label: "Login with GitHub Copilot",
    form: [
      {
        type: "string",
        key: "deploymentType",
        title: "Select GitHub deployment type",
        required: true,
        options: [
          { label: "GitHub.com", value: "github.com", description: "Public" },
          { label: "GitHub Enterprise", value: "enterprise", description: "Data residency or self-hosted" }
        ]
      },
      {
        type: "string",
        key: "enterpriseUrl",
        title: "Enter your GitHub Enterprise URL or domain",
        placeholder: "company.ghe.com or https://company.ghe.com",
        required: true,
        when: [{ key: "deploymentType", op: "eq", value: "enterprise" }]
      }
    ]
  },
  authorize: (answer) => gen(function* () {
    const enterprise = answer.deploymentType === "enterprise";
    const enterpriseUrl = typeof answer.enterpriseUrl === "string" ? answer.enterpriseUrl : void 0;
    if (enterprise && !enterpriseUrl) return yield* fail(new Error("Enterprise URL is required"));
    const domain = enterprise ? normalizeDomain(enterpriseUrl ?? "") : "github.com";
    const urls = oauthURLs(domain);
    const device = yield* request(urls.device, {
      method: "POST",
      headers: headers(app),
      body: JSON.stringify({ client_id: clientID, scope: "read:user" })
    }).pipe(map(decodeUnknownSync(Device)));
    const interval = Math.max(device.interval, 1) * 1e3;
    const poll = (wait) => request(urls.token, {
      method: "POST",
      headers: headers(app),
      body: JSON.stringify({
        client_id: clientID,
        device_code: device.device_code,
        grant_type: "urn:ietf:params:oauth:grant-type:device_code"
      })
    }).pipe(
      map(decodeUnknownSync(Token)),
      flatMap((token) => {
        if (token.access_token) {
          const access = token.access_token;
          return request(userURL(enterprise ? domain : void 0), {
            headers: {
              Accept: "application/json",
              Authorization: `Bearer ${access}`,
              "User-Agent": useragent(app),
              "X-GitHub-Api-Version": userApiVersion
            }
          }).pipe(
            map((user) => getOrUndefined(decodeUser(user))),
            // Only an explicit entitlement answer blocks login; a failed
            // or malformed lookup must not turn a GitHub hiccup into a denial.
            orElseSucceed(() => void 0),
            flatMap((user) => {
              const denied = user && copilotEntitlementError(user);
              if (denied) return fail(new Error(denied));
              const apiEndpoint = user?.endpoints?.api?.replace(/\/+$/, "");
              return succeed(
                OAuth.make({
                  type: "oauth",
                  methodID,
                  refresh: access,
                  access,
                  expires: 0,
                  ...(enterprise || apiEndpoint) && {
                    metadata: {
                      ...enterprise ? { enterpriseUrl: domain } : {},
                      ...apiEndpoint ? { apiEndpoint } : {}
                    }
                  }
                })
              );
            })
          );
        }
        if (token.error === "authorization_pending")
          return sleep(wait + pollingSafetyMargin).pipe(andThen(poll(wait)));
        if (token.error === "slow_down") {
          const next = token.interval && token.interval > 0 ? token.interval * 1e3 : wait + 5e3;
          return sleep(next + pollingSafetyMargin).pipe(andThen(poll(next)));
        }
        return fail(new Error(`Device authorization failed${token.error ? `: ${token.error}` : ""}`));
      })
    );
    return {
      mode: "auto",
      url: device.verification_uri,
      instructions: `Enter code: ${device.user_code}`,
      callback: poll(interval)
    };
  })
});
const GithubCopilotPlugin = define({
  id: "opencode.provider.github.copilot",
  effect: fn(function* (ctx) {
    const providers = yield* Service;
    const cache = yield* Service$1;
    const http = yield* HttpClient;
    const outbound = yield* Fetch;
    const routes = /* @__PURE__ */ new Map();
    const login = yield* credentialSettings(
      ctx,
      "github-copilot",
      (value) => value.type === "oauth" ? { baseURL: copilotBaseURL(value.metadata) } : {}
    );
    const discovered = yield* start({
      integrationID: "github-copilot",
      initial: {},
      active: ctx.integration.connection.active("github-copilot"),
      reload: ctx.provider.reload(),
      load: fn("GithubCopilotPlugin.load")(function* (_, options) {
        const { connection, credential } = yield* activeCredential(ctx, "github-copilot");
        if (!connection || credential?.type !== "oauth") return { connection, value: {}, poll: false };
        const endpoint = yield* cache.get({
          key: `github-copilot-endpoint:${key(connection)}`,
          ...options,
          load: ctx.integration.connection.resolve(connection).pipe(
            flatMap(
              (current) => current?.type === "oauth" ? filterStatusOk(http).execute(
                get(
                  userURL(
                    typeof current.metadata?.enterpriseUrl === "string" ? current.metadata.enterpriseUrl : void 0
                  )
                ).pipe(
                  setHeaders({
                    Accept: "application/json",
                    Authorization: `Bearer ${current.refresh}`,
                    "User-Agent": useragent(ctx.app),
                    "X-GitHub-Api-Version": userApiVersion
                  })
                )
              ).pipe(
                flatMap(schemaBodyJson(User)),
                map((user) => user.endpoints?.api?.replace(/\/+$/, "")),
                timeout("5 seconds")
              ) : fail(new Error("GitHub Copilot connection has no OAuth credential"))
            )
          )
        }).pipe(orElseSucceed(() => void 0));
        const url = endpoint || copilotBaseURL(credential.metadata);
        const headers2 = (yield* providers.get(ID.githubCopilot))?.headers ?? {};
        const models = yield* cache.get({
          key: modelsKey(connection, url, headers2),
          ...options,
          load: ctx.integration.connection.resolve(connection).pipe(
            flatMap(
              (current) => current?.type === "oauth" ? load(http, url, {
                ...headers2,
                Authorization: `Bearer ${current.refresh}`,
                "User-Agent": useragent(ctx.app),
                "X-GitHub-Api-Version": apiVersion
              }) : fail(new Error("GitHub Copilot connection has no OAuth credential"))
            )
          )
        }).pipe(orElseSucceed(() => void 0));
        return { connection, value: { baseURL: url, token: credential.refresh, models, connection } };
      })
    });
    yield* ctx.integration.transform((editor) => {
      editor.method.remove("github-copilot", { type: "key" });
      editor.method.update({
        integrationID: ID.githubCopilot,
        method: { type: "env", names: ["COPILOT_GITHUB_TOKEN"] }
      });
      editor.method.update(oauth(ctx.app));
    });
    yield* ctx.provider.transform((evt) => {
      const item = evt.get(ID.githubCopilot);
      if (!item) return;
      const loaded = discovered.current;
      const url = loaded.baseURL ?? (typeof login.settings.baseURL === "string" ? login.settings.baseURL : baseURL());
      if (loaded.models) {
        const router = autoModel(url, loaded.models);
        evt.add({
          info: item.provider,
          models: [
            ...derive(url, loaded.models, Array.from(item.models.values())).values(),
            ...router ? [router] : []
          ],
          sourceConnection: loaded.connection
        });
        return;
      }
      for (const id of item.models.keys()) {
        evt.models.update(item.provider.id, id, (model) => {
          const route2 = routeFor(
            model.modelID ?? model.id,
            model.package === "@opencode/ai/providers/anthropic" ? "messages" : model.package === "@opencode/ai/providers/openai" ? "responses" : void 0,
            url
          );
          model.package = route2.package;
          model.settings = mergeOverlay(model.settings, { baseURL: route2.baseURL });
        });
      }
    });
    yield* ctx.model.transform((models) => {
      if (models.get(ID.githubCopilot, ID$1.make("gpt-5-chat-latest"))) {
        models.update(ID.githubCopilot, ID$1.make("gpt-5-chat-latest"), (model) => {
          model.enabled = false;
        });
      }
    });
    yield* ctx.session.hook(
      "model.request",
      (evt) => gen(function* () {
        const session = yield* ctx.session.get({ sessionID: evt.sessionID }).pipe(orElseSucceed(() => void 0));
        const interaction = interactionType(evt.kind, session?.parentID !== void 0);
        evt.headers["X-Interaction-Type"] = interaction;
        evt.headers["X-Interaction-Id"] = session ? get$1(session) : evt.sessionID;
        if (interaction !== "conversation-agent") evt.headers["x-initiator"] = "agent";
        const route2 = routes.get(evt.sessionID);
        if (route2?.token && route2.model === evt.model.id) evt.headers["Copilot-Session-Token"] = route2.token;
      }),
      { providerID: ID.githubCopilot }
    );
    const route = fn("GithubCopilotPlugin.route")(function* (sessionID) {
      const loaded = discovered.current;
      if (!loaded.baseURL || !loaded.token || !loaded.models) return;
      const user = yield* ctx.session.context({ sessionID }).pipe(
        map((messages) => messages.findLast((message) => message.type === "user")),
        orElseSucceed(() => void 0)
      );
      const headers2 = (yield* providers.get(ID.githubCopilot))?.headers ?? {};
      const picked = yield* filterStatusOk(http).execute(
        post(`${loaded.baseURL}/auto`).pipe(
          setHeaders({
            ...headers2,
            Authorization: `Bearer ${loaded.token}`,
            "User-Agent": useragent(ctx.app),
            "X-GitHub-Api-Version": apiVersion
          }),
          bodyJsonUnsafe({
            prompt: user?.text ?? "",
            ...user?.files?.some((file) => file.mime.startsWith("image/")) ? { has_image: true } : {}
          })
        )
      ).pipe(
        flatMap(schemaBodyJson(AutoRoute)),
        timeout("5 seconds"),
        tapError((cause) => logWarning("Copilot Auto routing failed", { cause })),
        option
      );
      const now = yield* currentTimeMillis;
      if (isSome(picked) && loaded.models.has(picked.value.selected_model.id))
        return {
          model: picked.value.selected_model.id,
          account: loaded.token,
          token: picked.value.session_token,
          // Route again before the token can expire mid-request.
          until: picked.value.expires_at * 1e3 - 5 * 6e4
        };
      const models = Array.from(loaded.models.values());
      const fallback = models.find((model) => model.is_chat_fallback) ?? models.find((model) => model.billing?.auto_discount);
      return fallback && { model: fallback.id, account: loaded.token, until: now + 5 * 6e4 };
    });
    yield* ctx.session.hook(
      "experimental.model.resolve",
      (evt) => gen(function* () {
        if (evt.model.id !== auto || evt.kind === "title") return;
        const now = yield* currentTimeMillis;
        const cached = routes.get(evt.sessionID);
        const current = cached && cached.until > now && cached.account === discovered.current.token ? cached : yield* route(evt.sessionID);
        if (!current) return;
        for (const [id, route2] of routes) if (route2.until <= now) routes.delete(id);
        routes.set(evt.sessionID, current);
        evt.model = Ref.make({ providerID: ID.githubCopilot, id: ID$1.make(current.model) });
      }),
      { providerID: ID.githubCopilot }
    );
    yield* ctx.session.hook(
      "compaction",
      (evt) => sync(() => {
        const route2 = routes.get(evt.sessionID);
        if (route2) route2.until = 0;
      }),
      { providerID: ID.githubCopilot }
    );
    yield* ctx.session.hook(
      "title",
      (evt) => gen(function* () {
        const loaded = discovered.current;
        if (!loaded.baseURL || !loaded.token || !loaded.models) return;
        const agent = yield* ctx.agent.get({ agentID: ID$2.make("title") }).pipe(orElseSucceed(() => void 0));
        if (agent?.data.model) return;
        const model = utilityTitleModels.find((id) => loaded.models?.has(id));
        if (!model) return;
        evt.result = yield* utilityTitle(
          { baseURL: loaded.baseURL, token: loaded.token, model, app: ctx.app, fetch: outbound },
          evt
        ).pipe(
          tapError((cause) => logDebug("Copilot utility title failed", { model, cause })),
          orElseSucceed(() => void 0)
        );
      }),
      { providerID: ID.githubCopilot }
    );
    yield* ctx.session.hook(
      "http.request",
      (evt) => gen(function* () {
        const token = evt.request.headers.get("x-api-key") ?? evt.request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
        if (!token) return;
        const text = yield* promise(() => evt.request.clone().text());
        const body = getOrUndefined(decodeBody(text));
        applyHeaders(evt.request.headers, token, ctx.app, requestMetadata(evt.request.url, body));
      }),
      { providerID: ID.githubCopilot }
    );
  })
});
function modelsKey(connection, url, headers2) {
  const fingerprint$1 = fingerprint(JSON.stringify(Object.entries(headers2).toSorted()));
  return `github-copilot:${key(connection)}:${url}:${fingerprint$1}`;
}
function normalizeDomain(input) {
  return input.replace(/^https?:\/\//, "").replace(/\/$/, "");
}
function oauthURLs(domain) {
  return {
    device: `https://${domain}/login/device/code`,
    token: `https://${domain}/login/oauth/access_token`
  };
}
function userURL(enterprise) {
  return `${enterprise ? `https://api.${normalizeDomain(enterprise)}` : "https://api.github.com"}/copilot_internal/user`;
}
function baseURL(enterprise) {
  return enterprise ? `https://copilot-api.${normalizeDomain(enterprise)}` : "https://api.githubcopilot.com";
}
function copilotEntitlementError(user) {
  if (user.chat_enabled !== false) return;
  if (user.can_signup_for_limited)
    return "This GitHub account is not signed up for GitHub Copilot. Sign up for Copilot Free at https://github.com/features/copilot/plans and connect again.";
  return "This GitHub account does not have GitHub Copilot access. It needs an active Copilot subscription or a seat assigned by an organization.";
}
function copilotBaseURL(metadata) {
  const endpoint = metadata?.apiEndpoint;
  if (typeof endpoint === "string" && endpoint) return endpoint;
  const enterprise = metadata?.enterpriseUrl;
  return baseURL(typeof enterprise === "string" ? enterprise : void 0);
}
function headers(app) {
  return {
    Accept: "application/json",
    "Content-Type": "application/json",
    "User-Agent": useragent(app)
  };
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
const utilityTitleModels = ["gpt-4o-mini"];
const UtilityCompletion = Struct({
  choices: ArraySchema(Struct({ message: Struct({ content: NullOr(String) }) }))
});
const decodeUtilityCompletion = decodeUnknownEffect(fromJsonString(UtilityCompletion));
function utilityTitle(input, request2) {
  const send = input.fetch ?? fetch;
  const text = (parts) => parts.flatMap((part) => part.type === "text" && typeof part.text === "string" ? [part.text] : []).join("\n");
  const messages = [
    ...request2.system.length ? [{ role: "system", content: text(request2.system) }] : [],
    ...request2.messages.map((message) => ({ role: message.role, content: text(message.content) }))
  ];
  return tryPromise({
    try: async (signal) => {
      const response = await send(`${input.baseURL}/chat/completions`, {
        method: "POST",
        signal,
        headers: {
          Authorization: `Bearer ${input.token}`,
          "Content-Type": "application/json",
          "User-Agent": useragent(input.app),
          "X-GitHub-Api-Version": apiVersion,
          "Openai-Intent": "conversation-edits",
          "X-Interaction-Type": "agent-session-name-generation",
          "X-Interaction-Id": request2.sessionID,
          "x-initiator": "agent"
        },
        body: JSON.stringify({
          model: input.model,
          messages,
          stream: false,
          ...typeof request2.options.maxTokens === "number" ? { max_tokens: request2.options.maxTokens } : {}
        })
      });
      if (!response.ok) throw new Error(`Utility title request failed: ${response.status}`);
      return response.text();
    },
    catch: (cause) => cause
  }).pipe(
    timeout("20 seconds"),
    flatMap(decodeUtilityCompletion),
    flatMap((completion) => {
      const title = completion.choices[0]?.message.content?.trim();
      return title ? succeed(title) : fail(new Error("Utility title response was empty"));
    })
  );
}
function applyHeaders(headers2, token, app, metadata) {
  if (token) {
    headers2.delete("authorization");
    headers2.delete("x-api-key");
    headers2.set("Authorization", `Bearer ${token}`);
  }
  headers2.set("User-Agent", useragent(app));
  headers2.set("Openai-Intent", "conversation-edits");
  headers2.set("X-GitHub-Api-Version", apiVersion);
  if (metadata.agent) headers2.set("x-initiator", "agent");
  else if (!headers2.has("x-initiator")) headers2.set("x-initiator", "user");
  if (metadata.vision) headers2.set("Copilot-Vision-Request", "true");
}
function interactionType(kind, child) {
  if (kind === "title") return "conversation-background";
  if (kind === "compaction") return "conversation-compaction";
  if (child) return "conversation-subagent";
  return "conversation-agent";
}
function requestMetadata(url, body) {
  if (!isRecord(body)) return { agent: false, vision: false };
  if (Array.isArray(body.input)) {
    const last2 = body.input.at(-1);
    return {
      agent: !isRecord(last2) || last2.role !== "user",
      // Tool results carry their images in `output`, user messages in `content`.
      vision: body.input.some(
        (item) => isRecord(item) && [item.content, item.output].some(
          (parts) => Array.isArray(parts) && parts.some((part) => isRecord(part) && part.type === "input_image")
        )
      )
    };
  }
  if (!Array.isArray(body.messages)) return { agent: false, vision: false };
  const last = body.messages.at(-1);
  if (url.includes("completions")) {
    const previous = body.messages.at(-2);
    return {
      // Chat Completions moves tool-result images into a user message after the tool messages.
      agent: !isRecord(last) || last.role !== "user" || isRecord(previous) && previous.role === "tool",
      vision: body.messages.some(
        (message) => isRecord(message) && Array.isArray(message.content) && message.content.some((part) => isRecord(part) && part.type === "image_url")
      )
    };
  }
  const content = isRecord(last) && Array.isArray(last.content) ? last.content : [];
  return {
    agent: !isRecord(last) || last.role !== "user" || !content.some((part) => isRecord(part) && part.type !== "tool_result"),
    vision: body.messages.some(
      (message) => isRecord(message) && Array.isArray(message.content) && message.content.some(
        (part) => isRecord(part) && (part.type === "image" || part.type === "tool_result" && Array.isArray(part.content) && part.content.some((nested) => isRecord(nested) && nested.type === "image"))
      )
    )
  };
}

export { GithubCopilotPlugin, copilotBaseURL, copilotEntitlementError, interactionType, utilityTitle, utilityTitleModels };
