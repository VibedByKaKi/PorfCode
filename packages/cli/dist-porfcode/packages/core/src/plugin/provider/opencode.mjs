import { define } from '../../../../plugin/src/effect/plugin.mjs';
import { useragent } from '../../app.mjs';
import '../../bus.mjs';
import { Service } from '../../config.mjs';
import { make as make$3, Remote } from '../../config/integration.mjs';
import { integrate } from '../../config/plugin/provider.mjs';
import { parse } from '../../config/plugin/skill-file.mjs';
import { headers, server, request, defaultServer } from '../../console-access.mjs';
import { ID as ID$1, OAuth } from '../../credential.mjs';
import { Service as Service$1 } from '../../flag.mjs';
import { Service as Service$2, File } from '../../instruction-discovery.mjs';
import { ID, AuthorizationError, MethodID } from '../../integration.mjs';
import { key } from '../../integration/connection.mjs';
import { ID as ID$2 } from '../../provider.mjs';
import { AbsolutePath } from '../../../../schema/src/schema.mjs';
import { Service as Service$4 } from '../../shared-cache.mjs';
import { Service as Service$3, uri } from '../../skill.mjs';
import { isSafeSegment, isSafeRelativePath } from '../../skill/discovery.mjs';
import { ID as ID$3, Response as Response$1, Input } from '../../websearch.mjs';
import { make as make$2, header as header$1 } from './opencode-artifacts.mjs';
import { make as make$1, header } from './opencode-watches.mjs';
import { onSwitch } from './refresh.mjs';
import { fn, flatMap, succeed, map, catch as catch_, fail, all, tap, gen, logWarning, fnUntraced, void as void_, as, forEach, filterOrFail, sleep, andThen, forever, orElseSucceed, scoped, timeoutOrElse, option, timeout, try as try_, provideService, ignore } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { HttpClient, mapRequest, withScope, filterStatusOk as filterStatusOk$1 } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClient.mjs';
import { setHeader, post as post$1, acceptJson, bearerToken, setHeaders, schemaBodyJson, get as get$1, make as make$4 } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientRequest.mjs';
import { Scope, provide } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Scope.mjs';
import { make, run, clear } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/FiberHandle.mjs';
import { infinity, toMillis, millis, seconds, minutes, sum } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';
import { nextIntBetween } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Random.mjs';
import { schemaBodyJson as schemaBodyJson$1 } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpIncomingMessage.mjs';
import { equals } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Equal.mjs';
import { makeUnsafe } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Semaphore.mjs';
import { isSome, isNone } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { filterStatusOk, stream } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientResponse.mjs';
import { decodeUnknownEffect, Struct, Literal, TaggedError, String as String$1, optional, Array as ArraySchema, Record, Union, Boolean as Boolean$1, Number, NullOr } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { RequestInit } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/FetchHttpClient.mjs';
import { runDrain } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { empty } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpBody.mjs';

