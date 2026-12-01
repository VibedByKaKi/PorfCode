import { AIError, TransportError, HttpContext } from '../schema/errors.mjs';
import { Service as Service$1, Reference } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { isHttpClientError } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientError.mjs';
import { isTimeoutError } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';
import { getOrUndefined } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { decodeUnknownOption, Struct, String, optionalKey, Unknown } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { mapError, map } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { mapError as mapError$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';

class RequestExecutorService extends Service$1()(
  "@opencode/AI/RequestExecutor"
) {
}
const Service = RequestExecutorService;
const CurrentTls = Reference("@opencode/AI/RequestExecutor/CurrentTls", {
  defaultValue: () => void 0
});
const CurrentTimeout = Reference(
  "@opencode/AI/RequestExecutor/CurrentTimeout",
  { defaultValue: () => void 0 }
);
const CurrentMiddleware = Reference(
  "@opencode/AI/RequestExecutor/CurrentMiddleware",
  { defaultValue: () => void 0 }
);
const composeMiddleware = (outer, inner) => {
  if (outer === void 0) return inner;
  if (inner === void 0) return outer;
  return (request, handler) => outer(request, (forwarded) => inner(forwarded, handler));
};
const headerDetails = (headers) => Object.fromEntries(Object.entries(headers).map(([name, value]) => [name, value]));
const responseHttp = (response) => new HttpContext({
  url: response.request.url,
  status: response.status,
  headers: headerDetails(response.headers)
});
const NativeTransportFailure = Struct({
  message: String,
  code: optionalKey(String),
  cause: optionalKey(Unknown)
});
const decodeNativeTransportFailure = decodeUnknownOption(NativeTransportFailure);
const nativeTransportFailure = (error) => {
  const failure = getOrUndefined(decodeNativeTransportFailure(error));
  if (!failure) return void 0;
  if (failure.code !== void 0) return failure;
  const cause = getOrUndefined(decodeNativeTransportFailure(failure.cause));
  if (cause?.code !== void 0) return cause;
  return failure;
};
const rootCause = (error) => isHttpClientError(error) && "cause" in error.reason && error.reason.cause !== void 0 ? rootCause(error.reason.cause) : error;
const CONNECTION_LOST = "Connection lost while reading the response";
const httpError = (input) => {
  const request = isHttpClientError(input.error) ? input.error.request : input.request;
  const transportError = (failure) => new AIError({
    reason: new TransportError({
      message: failure.message,
      cause: source,
      http: input.http,
      transport: "http",
      operation: input.operation,
      code: failure.code,
      url: request.url
    })
  });
  const source = rootCause(input.error);
  const native = nativeTransportFailure(source);
  const code = native?.code;
  const detail = code && native?.message && !native.message.includes(code) ? `${code}: ${native.message}` : native?.message;
  const message = detail ?? (input.error instanceof Error ? input.error.message : void 0);
  if (isTimeoutError(input.error) || isTimeoutError(source))
    return transportError({ message: message ?? "HTTP transport timed out", code: code ?? "Timeout" });
  if (!isHttpClientError(input.error))
    return transportError({ message: message ?? "HTTP transport failed", code });
  if (input.operation === "read" && input.error.reason._tag === "DecodeError")
    return transportError({ message: detail ? `${CONNECTION_LOST}: ${detail}` : CONNECTION_LOST, code });
  if (input.error.reason._tag === "TransportError") {
    return transportError({
      message: message ?? input.error.reason.description ?? "HTTP transport failed",
      code: code ?? input.error.reason._tag
    });
  }
  return transportError({
    message: message ?? `HTTP transport failed: ${input.error.reason._tag}`,
    code: code ?? input.error.reason._tag
  });
};
const responseStream = (response) => response.stream.pipe(
  mapError$1(
    (error) => httpError({ error, request: response.request, operation: "read", http: responseHttp(response) })
  )
);
const responseBytes = (response) => response.arrayBuffer.pipe(
  map((buffer) => new Uint8Array(buffer)),
  mapError(
    (error) => httpError({ error, request: response.request, operation: "read", http: responseHttp(response) })
  )
);
const responseText = (response) => response.text.pipe(
  mapError(
    (error) => httpError({ error, request: response.request, operation: "read", http: responseHttp(response) })
  )
);

export { CurrentMiddleware, CurrentTimeout, CurrentTls, RequestExecutorService, Service, composeMiddleware, headerDetails, httpError, responseBytes, responseHttp, responseStream, responseText, rootCause };
