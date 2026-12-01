import { define } from '../../../../plugin/src/effect/plugin.mjs';
import { useragent } from '../../app.mjs';
import { Service, OAuth } from '../../credential.mjs';
import { MethodID, ID as ID$1 } from '../../integration.mjs';
import { ID } from '../../provider.mjs';
import { Struct, String, optional, Number as Number$1, decodeUnknownOption, fromJsonString, decodeUnknownSync } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, forEach, void as void_, flatMap, map, fail, timeout, promise, gen, orElseSucceed, sleep, andThen, succeed, tryPromise } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { mergeOverlay } from '../../aisdk-native.mjs';
import { currentTimeMillis } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';
import { getOrUndefined } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const clientID = "b1a00492-073a-47ea-816f-4c329264a828";
const issuer = "https://auth.x.ai/oauth2";
const deviceGrant = "urn:ietf:params:oauth:grant-type:device_code";
const scope = "openid profile email offline_access grok-cli:access api:access";
const pollingSafetyMargin = 3e3;
const browserMethodID = MethodID.make("browser");
const deviceMethodID = MethodID.make("device");
const providerID = ID.make("xai");
const Token = Struct({
  access_token: String,
  refresh_token: optional(String),
  expires_in: optional(Number$1)
});
const Device = Struct({
  device_code: String,
  user_code: String,
  verification_uri: String,
  verification_uri_complete: optional(String),
  expires_in: optional(Number$1),
  interval: optional(Number$1)
});
const DeviceError = Struct({
  error: optional(String),
  error_description: optional(String)
});
const decodeDeviceError = decodeUnknownOption(fromJsonString(DeviceError));
const device = (app) => ({
  integrationID: ID$1.make("xai"),
  method: {
    id: deviceMethodID,
    type: "oauth",
    label: "SuperGrok Subscription"
  },
  authorize: () => request(
    `${issuer}/device/code`,
    {
      method: "POST",
      headers: headers(app),
      body: new URLSearchParams({ client_id: clientID, scope, referrer: "opencode" }).toString()
    },
    Device
  ).pipe(
    flatMap(
      (value) => currentTimeMillis.pipe(
        map((created) => {
          const lifetime = positiveSeconds(value.expires_in, 0);
          return {
            mode: "auto",
            url: value.verification_uri_complete ?? value.verification_uri,
            instructions: `Open ${value.verification_uri} on any device and enter code: ${value.user_code}`,
            ...lifetime ? { expiresAt: created + lifetime * 1e3 } : {},
            callback: poll(value, app).pipe(flatMap((tokens) => credential(deviceMethodID, tokens)))
          };
        })
      )
    )
  ),
  refresh: (value) => refresh(deviceMethodID, value, app),
  revoke: (value) => revoke(value, app)
});
const XAIPlugin = define({
  id: "opencode.provider.xai",
  effect: fn(function* (ctx) {
    const credentials = yield* Service;
    yield* forEach(
      yield* credentials.list(ID$1.make("xai")),
      (credential2) => {
        if (credential2.value.type !== "oauth" || credential2.value.methodID !== browserMethodID) return void_;
        return credentials.update(credential2.id, {
          value: OAuth.make({ ...credential2.value, methodID: deviceMethodID })
        });
      },
      { discard: true }
    );
    yield* ctx.integration.transform((editor) => {
      editor.update("xai", (integration) => {
        integration.name = "xAI";
      });
      editor.method.update(device(ctx.app));
      editor.method.update({ integrationID: "xai", method: { type: "key", label: "Manually enter API Key" } });
    });
    yield* ctx.provider.transform((providers) => {
      if (!providers.get(providerID)) return;
      providers.update(providerID, (provider) => {
        provider.settings = mergeOverlay(provider.settings, {
          transport: provider.settings?.transport ?? "websocket"
        });
      });
    });
  })
});
function refresh(methodID, value, app) {
  return request(
    `${issuer}/token`,
    {
      method: "POST",
      headers: headers(app),
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: value.refresh,
        client_id: clientID
      }).toString()
    },
    Token
  ).pipe(flatMap((tokens) => credential(methodID, tokens, value.refresh, value.metadata)));
}
function revoke(value, app, url = `${issuer}/revoke`) {
  return send(url, {
    method: "POST",
    headers: headers(app),
    body: new URLSearchParams({
      token: value.refresh,
      token_type_hint: "refresh_token",
      client_id: clientID
    }).toString()
  }).pipe(
    flatMap(
      (response) => response.ok ? void_ : fail(new Error(`xAI revocation failed (${response.status})`))
    ),
    // Removal waits on this, so give up quickly; an unrevoked token just expires unused.
    timeout("5 seconds")
  );
}
function poll(device2, app) {
  return gen(function* () {
    const started = yield* currentTimeMillis;
    const expires = started + positiveSeconds(device2.expires_in, 300) * 1e3;
    const loop = (interval) => gen(function* () {
      if ((yield* currentTimeMillis) >= expires) {
        return yield* fail(new Error("xAI device authorization timed out"));
      }
      const response = yield* send(`${issuer}/token`, {
        method: "POST",
        headers: headers(app),
        body: new URLSearchParams({
          grant_type: deviceGrant,
          client_id: clientID,
          device_code: device2.device_code
        }).toString()
      });
      if (response.ok) return yield* decode(response, Token);
      const error = yield* promise(() => response.text()).pipe(
        map((body) => getOrUndefined(decodeDeviceError(body))),
        orElseSucceed(() => void 0)
      );
      if (error?.error === "authorization_pending") {
        return yield* sleep(interval + pollingSafetyMargin).pipe(andThen(loop(interval)));
      }
      if (error?.error === "slow_down") {
        const next = interval + 5e3;
        return yield* sleep(next + pollingSafetyMargin).pipe(andThen(loop(next)));
      }
      if (error?.error === "access_denied" || error?.error === "authorization_denied") {
        return yield* fail(new Error("xAI device authorization was denied"));
      }
      if (error?.error === "expired_token") {
        return yield* fail(new Error("xAI device code expired - please re-run login"));
      }
      const detail = error?.error_description ?? error?.error;
      return yield* fail(
        new Error(`xAI device token exchange failed (${response.status})${detail ? `: ${detail}` : ""}`)
      );
    });
    return yield* loop(Math.max(positiveSeconds(device2.interval, 5) * 1e3, 1e3));
  });
}
function request(url, init, schema) {
  return send(url, init).pipe(
    flatMap((response) => {
      if (response.ok) return decode(response, schema);
      return promise(() => response.text()).pipe(
        flatMap(
          (detail) => fail(new Error(`xAI request failed (${response.status})${detail ? `: ${detail}` : ""}`))
        )
      );
    })
  );
}
function send(url, init) {
  return tryPromise({
    try: (signal) => fetch(url, { ...init, signal }),
    catch: (cause) => cause
  });
}
function decode(response, schema) {
  return promise(() => response.json()).pipe(map(decodeUnknownSync(schema)));
}
function credential(methodID, tokens, currentRefresh, metadata) {
  const refresh2 = tokens.refresh_token ?? currentRefresh;
  if (!refresh2) return fail(new Error("xAI token response is missing refresh_token"));
  return succeed(
    OAuth.make({
      type: "oauth",
      methodID,
      refresh: refresh2,
      access: tokens.access_token,
      expires: tokenExpiration(tokens),
      metadata
    })
  );
}
function tokenExpiration(tokens) {
  if (tokens.expires_in) return Date.now() + positiveSeconds(tokens.expires_in, 3600) * 1e3;
  const payload = tokens.access_token.split(".")[1];
  if (!payload) return Date.now() + 3600 * 1e3;
  const claims = decodeUnknownOption(
    fromJsonString(Struct({ exp: optional(Number$1) }))
  )(Buffer.from(payload, "base64url").toString());
  const expiration = getOrUndefined(claims)?.exp;
  return expiration ? expiration * 1e3 : Date.now() + 3600 * 1e3;
}
function headers(app) {
  return {
    "Content-Type": "application/x-www-form-urlencoded",
    Accept: "application/json",
    "User-Agent": useragent(app)
  };
}
function positiveSeconds(value, fallback) {
  const seconds = Number(value);
  return Number.isFinite(seconds) && seconds > 0 ? seconds : fallback;
}

export { XAIPlugin, revoke };
