import { define } from '../../../../plugin/src/effect/plugin.mjs';
import { useragent } from '../../app.mjs';
import { OAuth } from '../../credential.mjs';
import { ID as ID$1, MethodID } from '../../integration.mjs';
import { key } from '../../integration/connection.mjs';
import { ID as ID$2, Family } from '../../model.mjs';
import { listenLoopback } from '../../oauth/loopback.mjs';
import { bootstrap } from '../../oauth/page.mjs';
import { ID } from '../../provider.mjs';
import { Service } from '../../shared-cache.mjs';
import { activeCredential } from './credential-settings.mjs';
import { start } from './refresh.mjs';
import { Struct, Array as ArraySchema, NonEmptyString, decodeUnknownOption, fromJsonString, optional, String } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, gen, fail, flatMap, timeout, orElseSucceed, mapError } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { filterStatusOk, HttpClient } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClient.mjs';
import { currentTimeMillis } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';
import { get, bearerToken, acceptJson, setHeader, post, bodyUrlParams } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientRequest.mjs';
import { schemaBodyJson } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpIncomingMessage.mjs';
import { make, doneUnsafe, await as _await } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Deferred.mjs';
import { getOrUndefined } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { fail as fail$1, succeed } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Exit.mjs';

const providerID = ID.make("digitalocean");
const integrationID = ID$1.make("digitalocean");
const methodID = MethodID.make("browser");
const clientID = "b1a6c5158156caac821fd1b30253ca8acb52454a48fa744420e41889cb589f82";
const authorizeEndpoint = "https://cloud.digitalocean.com/v1/oauth/authorize";
const revokeEndpoint = "https://cloud.digitalocean.com/v1/oauth/revoke";
const routersEndpoint = "https://api.digitalocean.com/v2/gen-ai/models/routers";
const callbackPort = 1456;
const callbackPath = "/auth/callback";
const tokenPath = "/auth/token";
const RoutersResponse = Struct({
  model_routers: ArraySchema(Struct({ name: NonEmptyString }))
});
const decodeCallback = decodeUnknownOption(
  fromJsonString(
    Struct({
      access_token: optional(String),
      expires_in: optional(String),
      state: optional(String),
      error: optional(String),
      error_description: optional(String)
    })
  )
);
const oauth = {
  integrationID,
  method: {
    id: methodID,
    type: "oauth",
    label: "Login with DigitalOcean"
  },
  authorize: () => gen(function* () {
    const state = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");
    const token = yield* make();
    const { port } = yield* listenLoopback({
      port: callbackPort,
      host: "localhost",
      inUse: (port2) => `DigitalOcean login needs local port ${port2}, but it is already in use. Stop the process using that port and try again.`,
      handler: (request, response) => {
        const url = new URL(request.url ?? "/", "http://localhost");
        if (request.method === "GET" && url.pathname === callbackPath) {
          response.writeHead(200, { "Content-Type": "text/html" }).end(bootstrap({ tokenPath, provider: "DigitalOcean" }));
          return;
        }
        if (request.method === "POST" && url.pathname === tokenPath) {
          const chunks = [];
          request.on("data", (chunk) => chunks.push(chunk));
          request.on("end", () => {
            const body = getOrUndefined(decodeCallback(Buffer.concat(chunks).toString("utf8")));
            const error = body?.error_description || body?.error;
            const access = body?.access_token;
            if (error || !access || body?.state !== state) {
              const message = error || (access ? "Invalid OAuth state" : "Missing access token");
              doneUnsafe(token, fail$1(new Error(message)));
              response.writeHead(400, { "Content-Type": "application/json" }).end(JSON.stringify({ error: message }));
              return;
            }
            const expires = Number.parseInt(body.expires_in ?? "0", 10);
            doneUnsafe(
              token,
              succeed({
                access,
                expiresIn: Number.isFinite(expires) && expires > 0 ? expires : 60 * 60 * 24 * 30
              })
            );
            response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ ok: true }));
          });
          return;
        }
        response.writeHead(404).end("Not found");
      }
    });
    const redirect = `http://localhost:${port}${callbackPath}`;
    return {
      mode: "auto",
      url: `${authorizeEndpoint}?${new URLSearchParams({
        response_type: "token",
        client_id: clientID,
        redirect_uri: redirect,
        scope: "genai:read inference:query",
        state
      })}`,
      instructions: "Complete authorization in your browser. This window will close automatically.",
      callback: gen(function* () {
        const payload = yield* _await(token);
        return OAuth.make({
          type: "oauth",
          methodID,
          access: payload.access,
          refresh: "",
          expires: (yield* currentTimeMillis) + payload.expiresIn * 1e3
        });
      })
    };
  })
};
const DigitalOceanPlugin = define({
  id: "opencode.provider.digitalocean",
  effect: fn(function* (ctx) {
    const cache = yield* Service;
    const http = filterStatusOk(yield* HttpClient);
    const discovered = yield* start({
      integrationID,
      initial: { routers: [] },
      active: ctx.integration.connection.active(integrationID),
      reload: ctx.provider.reload(),
      load: fn("DigitalOceanPlugin.load")(function* (current, options) {
        const { connection, credential } = yield* activeCredential(ctx, integrationID);
        if (!connection || credential?.type !== "oauth" || credential.methodID !== methodID)
          return { connection, value: { routers: [] }, poll: false };
        const key$1 = `digitalocean:${key(connection)}`;
        if (credential.expires !== 0 && credential.expires <= (yield* currentTimeMillis))
          return { connection, value: current.key === key$1 ? current : { key: key$1, routers: [] }, poll: false };
        const routers = yield* cache.get({
          key: key$1,
          ...options,
          load: gen(function* () {
            const latest = yield* ctx.integration.connection.resolve(connection);
            if (latest?.type !== "oauth" || latest.methodID !== methodID)
              return yield* fail(new Error("DigitalOcean connection has no OAuth credential"));
            const response = yield* http.execute(
              get(routersEndpoint).pipe(
                bearerToken(latest.access),
                acceptJson,
                setHeader("User-Agent", useragent(ctx.app))
              )
            ).pipe(flatMap(schemaBodyJson(RoutersResponse)), timeout("10 seconds"));
            return response.model_routers.toSorted((a, b) => a.name.localeCompare(b.name));
          })
        }).pipe(orElseSucceed(() => []));
        return { connection, value: { key: key$1, routers } };
      })
    });
    yield* ctx.integration.transform((draft) => {
      draft.method.update({
        ...oauth,
        // Implicit-flow sign-ins have no refresh token, so the access token is what gets revoked.
        revoke: (value) => http.execute(
          post(revokeEndpoint).pipe(
            bearerToken(value.access),
            bodyUrlParams({ token: value.access })
          )
        ).pipe(
          mapError((cause) => new Error("DigitalOcean revocation failed", { cause })),
          // Removal waits on this, so give up quickly; an unrevoked token just expires unused.
          timeout("5 seconds")
        )
      });
    });
    yield* ctx.provider.transform((evt) => {
      if (!evt.get(providerID)) return;
      for (const router of discovered.current.routers) {
        const id = `router:${router.name}`;
        if (evt.get(providerID)?.models.has(ID$2.make(id))) continue;
        evt.models.update(providerID, id, (draft) => {
          draft.name = router.name;
          draft.family = Family.make("digitalocean-inference-routers");
          draft.capabilities = { tools: true, input: ["text"], output: ["text"] };
          draft.limit = { context: 128e3, output: 8192 };
        });
      }
    });
  })
});

export { DigitalOceanPlugin };
