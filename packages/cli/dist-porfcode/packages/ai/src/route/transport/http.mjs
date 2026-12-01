import { toEffect } from '../auth.mjs';
import { render } from '../endpoint.mjs';
import { sse } from '../framing.mjs';
import { jsonPostEffect, invalidRequest } from '../../protocols/shared.mjs';
import '../../schema/ids.mjs';
import { mergeJsonRecords } from '../../schema/options.mjs';
import '../../schema/messages.mjs';
import '../../schema/events.mjs';
import '../../schema/errors.mjs';
import { withTimeout, withTls } from '../executor.mjs';
import { gen } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { responseHttp, responseStream } from '../executor-service.mjs';
import { fromInput } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/Headers.mjs';
import { isRecord } from '../../utils/record.mjs';
import { encodeJson } from '../../utils/json.mjs';

const bodyWithOverlay = (body, request, encodeBody) => gen(function* () {
  if (request.http?.body === void 0) return { jsonBody: body, bodyText: encodeBody(body) };
  if (isRecord(body)) {
    const overlaid = mergeJsonRecords(body, request.http.body) ?? {};
    return { jsonBody: overlaid, bodyText: encodeJson(overlaid) };
  }
  return yield* invalidRequest("http.body can only overlay JSON object request bodies");
});
const jsonRequestParts = (input) => gen(function* () {
  const endpoint = render(input.endpoint, { request: input.request, body: input.body });
  if (input.request.http?.query) {
    Object.entries(input.request.http.query).forEach(([key, value]) => endpoint.searchParams.set(key, value));
  }
  const url = endpoint.toString();
  const body = yield* bodyWithOverlay(input.body, input.request, input.encodeBody);
  const headers = yield* toEffect(input.auth)({
    request: input.request,
    method: "POST",
    url,
    body: body.bodyText,
    headers: fromInput({
      ...input.headers?.({ request: input.request }),
      ...input.request.http?.headers
    })
  });
  return { url, jsonBody: body.jsonBody, bodyText: body.bodyText, headers };
});
const httpJson = (input) => ({
  id: "http-json",
  with: (patch) => httpJson({ ...input, ...patch }),
  prepare: (prepareInput) => gen(function* () {
    const parts = yield* jsonRequestParts({ ...prepareInput });
    const request = yield* jsonPostEffect({
      url: parts.url,
      body: parts.bodyText,
      headers: parts.headers,
      encoding: prepareInput.request.http?.encoding
    });
    return {
      request,
      framing: input.framing,
      middleware: prepareInput.middleware
    };
  }),
  execute: (prepared, request, runtime) => gen(function* () {
    const response = yield* withTimeout(
      withTls(runtime.http.execute, request.http?.tls),
      request.http?.timeout
    )(prepared.request, prepared.middleware);
    return {
      frames: prepared.framing.frame(responseStream(response)),
      http: responseHttp(response),
      body: prepared.framing.body,
      raw: prepared.framing.raw
    };
  })
});
const sseJson = {
  id: "http-json/sse",
  with: () => httpJson({ framing: sse })
};

export { httpJson, jsonRequestParts, sseJson };
