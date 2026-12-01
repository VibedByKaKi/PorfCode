import * as RequestExecutor from "./executor.mjs";
import '../schema/ids.mjs';
import { timeoutConfig, DEFAULT_HTTP_TIMEOUT_MS, DEFAULT_CHUNK_TIMEOUT_MS } from '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import { AIError, TransportError, HttpContext, HttpRateLimitDetails } from '../schema/errors.mjs';
import { classifyProviderFailure, providerErrorMessage } from '../provider-error.mjs';
import { Service, composeMiddleware, CurrentMiddleware, CurrentTimeout, httpError, rootCause, headerDetails, CurrentTls } from './executor-service.mjs';
export { responseBytes, responseHttp, responseStream, responseText } from './executor-service.mjs';
import { effect, provide as provide$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, provideService, mapError, timeoutOrElse, fail, succeed, map, sleep, andThen, result, provide } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { HttpClient, execute } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClient.mjs';
import { currentTimeMillis } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';
import { millis, infinity, min, isFinite, toMillis } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';
import { catchIf, empty, timeoutOrElse as timeoutOrElse$1, fail as fail$1, unwrap, interruptWhen, toReadableStreamEffect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { fromWeb } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientResponse.mjs';
import { HttpClientError, DecodeError } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientError.mjs';
import { TimeoutError } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';
import { fromInput } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/Headers.mjs';
import { layer as layer$1, Fetch } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/FetchHttpClient.mjs';

const normalizedHeaders = (headers) => Object.fromEntries(Object.entries(headers).map(([key, value]) => [key.toLowerCase(), value]));
const clampRetryAfterMs = (millis) => Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.ceil(millis)));
const retryAfterMs = (headers) => {
  const millis = Number(headers["retry-after-ms"]);
  if (Number.isFinite(millis)) return clampRetryAfterMs(millis);
  const value = headers["retry-after"];
  if (!value) return void 0;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return clampRetryAfterMs(seconds * 1e3);
  const date = Date.parse(value);
  if (!Number.isNaN(date)) return clampRetryAfterMs(date - Date.now());
  return void 0;
};
const addRateLimitValue = (target, key, value) => {
  if (key.length > 0) target[key] = value;
};
const rateLimitDetails = (headers, retryAfter) => {
  const limit = {};
  const remaining = {};
  const reset = {};
  Object.entries(headers).forEach(([name, value]) => {
    const openaiLimit = /^x-ratelimit-limit-(.+)$/.exec(name)?.[1];
    if (openaiLimit) return addRateLimitValue(limit, openaiLimit, value);
    const openaiRemaining = /^x-ratelimit-remaining-(.+)$/.exec(name)?.[1];
    if (openaiRemaining) return addRateLimitValue(remaining, openaiRemaining, value);
    const openaiReset = /^x-ratelimit-reset-(.+)$/.exec(name)?.[1];
    if (openaiReset) return addRateLimitValue(reset, openaiReset, value);
    const anthropic = /^anthropic-ratelimit-(.+)-(limit|remaining|reset)$/.exec(name);
    if (!anthropic) return;
    if (anthropic[2] === "limit") return addRateLimitValue(limit, anthropic[1], value);
    if (anthropic[2] === "remaining") return addRateLimitValue(remaining, anthropic[1], value);
    return addRateLimitValue(reset, anthropic[1], value);
  });
  if (retryAfter === void 0 && Object.keys(limit).length === 0 && Object.keys(remaining).length === 0 && Object.keys(reset).length === 0)
    return void 0;
  return new HttpRateLimitDetails({
    retryAfterMs: retryAfter,
    limit: Object.keys(limit).length === 0 ? void 0 : limit,
    remaining: Object.keys(remaining).length === 0 ? void 0 : remaining,
    reset: Object.keys(reset).length === 0 ? void 0 : reset
  });
};
const MAX_BODY_CHARS = 2e3;
const requestTarget = (url) => {
  const parsed = URL.parse(url);
  return parsed ? `${parsed.origin}${parsed.pathname}` : url.split(/[?#]/)[0];
};
const providerMessage = (request, status, body) => {
  const fallback = `Provider request failed with HTTP ${status}`;
  const text = body?.trim() ?? "";
  const message = providerErrorMessage(text);
  if (message) return message;
  if (!text || /^<(?:!doctype|html)/i.test(text)) return `${fallback} (${request.method} ${requestTarget(request.url)})`;
  return `${fallback}: ${text.length > MAX_BODY_CHARS ? `${text.slice(0, MAX_BODY_CHARS)}…` : text}`;
};
const statusError = (response) => gen(function* () {
  if (response.status < 400) return response;
  const result$1 = yield* response.text.pipe(result);
  return yield* httpFailure({
    message: providerMessage(
      response.request,
      response.status,
      result$1._tag === "Success" ? result$1.success : void 0
    ),
    url: response.request.url,
    status: response.status,
    responseHeaders: headerDetails(response.headers),
    responseBody: result$1._tag === "Success" ? result$1.success : void 0,
    cause: result$1._tag === "Failure" ? rootCause(result$1.failure) : void 0
  });
});
const httpFailure = (input) => {
  const headers = normalizedHeaders(fromInput(input.responseHeaders));
  const retryAfter = retryAfterMs(headers);
  const rateLimit = rateLimitDetails(headers, retryAfter);
  return new AIError({
    reason: classifyProviderFailure({
      message: input.message,
      status: input.status,
      data: input.data,
      rawBody: input.responseBody,
      retryAfterMs: retryAfter,
      rateLimit,
      cause: input.cause,
      http: input.status === void 0 || input.url === void 0 ? void 0 : new HttpContext({ url: input.url, status: input.status, headers })
    })
  });
};
const timeoutDuration = (value, fallback = DEFAULT_HTTP_TIMEOUT_MS) => value === false ? infinity : millis(value ?? fallback);
const timeoutError = (url, operation, message, http) => new AIError({
  reason: new TransportError({
    message,
    transport: "http",
    operation,
    code: "Timeout",
    url,
    http
  })
});
const bodyTimeoutError = (response, message) => new HttpClientError({
  reason: new DecodeError({
    request: response.request,
    response,
    cause: new TimeoutError(message)
  })
});
const NO_BODY = /* @__PURE__ */ new Set([101, 204, 205, 304]);
const withBodyTimeouts = (raw, limits) => {
  if (NO_BODY.has(raw.status) || !isFinite(limits.chunk) && limits.deadline === void 0)
    return succeed(raw);
  const chunked = raw.stream.pipe(
    catchIf(
      (error) => error.reason._tag === "EmptyBodyError",
      () => empty
    ),
    timeoutOrElse$1({
      duration: limits.chunk,
      orElse: () => fail$1(bodyTimeoutError(raw, "Timed out waiting for response data"))
    })
  );
  const deadline = limits.deadline;
  const body = deadline === void 0 ? chunked : unwrap(
    map(
      currentTimeMillis,
      (now) => chunked.pipe(
        interruptWhen(
          sleep(millis(Math.max(0, deadline - now))).pipe(
            andThen(fail(bodyTimeoutError(raw, "Timed out waiting for the response to complete")))
          )
        )
      )
    )
  );
  return toReadableStreamEffect(body).pipe(
    map(
      (readable) => fromWeb(raw.request, new Response(readable, { status: raw.status, headers: raw.headers }))
    )
  );
};
const layer = effect(
  Service,
  gen(function* () {
    const http = yield* HttpClient;
    const executeOnce = (request, middleware2, timeout) => gen(function* () {
      const started = yield* currentTimeMillis;
      const limits = timeoutConfig(timeout);
      const total = limits.total ? millis(limits.total) : infinity;
      const headersLimit = min(timeoutDuration(limits.headers), total);
      const send = !middleware2 ? http.execute(request).pipe(mapError((error) => httpError({ error, request, operation: "request" }))) : middleware2(
        request,
        (input) => http.execute(input).pipe(mapError((cause) => cause instanceof Error ? cause : new Error(String(cause))))
      ).pipe(mapError((error) => httpError({ error, request, operation: "request" })));
      const raw = yield* send.pipe(
        timeoutOrElse({
          duration: headersLimit,
          orElse: () => fail(timeoutError(request.url, "request", "Timed out waiting for response headers"))
        })
      );
      const deadline = isFinite(total) ? started + toMillis(total) : void 0;
      const response = yield* withBodyTimeouts(raw, {
        chunk: timeoutDuration(limits.chunk, DEFAULT_CHUNK_TIMEOUT_MS),
        deadline
      });
      return yield* statusError(response);
    });
    return Service.of({
      // Scoped middleware and timeouts are cleared while the request runs, so a request a middleware makes itself
      // isn't wrapped again and starts with default timeouts.
      execute: (request, next) => gen(function* () {
        const middleware2 = composeMiddleware(yield* CurrentMiddleware, next);
        const timeout = yield* CurrentTimeout;
        return yield* executeOnce(request, middleware2, timeout).pipe(
          provideService(CurrentMiddleware, void 0),
          provideService(CurrentTimeout, void 0)
        );
      })
    });
  })
);
const fetchLayer = layer.pipe(provide$1(layer$1));
const withTls = (execute, tls) => tls ? (request, middleware2) => execute(request, middleware2).pipe(provideService(CurrentTls, tls)) : execute;
const withTimeout = (execute, timeout) => timeout === void 0 ? execute : (request, middleware2) => execute(request, middleware2).pipe(provideService(CurrentTimeout, timeout));
const withFetch = (fetch, middleware2) => {
  if (fetch === void 0) return middleware2;
  const send = (request) => execute(request).pipe(
    provide(layer$1),
    provideService(Fetch, fetch)
  );
  return middleware2 === void 0 ? send : (request) => middleware2(request, send);
};

export { CurrentMiddleware, CurrentTimeout, CurrentTls, Service, composeMiddleware, fetchLayer, httpFailure, layer, withFetch, withTimeout, withTls };
