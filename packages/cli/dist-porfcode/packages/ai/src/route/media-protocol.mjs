import * as MediaProtocol from "./media-protocol.mjs";
import { url } from '../media.mjs';
import './executor.mjs';
import { ProviderID } from '../schema/ids.mjs';
import '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import { AIError, ContentPolicyError, InvalidRequestError, ProviderInternalError, RateLimitError, AuthenticationError, InvalidProviderOutputError, UnsupportedOperationError } from '../schema/errors.mjs';
import { fn, mapError, map } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { responseHttp, responseText, responseBytes } from './executor-service.mjs';
import { decodeUnknownEffect, fromJsonString } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { currentTimeMillis } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';
import { toMillis } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';

const json = (value, query) => ({
  type: "json",
  value,
  query
});
const multipart = (value) => ({ type: "multipart", value });
const inline = (route, input) => ({ kind: "inline", id: route.id, provider: route.provider, ...input });
const queued = (route, input) => ({ kind: "queued", id: route.id, provider: route.provider, ...input });
const stream = (route, input) => ({ kind: "stream", id: route.id, provider: route.provider, ...input });
const FAILURES = {
  InvalidRequest: InvalidRequestError,
  Authentication: AuthenticationError,
  RateLimit: RateLimitError,
  ProviderInternal: ProviderInternalError
};
const identity = (input) => {
  const provider = ProviderID.make(input.provider);
  const frameError = (message, body, cause) => new AIError({ reason: new InvalidProviderOutputError({ route: input.id, message, body, cause }) });
  const text = fn("MediaProtocol.text")(function* (response) {
    const http = responseHttp(response);
    const body = yield* responseText(response);
    return {
      body,
      http,
      invalid: (message, cause) => new AIError({ reason: new InvalidProviderOutputError({ route: input.id, message, body, http, cause }) }),
      ended: (reason, message, failure2 = "ProviderInternal") => new AIError({
        reason: reason === "failed" ? new FAILURES[failure2]({ message, body, http }) : new InvalidRequestError({ message, body, http })
      }),
      pending: (id) => new AIError({
        reason: new InvalidRequestError({
          message: `${input.name} generation ${id} has not finished; await it before reading the result`,
          body,
          http
        })
      }),
      contentPolicy: (message) => new AIError({ reason: new ContentPolicyError({ message, body, http }) })
    };
  });
  const decodeJson = (schema) => {
    const decode = decodeUnknownEffect(fromJsonString(schema));
    return fn("MediaProtocol.decodeJson")(function* (response) {
      const output = yield* text(response);
      const value = yield* decode(output.body).pipe(
        mapError((cause) => output.invalid(`${input.name} returned an invalid response`, cause))
      );
      return { ...output, value };
    });
  };
  const bytes = responseBytes;
  return {
    id: input.id,
    name: input.name,
    provider,
    text,
    bytes,
    decodeJson,
    /** Decode a submission response into the token and first snapshot. */
    decodeStarted: (schema, started) => {
      const decode = decodeJson(schema);
      return (response) => decode(response).pipe(map((output) => started(output.value)));
    },
    /** Schema-decode one JSON stream frame. Decode failures keep the frame as `reason.body`. */
    decodeFrame: (schema) => {
      const decode = decodeUnknownEffect(fromJsonString(schema));
      return (frame) => decode(frame).pipe(
        mapError((cause) => frameError(`${input.name} sent an invalid stream event`, frame, cause))
      );
    },
    /** A stream-time failure; the frame stays on `reason.body`. */
    frameError,
    incomplete: () => new AIError({
      reason: new InvalidProviderOutputError({
        route: input.id,
        message: "The provider response ended unexpectedly.",
        classification: "incomplete-stream"
      })
    }),
    unsupported: (operation, message) => new AIError({ reason: new UnsupportedOperationError({ operation, provider, route: input.id, message }) })
  };
};
const state = (table, raw) => Object.hasOwn(table, raw) ? table[raw] : "running";
const status = (table, raw) => {
  const mapped = state(table, raw);
  if (mapped === "running" || mapped === "completed") return { status: mapped };
  return { status: "error", reason: mapped };
};
const failure = (table, code) => code !== void 0 && Object.hasOwn(table, code) ? table[code] : "ProviderInternal";
const expiringUrl = (url$1, retention, options) => currentTimeMillis.pipe(
  map((now) => url(url$1, { ...options, expiresAt: now + toMillis(retention) }))
);

export { expiringUrl, failure, identity, inline, json, multipart, queued, state, status, stream };
