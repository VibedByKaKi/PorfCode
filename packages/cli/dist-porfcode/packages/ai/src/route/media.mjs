import * as MediaRoute from "./media.mjs";
import { toEffect } from './auth.mjs';
import { render, trimBaseUrl } from './endpoint.mjs';
import { withTimeout, withTls, withFetch } from './executor.mjs';
import '../media.mjs';
import '../schema/ids.mjs';
import { mergeTransport, mergeProviderOptions } from '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import { AIError, UnsupportedOperationError, AIErrorReason, InvalidRequestError } from '../schema/errors.mjs';
import { Generation } from '../generation.mjs';
import { isRetryable } from '../provider-error.mjs';
import { encodeJson } from '../utils/json.mjs';
import { sanitizeSurrogates } from '../utils/sanitize.mjs';
import { fn, map, succeed, flatMap, void as void_, fail, gen, asVoid, mapError as mapError$1, retry } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { make, setHeaders, bodyText, bodyUint8Array, bodyFormData } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientRequest.mjs';
import { fromInput, remove } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/Headers.mjs';
import { runCollect, unwrap, suspend, mapEffect, flattenIterable, concat, fromIterableEffect, mapError } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { decodeUnknownEffect, encodeSync } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { responseHttp, responseStream, CurrentMiddleware } from './executor-service.mjs';
import { max, min, exponential, spaced, recurs, jittered, setInputType, modifyDelay } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schedule.mjs';
import { min as min$1, max as max$1, millis, seconds } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';