const clientID = "opencode-cli";
const methodID = MethodID.make("device");
const pollInterval = minutes(5);
const pollJitter = minutes(1);
const Device = Struct({
  device_code: String$1,
  user_code: String$1,
  verification_uri_complete: String$1,
  expires_in: Number,
  interval: Number
});
const Token = Struct({
  access_token: String$1,
  refresh_token: String$1,
  expires_in: Number,
  org_id: optional(NullOr(String$1))
});
const TokenPending = Struct({ error: String$1 });
const DeviceToken = Union([Token, TokenPending]);
const User = Struct({ id: String$1, email: String$1 });
const Org = Struct({ id: String$1, name: String$1 });
const SsoRequired = Struct({
  _tag: Literal("SsoRequired"),
  orgId: String$1,
  connectionId: String$1
});
const InvalidGrant = Struct({ error: Literal("invalid_grant") });
const Unauthorized = Struct({ _tag: Literal("Unauthorized") });
const ConsoleInstructions = Struct({
  instructions: ArraySchema(Struct({ id: String$1, content: String$1 }))
});
const listsHeader = "x-opencode-instructions-skills";
const ConsoleSkills = Struct({
  skills: ArraySchema(Struct({ slug: String$1, version: String$1 }))
});
const SkillBundle = Struct({
  slug: String$1,
  files: ArraySchema(Struct({ path: String$1, content: String$1 }))
});
const signedOutMessage = "Reconnect OpenCode Console to continue";
const ssoMessage = (organization) => `Sign in with SSO again to use ${organization ?? "your OpenCode Console organization"}`;
class SsoRequiredError extends TaggedError()("OpencodeConsole.SsoRequired", {
  organization: optional(String$1),
  url: String$1
}) {
  get message() {
    return `${ssoMessage(this.organization)}.`;
  }
}
class SignedOutError extends TaggedError()("OpencodeConsole.SignedOut", {}) {
  get message() {
    return `${signedOutMessage}.`;
  }
}
function oauth(http) {
  return {
    integrationID: ID.make("opencode"),
    method: {
      id: methodID,
      type: "oauth",
      label: "OpenCode account",
      form: [
        {
          key: "server",
          type: "string",
          format: "uri",
          hidden: true,
          default: defaultServer
        }
      ]
    },
    authorize: (answer) => gen(function* () {
      const server = yield* normalizeServer(answer.server ?? defaultServer);
      const device = yield* post(
        http,
        `${server}/auth/device/code`,
        { client_id: clientID, supports_org_scope: true },
        Device
      );
      const verification = yield* try_({
        try: () => {
          const url = new URL(device.verification_uri_complete, `${server}/`);
          if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("expected HTTP(S)");
          return url;
        },
        catch: (cause) => new Error(`Invalid device verification URL: ${cause instanceof Error ? cause.message : String(cause)}`)
      });
      return {
        mode: "auto",
        url: verification.href,
        instructions: `Enter code: ${device.user_code}`,
        callback: poll(http, server, device.device_code, seconds(device.interval))
      };
    }),
    refresh: (credential2) => gen(function* () {
      const response = yield* send(http, `${server(credential2)}/auth/device/token`, {
        grant_type: "refresh_token",
        refresh_token: credential2.refresh,
        client_id: clientID
      });
      if (response.status === 400) {
        const body = yield* schemaBodyJson$1(InvalidGrant)(response).pipe(option);
        if (isSome(body)) return yield* new SignedOutError();
      }
      const token = yield* filterStatusOk(response).pipe(
        flatMap(schemaBodyJson$1(Token))
      );
      return {
        ...credential2,
        access: token.access_token,
        refresh: token.refresh_token,
        expires: Date.now() + token.expires_in * 1e3,
        metadata: token.org_id == null ? credential2.metadata : {
          ...credential2.metadata,
          orgID: token.org_id,
          orgName: credential2.metadata?.orgID === token.org_id && typeof credential2.metadata.orgName === "string" ? credential2.metadata.orgName : token.org_id
        }
      };
    }),
    label: (credential2) => typeof credential2.metadata?.orgName === "string" ? credential2.metadata.orgName : void 0
  };
}
const OpencodePlugin = define({
  id: "opencode.provider.opencode",
  effect: fn(function* (ctx) {
    const disableFree = ["1", "true"].includes(process.env.OPENCODE_DISABLE_FREE_MODELS?.toLowerCase() ?? "");
    const client = yield* HttpClient;
    const http = mapRequest(client, setHeader("User-Agent", useragent(ctx.app)));
    const config = yield* Service;
    const flags = yield* Service$1;
    const discovery = yield* Service$2;
    const skills = yield* Service$3;
    const cache = yield* Service$4;
    const scope = yield* Scope;
    const loading = makeUnsafe(1);
    let snapshot = { remote: void 0, connection: void 0, organization: void 0 };
    let instructions = [];
    let consoleSkills = { owner: "", items: [] };
    const owner = (from) => `${key(from.connection) ?? ""}:${from.organization ?? ""}`;
    const skillDownload = yield* make();
    let reported;
    let explainers = [];
    const watches = yield* make$1(ctx, http);
    const artifacts = yield* make$2(ctx, http);
    const load = fn("OpencodePlugin.load")(function* (maxAge = pollInterval) {
      const connection = yield* ctx.integration.connection.active("opencode");
      if (!connection) {
        reported = void 0;
        return { remote: void 0, connection, organization: void 0 };
      }
      const status = (status2) => {
        reported = status2;
        return ctx.integration.connection.status({ integrationID: "opencode", connection, status: status2 });
      };
      return yield* ctx.integration.connection.resolve(connection).pipe(
        flatMap((credential2) => {
          if (!credential2 || credential2.type === "external")
            return succeed({ remote: void 0, connection, organization: void 0 });
          const workspace = workspaceKey(connection, credential2);
          const list = (name, load2) => cache.get({ key: `opencode-console-${name}:${workspace}`, interval: maxAge, load: load2 }).pipe(orElseSucceed(() => []));
          return cache.get({
            key: `opencode-console:${workspace}`,
            interval: maxAge,
            // A sign-in error is Console's answer for this sign-in, so it is shared like a config rather than
            // replaced by the last config, as a network failure is.
            load: fetchConfig(http, credential2).pipe(
              map((remote) => ({ remote })),
              catch_(
                (cause) => connectionStatus(cause) ? succeed({ failed: cause }) : fail(cause)
              )
            )
          }).pipe(
            flatMap(
              (result) => "failed" in result ? fail(result.failed) : succeed(result.remote)
            ),
            flatMap(
              (remote) => remote?.lists ? all(
                {
                  instructions: list(
                    "instructions",
                    fetchList(http, credential2, "/api/v2/instructions", ConsoleInstructions).pipe(
                      map((body) => body?.instructions ?? [])
                    )
                  ),
                  skills: list(
                    "skills",
                    fetchList(http, credential2, "/api/v2/skills", ConsoleSkills).pipe(
                      map((body) => body?.skills ?? [])
                    )
                  )
                },
                { concurrency: 2 }
              ).pipe(map((lists) => ({ ...remote, ...lists }))) : succeed(remote && { ...remote, instructions: [], skills: [] })
            ),
            map((remote) => ({
              remote,
              connection,
              organization: organizationName(credential2)
            }))
          );
        }),
        tap(() => status(void 0)),
        catch_(
          (cause) => gen(function* () {
            const next = connectionStatus(cause);
            if (next) yield* status(next);
            yield* logWarning("failed to load OpenCode provider config", { cause });
            return key(connection) === key(snapshot.connection) ? { remote: snapshot.remote, connection, organization: snapshot.organization } : { remote: void 0, connection, organization: void 0 };
          })
        )
      );
    });
    let integrated;
    const integrate$1 = fnUntraced(function* (document) {
      const result = yield* config.integration?.(ID.make("opencode"), document) ?? succeed({ _tag: "Cleared" });
      integrated = result._tag === "Cleared" ? void 0 : result.document;
      return result;
    });
    const publish = fnUntraced(function* (next) {
      const document = next.remote && next.connection && make$3({
        integrationID: ID.make("opencode"),
        connection: next.connection.type === "credential" ? { ...next.connection, id: ID$1.make(next.connection.id) } : next.connection,
        organization: next.organization,
        // `make` keeps only the standard config keys, so instructions and skills stay here.
        info: next.remote
      });
      const result = yield* integrate$1(document);
      const allowed = result._tag === "Applied";
      yield* syncInstructionsAndSkills(next, allowed);
      const watching = allowed && next.remote?.watches === true && (yield* flags.enabled("console_watches"));
      yield* syncWatches(watching ? next.connection : void 0);
      yield* artifacts.sync(allowed && next.remote?.artifacts === true ? next.connection : void 0, watching);
    });
    const syncWatches = fnUntraced(
      function* (connection) {
        const credential2 = connection && (yield* ctx.integration.connection.resolve(connection));
        if (!connection || !credential2 || credential2.type === "external") return yield* watches.sync(void 0);
        yield* watches.sync({
          key: workspaceKey(connection, credential2),
          server: yield* normalizeServer(server(credential2)),
          headers: ctx.integration.connection.resolve(connection).pipe(
            flatMap(
              (current) => current && current.type !== "external" ? succeed(headers(current)) : fail(new Error("OpenCode Console is not connected"))
            )
          )
        });
      },
      catch_((cause) => logWarning("failed to start Console event watches", { cause }))
    );
    const syncInstructionsAndSkills = (next, allowed) => {
      const remote = allowed ? next.remote : void 0;
      instructions = (remote?.instructions ?? []).map(
        (item) => new File({ path: `OpenCode Console instruction ${item.id}`, content: item.content })
      );
      if (!allowed) consoleSkills = { owner: "", items: [] };
      return run(
        skillDownload,
        loadSkills(next.connection, remote?.skills ?? []).pipe(
          flatMap((loaded) => {
            if (!loaded) return void_;
            consoleSkills = { owner: owner(next), items: loaded };
            return skills.reload();
          })
        )
      );
    };
    const loadSkills = fnUntraced(
      function* (connection, listed) {
        if (listed.length === 0 || !connection) return [];
        const credential2 = yield* ctx.integration.connection.resolve(connection);
        if (!credential2 || credential2.type === "external") return [];
        const server$1 = yield* normalizeServer(server(credential2));
        const workspace = workspaceKey(connection, credential2);
        const loaded = yield* forEach(
          listed,
          (item) => {
            const input = {
              key: `opencode-console-skill:${workspace}:${item.slug}`,
              interval: infinity,
              load: downloadSkill(http, server$1, item.slug, headers(credential2)).pipe(
                map((skill) => ({ version: item.version, skill }))
              )
            };
            return cache.get(input).pipe(
              filterOrFail((cached) => cached.version === item.version),
              catch_(() => cache.get({ ...input, force: true })),
              map((cached) => cached.skill),
              catch_(
                (cause) => logWarning("failed to load Console skill", { slug: item.slug, cause }).pipe(
                  as(void 0)
                )
              )
            );
          },
          { concurrency: 8 }
        );
        return loaded.filter((item) => item !== void 0);
      },
      catch_((cause) => logWarning("failed to load Console skills", { cause }).pipe(as(void 0)))
    );
    const search = (providerID, connection) => ({
      id: providerID,
      name: "OpenCode Web Search",
      execute: (input) => gen(function* () {
        const active = yield* ctx.integration.connection.active("opencode");
        if (!active || key(active) !== key(connection))
          return yield* fail(new Error("OpenCode Console connection changed"));
        const credential2 = yield* ctx.integration.connection.resolve(active);
        if (!credential2 || credential2.type === "external")
          return yield* fail(new Error("OpenCode Console is not connected"));
        const metadata = credential2.metadata;
        const orgID = typeof metadata?.orgID === "string" ? metadata.orgID : void 0;
        const token = credential2.type === "oauth" ? credential2.access : credential2.key;
        const server$1 = yield* normalizeServer(server(credential2));
        const request = yield* post$1(`${server$1}/api/websearch`).pipe(
          acceptJson,
          bearerToken(token),
          setHeaders(orgID ? { "x-org-id": orgID } : {}),
          schemaBodyJson(Input)({
            query: input.query,
            providerID
          })
        );
        const response = yield* follow(http, request).pipe(
          flatMap(schemaBodyJson$1(Response$1)),
          scoped,
          timeoutOrElse({
            duration: seconds(25),
            orElse: () => fail(new Error("OpenCode web search request timed out"))
          })
        );
        if (response.providerID !== providerID) {
          return yield* fail(
            new Error(`OpenCode web search returned provider ${response.providerID} instead of ${providerID}`)
          );
        }
        return response.results;
      })
    });
    yield* ctx.integration.transform((editor) => {
      editor.update("opencode", (integration) => {
        integration.name = "OpenCode";
      });
      editor.method.update(oauth(http));
      editor.method.update({ integrationID: "opencode", method: { type: "key", label: "API key (service account)" } });
    });
    snapshot = yield* load();
    yield* publish(snapshot);
    yield* ctx.provider.transform((providers) => {
      if (integrated) integrate(providers, integrated);
    });
    yield* ctx.provider.transform((providers) => {
      const item = providers.get(ID$2.opencode);
      if (!item) return;
      const hasKey = Boolean(process.env.OPENCODE_API_KEY || snapshot.connection || item.provider.settings?.apiKey);
      providers.update(item.provider.id, (provider) => {
        if (!hasKey && !disableFree) {
          provider.activation = "enabled";
          provider.settings = { ...provider.settings, apiKey: "public" };
        }
      });
    });
    yield* ctx.model.transform((models) => {
      const item = models.provider.get(ID$2.opencode);
      if (!item) return;
      const hasKey = Boolean(
        process.env.OPENCODE_API_KEY || snapshot.connection || item.provider.settings?.apiKey && item.provider.settings.apiKey !== "public"
      );
      if (hasKey) return;
      for (const model of models.list(item.provider.id)) {
        if (!model.cost.some((cost) => cost.input > 0)) continue;
        models.update(item.provider.id, model.id, (draft) => {
          draft.enabled = false;
        });
      }
    });
    yield* ctx.websearch.transform((editor) => {
      const provider = ID$3.make("opencode");
      if (snapshot.remote?.websearch && snapshot.remote.websearch.provider === provider && snapshot.connection)
        editor.add(search(provider, snapshot.connection));
    });
    yield* discovery.transform((editor) => instructions.forEach((file) => editor.add(file)));
    yield* skills.transform((editor) => {
      if (consoleSkills.owner !== owner(snapshot)) return;
      consoleSkills.items.forEach((item) => editor.add(item.skill, item.files));
    });
    const apply = fn("OpencodePlugin.apply")(function* (next) {
      snapshot = next;
      yield* publish(next);
      yield* guard(next);
      yield* all(
        [ctx.provider.reload(), ctx.websearch.reload(), ctx.mcp.reload(), discovery.reload(), skills.reload()],
        { concurrency: 5, discard: true }
      );
    });
    const refresh = () => loading.withPermit(load().pipe(andThen(apply)));
    const check = (maxAge) => loading.withPermit(
      gen(function* () {
        const next = yield* load(maxAge);
        if (!equals(snapshot, next)) yield* apply(next);
      })
    );
    const explain = (event) => gen(function* () {
      if (event.response.status !== 401 && event.response.status !== 403) return;
      yield* check(seconds(30));
      const status = reported;
      if (!status) return;
      void event.response.body?.cancel();
      event.response = Response.json(
        {
          error: {
            type: "authentication_error",
            message: `${status.message}.`
          }
        },
        { status: event.response.status }
      );
    });
    const guard = fn("OpencodePlugin.guard")(function* (next) {
      yield* forEach(explainers, (registration) => registration.dispose, { discard: true });
      explainers = yield* forEach(
        next.connection ? /* @__PURE__ */ new Set([ID$2.opencode, ...Object.keys(next.remote?.providers ?? {})]) : [],
        (providerID) => ctx.session.hook("http.response", explain, { providerID }).pipe(provide(scope))
      );
    });
    yield* guard(snapshot);
    const polling = yield* make();
    const nextPoll = gen(function* () {
      const jitter = yield* nextIntBetween(0, toMillis(pollJitter));
      return millis(toMillis(pollInterval) + jitter);
    });
    const poll2 = fnUntraced(function* () {
      if (!snapshot.connection) return yield* clear(polling);
      yield* run(
        polling,
        nextPoll.pipe(flatMap(sleep), andThen(check()), forever),
        { onlyIfMissing: true }
      );
    });
    yield* onSwitch("opencode", refresh().pipe(andThen(poll2())));
    yield* poll2();
  })
});
function fetchConfig(http, value) {
  return request(http, {
    url: `${server(value)}/api/v2/config`,
    headers: headers(value)
  }).pipe(
    flatMap(
      (response) => gen(function* () {
        if (response.status === 404) return void 0;
        if (response.status === 401) {
          const body2 = yield* schemaBodyJson$1(Unauthorized)(response).pipe(option);
          if (isSome(body2)) return yield* new SignedOutError();
        }
        if (response.status === 403) {
          const body2 = yield* schemaBodyJson$1(SsoRequired)(response).pipe(option);
          if (isSome(body2))
            return yield* new SsoRequiredError({
              organization: organizationName(value),
              url: yield* ssoUrl(server(value), body2.value.connectionId)
            });
        }
        const watches = response.headers[header] !== void 0;
        const lists = response.headers[listsHeader] !== void 0;
        const artifacts = response.headers[header$1] !== void 0;
        const body = yield* filterStatusOk(response).pipe(flatMap((ok) => ok.json));
        return { ...yield* decodeUnknownEffect(Remote)(body), watches, lists, artifacts };
      })
    ),
    scoped,
    // A Console that accepts the connection but never answers would otherwise hold the load, including the one at
    // startup, indefinitely. A timeout is a transient failure, which `SharedCache` retries.
    timeout(seconds(5))
  );
}
function fetchList(http, value, path, schema) {
  return request(http, {
    url: `${server(value)}${path}`,
    headers: headers(value)
  }).pipe(
    flatMap(
      (response) => gen(function* () {
        if (response.status === 404) return void 0;
        if (response.status === 403 && isNone(yield* schemaBodyJson$1(SsoRequired)(response).pipe(option)))
          return void 0;
        return yield* schemaBodyJson$1(schema)(yield* filterStatusOk(response));
      })
    ),
    scoped,
    timeout(seconds(5))
  );
}
function ssoUrl(server, connectionID) {
  return normalizeServer(server).pipe(
    map((base) => {
      const redirectTo = `${new URL(base).pathname.replace(/\/+$/, "")}/`;
      return `${base}/auth/sso/${encodeURIComponent(connectionID)}/start?redirectTo=${encodeURIComponent(redirectTo)}`;
    })
  );
}
function connectionStatus(cause) {
  if (cause instanceof SsoRequiredError)
    return {
      status: "needs_auth",
      message: ssoMessage(cause.organization),
      url: cause.url
    };
  if (cause instanceof SignedOutError || cause instanceof AuthorizationError && cause.cause instanceof SignedOutError)
    return { status: "needs_auth", message: signedOutMessage };
  return void 0;
}
function workspaceKey(connection, credential2) {
  return JSON.stringify([
    server(credential2),
    key(connection),
    credential2.metadata?.orgID
  ]);
}
function organizationName(credential2) {
  return typeof credential2.metadata?.orgName === "string" ? credential2.metadata.orgName : void 0;
}
const MAX_REDIRECTS = 5;
const REDIRECT_STATUSES = /* @__PURE__ */ new Set([301, 302, 303, 307, 308]);
const CREDENTIAL_HEADERS = /* @__PURE__ */ new Set(["authorization", "cookie", "proxy-authorization", "x-org-id"]);
function follow(http, request, redirects = 0) {
  return withScope(http).execute(request).pipe(
    provideService(RequestInit, { redirect: "manual" }),
    flatMap((response) => {
      const location = response.headers.location;
      if (!REDIRECT_STATUSES.has(response.status) || !location) return filterStatusOk(response);
      if (redirects >= MAX_REDIRECTS) return fail(new Error(`Too many redirects (more than ${MAX_REDIRECTS})`));
      return flatMap(
        redirectTarget(request, location),
        (target) => (
          // Release this hop's connection before the next request instead of holding it until the download ends.
          stream(succeed(response)).pipe(
            runDrain,
            // The redirect's own body is irrelevant, so failing to read it must not fail the download.
            ignore,
            andThen(follow(http, redirected(request, target, response.status), redirects + 1))
          )
        )
      );
    })
  );
}
function redirectTarget(request, location) {
  return try_({
    try: () => {
      const target = new URL(location, request.url);
      if (target.protocol !== "http:" && target.protocol !== "https:")
        throw new Error(`redirect to unsupported protocol ${target.protocol}`);
      return target;
    },
    catch: (cause) => cause instanceof Error ? cause : new Error(String(cause))
  });
}
function redirected(request, target, status) {
  const get2 = status === 303 || (status === 301 || status === 302) && request.method === "POST";
  const headers = target.origin === new URL(request.url).origin ? request.headers : Object.fromEntries(Object.entries(request.headers).filter(([name]) => !CREDENTIAL_HEADERS.has(name)));
  return make$4(get2 ? "GET" : request.method)(target.href, {
    headers,
    body: get2 ? empty : request.body
  });
}
function downloadSkill(http, server, slug, headers) {
  return gen(function* () {
    if (!isSafeSegment(slug)) return yield* fail(new Error(`unsafe skill slug: ${slug}`));
    const bundle = yield* follow(
      http,
      get$1(`${server}/api/v2/skills/${encodeURIComponent(slug)}`).pipe(
        acceptJson,
        setHeaders(headers)
      )
    ).pipe(flatMap(schemaBodyJson$1(SkillBundle)), scoped, timeout("30 seconds"));
    if (bundle.slug !== slug) return yield* fail(new Error(`expected skill ${slug}, received ${bundle.slug}`));
    const unsafe = bundle.files.find((file) => !isSafeRelativePath(file.path));
    if (unsafe) return yield* fail(new Error(`unsafe skill file path: ${unsafe.path}`));
    const main = bundle.files.find((file) => file.path === "SKILL.md");
    if (!main) return yield* fail(new Error(`skill ${slug} has no SKILL.md`));
    const parsed = parse(`/${slug}`, `/${slug}/SKILL.md`, main.content);
    if (parsed._tag !== "Parsed") return yield* fail(new Error(`skill ${slug} has an invalid SKILL.md`));
    return {
      skill: { ...parsed.skill, path: AbsolutePath.make(uri(slug, "SKILL.md")) },
      files: Object.fromEntries(
        bundle.files.filter((file) => file.path !== "SKILL.md").map((file) => [file.path, file.content])
      )
    };
  });
}
function normalizeServer(input) {
  return try_({
    try: () => {
      if (typeof input !== "string") throw new Error("expected string");
      const url = new URL(input);
      if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("expected HTTP(S)");
      return `${url.origin}${url.pathname.replace(/\/+$/, "")}`;
    },
    catch: (cause) => new Error(`Invalid OpenCode server URL: ${cause instanceof Error ? cause.message : String(cause)}`)
  });
}
function poll(http, server, deviceCode, interval) {
  const loop = (wait) => gen(function* () {
    yield* sleep(wait);
    const result = yield* post(
      http,
      `${server}/auth/device/token`,
      {
        grant_type: "urn:ietf:params:oauth:grant-type:device_code",
        device_code: deviceCode,
        client_id: clientID
      },
      DeviceToken,
      false
    );
    if ("access_token" in result) return yield* credential(http, server, result);
    if (result.error === "authorization_pending") return yield* loop(wait);
    if (result.error === "slow_down") {
      return yield* loop(sum(wait, seconds(5)));
    }
    return yield* fail(new Error(`Device authorization failed: ${result.error}`));
  });
  return loop(interval);
}
function credential(http, server, token) {
  return gen(function* () {
    const [user, orgs] = yield* all(
      [
        get(http, `${server}/api/user`, token.access_token, User),
        get(http, `${server}/api/orgs`, token.access_token, ArraySchema(Org))
      ],
      { concurrency: 2 }
    );
    const org = token.org_id == null ? orgs.toSorted((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id))[0] : orgs.find((org2) => org2.id === token.org_id);
    if (token.org_id != null && !org) {
      return yield* fail(new Error(`OpenCode organization not found: ${token.org_id}`));
    }
    return OAuth.make({
      type: "oauth",
      methodID,
      access: token.access_token,
      refresh: token.refresh_token,
      expires: Date.now() + token.expires_in * 1e3,
      metadata: {
        server,
        accountID: user.id,
        email: user.email,
        orgID: org?.id,
        orgName: org?.name
      }
    });
  });
}
function get(http, url, token, schema) {
  return filterStatusOk$1(http).execute(get$1(url).pipe(acceptJson, bearerToken(token))).pipe(flatMap(schemaBodyJson$1(schema)));
}
function post(http, url, body, schema, statusOk = true) {
  return send(http, url, body).pipe(
    flatMap((response) => statusOk ? filterStatusOk(response) : succeed(response)),
    flatMap(schemaBodyJson$1(schema))
  );
}
function send(http, url, body) {
  return post$1(url).pipe(
    acceptJson,
    schemaBodyJson(Record(String$1, Union([String$1, Boolean$1])))(body),
    flatMap((request) => http.execute(request))
  );
}

export { OpencodePlugin };
