import { withTimeout } from '../route/executor.mjs';
import '../schema/ids.mjs';
import '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import { AIError, InvalidRequestError, InvalidProviderOutputError } from '../schema/errors.mjs';
import { encodeJson } from '../utils/json.mjs';
import { fn, gen, mapError, map } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { currentTimeMillis } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';
import { String, decodeEffect, fromJsonString, Struct, Number } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { Service, responseHttp, responseText } from '../route/executor-service.mjs';
import { post as post$1, setHeaders, setHeader, bearerToken, bodyFormData, bodyText } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientRequest.mjs';
import { value } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Redacted.mjs';

const OPENAI_BASE_URL = "https://api.openai.com/v1";
const XAI_BASE_URL = "https://api.x.ai/v1";
const GOOGLE_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";
const engines = [
  { id: "openai-live", provider: "openai", api: "live", transports: ["webrtc"] },
  { id: "openai-realtime", provider: "openai", api: "realtime", transports: ["webrtc", "websocket"] },
  { id: "xai-realtime", provider: "xai", api: "realtime", transports: ["websocket"] },
  { id: "gemini-live", provider: "google", api: "bidi-generate-content", transports: ["websocket"] }
];
const connect = fn("Realtime.connect")(function* (input) {
  const resolved = input.engine;
  if (!resolved.transports.some((type) => type === input.transport.type))
    return yield* invalidRequest(`${input.model} only supports ${resolved.transports.join(", ")} transport`);
  const session = { ...input.session, model: input.model };
  switch (resolved.id) {
    case "openai-live": {
      const data = yield* post(
        resolved.id,
        `${input.baseURL ?? OPENAI_BASE_URL}/live/sessions`,
        input.apiKey,
        { session, transport: input.transport },
        LiveSessionResponse,
        { headers: input.headers, timeout: input.timeout }
      );
      return { type: "webrtc", sdp: data.transport.sdp };
    }
    case "openai-realtime": {
      if (input.transport.type === "websocket")
        return yield* clientSecret(
          resolved.id,
          OPENAI_BASE_URL,
          input.model,
          input.apiKey,
          {
            expires_after: { anchor: "created_at", seconds: 60 },
            session
          },
          input.timeout
        );
      const form = new FormData();
      form.append("sdp", input.transport.sdp);
      form.append("session", encodeJson(session));
      const query = input.transport.dcid === void 0 ? "" : `?dcid=${input.transport.dcid}`;
      const sdp = yield* post(
        resolved.id,
        `${OPENAI_BASE_URL}/realtime/calls${query}`,
        input.apiKey,
        form,
        String,
        { timeout: input.timeout }
      );
      return { type: "webrtc", sdp };
    }
    case "xai-realtime":
      return yield* clientSecret(
        resolved.id,
        XAI_BASE_URL,
        input.model,
        input.apiKey,
        {
          expires_after: { seconds: 60 }
        },
        input.timeout
      );
    case "gemini-live": {
      const now = yield* currentTimeMillis;
      const expiresAt = now + 6e4;
      const data = yield* post(
        resolved.id,
        `${GOOGLE_BASE_URL}/auth_tokens`,
        input.apiKey,
        {
          uses: 1,
          expireTime: new Date(now + 30 * 6e4).toISOString(),
          newSessionExpireTime: new Date(expiresAt).toISOString(),
          bidiGenerateContentSetup: { ...input.session, model: `models/${input.model}` }
        },
        AuthTokenResponse,
        { authHeader: "x-goog-api-key", timeout: input.timeout }
      );
      return {
        type: "websocket",
        url: "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained",
        token: data.name,
        expiresAt: Math.floor(expiresAt / 1e3)
      };
    }
  }
});
const Realtime = {
  engines,
  connect
};
const LiveSessionResponse = fromJsonString(
  Struct({
    transport: Struct({ sdp: String })
  })
);
const ClientSecretResponse = fromJsonString(
  Struct({
    value: String,
    expires_at: Number
  })
);
const AuthTokenResponse = fromJsonString(
  Struct({
    name: String
  })
);
const invalidRequest = (message) => new AIError({ reason: new InvalidRequestError({ message }) });
const post = (route, url, apiKey, body, response, options = {}) => gen(function* () {
  const executor = yield* Service;
  const res = yield* withTimeout(
    executor.execute,
    options.timeout
  )(
    post$1(url).pipe(
      setHeaders(options.headers ?? {}),
      options.authHeader ? setHeader(options.authHeader, value(apiKey)) : bearerToken(apiKey),
      body instanceof FormData ? bodyFormData(body) : bodyText(encodeJson(body), "application/json")
    )
  );
  const http = responseHttp(res);
  const fail = (message, cause, raw) => new AIError({ reason: new InvalidProviderOutputError({ route, message, body: raw, http, cause }) });
  const text = yield* responseText(res);
  return yield* decodeEffect(response)(text).pipe(
    mapError((cause) => fail(`${route} returned an invalid response`, cause, text))
  );
});
const clientSecret = (route, baseURL, model, apiKey, body, timeout) => post(route, `${baseURL}/realtime/client_secrets`, apiKey, body, ClientSecretResponse, { timeout }).pipe(
  map(
    (data) => ({
      type: "websocket",
      url: `${baseURL.replace(/^http/, "ws")}/realtime?model=${encodeURIComponent(model)}`,
      token: data.value,
      expiresAt: data.expires_at
    })
  )
);

export { Realtime, connect, engines };