const deployment = (input, auth) => ({ auth, baseURL: input.baseURL, transport: mergeTransport(input) });
const inline = (input) => {
  const transport = makeTransport(input);
  return {
    kind: "inline",
    id: input.protocol.id,
    provider: input.protocol.provider,
    protocol: input.protocol.id,
    generate: fn(`MediaRoute.generate`)(function* (request, execute) {
      const submitted = yield* transport.submit(
        request,
        { unsupported: input.protocol.unsupported, from: input.protocol.body.from },
        execute
      );
      return yield* input.protocol.response.decode(submitted.response, submitted.context);
    })
  };
};
const READ_RETRY_MAX_DELAY = seconds(30);
const READ_RETRY = max([
  min([exponential("1 second"), spaced(READ_RETRY_MAX_DELAY)]),
  recurs(8)
]).pipe(
  jittered,
  setInputType(),
  modifyDelay(
    ({ input, duration }) => succeed(
      min$1(
        input.reason._tag === "RateLimit" || input.reason._tag === "ProviderInternal" ? max$1(duration, millis(input.reason.retryAfterMs ?? 0)) : duration,
        READ_RETRY_MAX_DELAY
      )
    )
  )
);
const queued = (input) => {
  const transport = makeTransport(input);
  const protocol = input.protocol;
  const decodeToken = decodeUnknownEffect(protocol.token);
  const encodeToken = encodeSync(protocol.token);
  const generationRoute = (token, exchange, execute) => {
    const get = (path) => transport.call("GET", path, exchange, execute).pipe(
      retry({ schedule: READ_RETRY, while: isRetryable }),
      map((sent) => sent.response)
    );
    const poll = (operation) => get(operation.path(token)).pipe(
      flatMap(
        (response) => operation.decode(response, {
          token,
          get,
          credentials: (url) => gen(function* () {
            const headers = yield* transport.headers(url, exchange);
            if (headers === void 0) return {};
            return { headers, middleware: yield* CurrentMiddleware };
          })
        })
      )
    );
    const status = poll(protocol.status);
    const cancel = protocol.cancel;
    return {
      status,
      result: poll(protocol.result),
      cancel: cancel === void 0 ? void 0 : transport.call(cancel.method, cancel.path(token), exchange, execute).pipe(asVoid)
    };
  };
  const start = fn("MediaRoute.start")(function* (request, execute) {
    const submitted = yield* transport.submit(
      request,
      { unsupported: protocol.unsupported, prepare: protocol.start.prepare, from: protocol.start.body.from },
      execute
    );
    const started = yield* protocol.start.decode(submitted.response, submitted.context);
    const route = generationRoute(started.token, submitted.exchange, execute);
    return new Generation(route, encodeToken(started.token), started.snapshot);
  });
  const decode = (raw) => decodeToken(raw).pipe(
    mapError$1(
      (cause) => new AIError({
        reason: new InvalidRequestError({
          message: `${protocol.id} cannot resume a generation from this token`,
          cause
        })
      })
    )
  );
  const attach = (model, raw, execute) => decode(raw).pipe(map((token) => generationRoute(token, transport.exchange(model), execute)));
  const resume = fn("MediaRoute.resume")(function* (model, raw, execute) {
    const token = yield* decode(raw);
    const route = generationRoute(token, transport.exchange(model), execute);
    return new Generation(route, encodeToken(token), yield* route.status);
  });
  return { kind: "queued", id: protocol.id, provider: protocol.provider, protocol: protocol.id, start, resume, attach };
};
const stream = (input) => {
  const transport = makeTransport(input);
  const protocol = input.protocol;
  const events = (request, execute, mode) => unwrap(
    gen(function* () {
      const submitted = yield* transport.submit(
        { ...request, mode },
        { unsupported: protocol.unsupported, from: protocol.body.from },
        execute
      );
      const http = responseHttp(submitted.response);
      return suspend(() => {
        let state = protocol.initial();
        return protocol.frames(responseStream(submitted.response), submitted.context).pipe(
          mapEffect(
            (frame) => protocol.step(state, frame).pipe(
              map(([next, output]) => {
                state = next;
                return output;
              })
            )
          ),
          flattenIterable,
          concat(
            suspend(() => fromIterableEffect(protocol.finish(state, { ...submitted.context, http })))
          ),
          mapError(
            (error) => error.reason.http !== void 0 ? error : new AIError({
              reason: AIErrorReason.make({
                ...error.reason,
                message: error.reason.message,
                cause: error.reason.cause,
                http
              })
            })
          )
        );
      });
    })
  );
  return {
    kind: "stream",
    id: protocol.id,
    provider: protocol.provider,
    protocol: protocol.id,
    stream: (request, execute) => events(request, execute, "stream"),
    generate: (request, execute) => events(request, execute, "generate").pipe(runCollect, flatMap(input.collect))
  };
};
const makeTransport = (input) => {
  const authorize = toEffect(input.auth);
  const baseURL = (path) => new URL(`${trimBaseUrl(input.endpoint.baseURL ?? "")}${path}`);
  const send = fn("MediaRoute.send")(function* (call, fetch, execute) {
    const encoded = encode(call.body, call.headers);
    const url = call.url.toString();
    const headers = yield* authorize({
      request: call.request,
      method: call.method,
      url,
      body: encoded.text,
      headers: encoded.headers
    });
    const response = yield* withTimeout(
      withTls(execute, call.request.http?.tls),
      call.timeout
    )(
      encoded.apply(make(call.method)(url).pipe(setHeaders(headers))),
      withFetch(fetch)
    );
    return { response };
  });
  return {
    /** Route and model overlays; `start` additionally merges the request's own. */
    exchange: (model) => mergeTransport({ http: { headers: input.headers } }, model.transport),
    /** POST the protocol body to the route endpoint. */
    submit: fn("MediaRoute.submit")(function* (request, protocol, execute) {
      yield* rejectUnsupported(input.protocol.id, input.protocol.provider, request, protocol.unsupported);
      const http = mergeTransport({ http: { headers: input.headers } }, request.model.transport, request).http;
      const timeout = http?.timeout;
      const exchange = { http: { ...http, fetch: request.http?.fetch } };
      const providerOptions = mergeProviderOptions(request.model.providerOptions, request.providerOptions);
      const headers = fromInput(http?.headers);
      const prepared = protocol.prepare === void 0 ? request : yield* protocol.prepare(
        request,
        (path, body2) => send(
          { method: "POST", url: baseURL(path), headers, request: { ...request, http }, body: body2, timeout },
          request.http?.fetch,
          execute
        ).pipe(map((sent2) => sent2.response))
      );
      const resolved = {
        ...sanitizeSurrogates({ ...prepared, http, providerOptions }),
        model: request.model
      };
      const body = yield* protocol.from(resolved);
      const url = withQuery(
        withQuery(
          render(input.endpoint, { request: resolved, body }),
          body.type === "multipart" ? void 0 : body.query
        ),
        http?.query
      );
      const sent = yield* send(
        { method: "POST", url, headers, request: resolved, body, timeout },
        request.http?.fetch,
        execute
      );
      return { response: sent.response, context: { request: resolved, body }, exchange };
    }),
    /**
     * The headers a follow-up GET of `url` sends, for result URLs that only download with the same credentials. A URL
     * on another origin than the route's base URL gets undefined, so credentials never leave the provider's host.
     */
    headers: (url, exchange) => URL.canParse(url) && new URL(url).origin === baseURL("").origin ? authorize({
      request: { http: exchange.http },
      method: "GET",
      url,
      body: "",
      headers: fromInput(exchange.http?.headers)
    }).pipe(map((headers) => ({ ...headers }))) : succeed(void 0),
    /** Bodiless follow-up call (status, result, cancel) with the same auth and headers as `submit`. */
    call: (method, path, exchange, execute) => {
      const url = withQuery(/^https?:\/\//.test(path) ? new URL(path) : baseURL(path), exchange.http?.query);
      for (const [key, value] of Object.entries(input.endpoint.query ?? {})) url.searchParams.set(key, value);
      const headers = fromInput(exchange.http?.headers);
      return send(
        { method, url, headers, request: { http: exchange.http }, timeout: exchange.http?.timeout },
        exchange.http?.fetch,
        execute
      );
    }
  };
};
const withQuery = (url, query) => {
  for (const [key, value] of Object.entries(query ?? {})) {
    url.searchParams.delete(key);
    for (const item of typeof value === "string" ? [value] : value) url.searchParams.append(key, item);
  }
  return url;
};
const encode = (body, headers) => {
  if (body === void 0) return { text: "", headers, apply: (request) => request };
  if (body.type === "json") {
    const text = encodeJson(body.value);
    return { text, headers, apply: bodyText(text, "application/json") };
  }
  if (body.type === "binary")
    return {
      text: `[${body.contentType}]`,
      headers,
      apply: bodyUint8Array(body.value, body.contentType)
    };
  return {
    text: "[multipart/form-data]",
    // The HTTP client sets the multipart boundary; a caller-supplied content-type would corrupt it.
    headers: remove(headers, "content-type"),
    apply: bodyFormData(body.value)
  };
};
const rejectUnsupported = (route, provider, request, unsupported) => {
  const present = (unsupported ?? []).filter((field) => {
    const value = request[field];
    return Array.isArray(value) ? value.length > 0 : value !== void 0;
  });
  if (present.length === 0) return void_;
  return fail(
    new AIError({
      reason: new UnsupportedOperationError({
        operation: `media.${present[0]}`,
        provider,
        route,
        message: `${provider}/${route} does not support ${present.join(", ")}`
      })
    })
  );
};

export { deployment, inline, queued, stream };
