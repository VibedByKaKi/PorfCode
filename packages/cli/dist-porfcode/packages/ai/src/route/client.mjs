import { none } from './auth.mjs';
import { merge } from './endpoint.mjs';
import { withFetch } from './executor.mjs';
import { ProviderID } from '../schema/ids.mjs';
import { LanguageModel, mergeTransport, mergeProviderOptions, mergeGeneration, mergeRequestOptions } from '../schema/options.mjs';
import { ToolChoice, ToolEntry, Message } from '../schema/messages.mjs';
import { ResponseFold, LLMEvent } from '../schema/events.mjs';
import { withPartial, AIError, InvalidProviderOutputError, AIErrorReason, ProviderConfigurationError } from '../schema/errors.mjs';
import { httpJson } from './transport/http.mjs';
import './transport/websocket.mjs';
import { applyCachePolicy } from '../cache-policy.mjs';
import { applyEffortUpdates } from '../effort-updates.mjs';
import { planToolUpdates, mapToolUpdates } from '../tool-updates.mjs';
import { normalizeToolHistory } from '../tool-history.mjs';
import { sanitizeSurrogates } from '../utils/sanitize.mjs';
import { invalidRequest, unsupportedOperation, eventError } from '../protocols/shared.mjs';
import { ToolSchemaProjection } from '../protocols/utils/tool-schema.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, suspend, fn, sync, mapError, map, catchCause, fail, succeed, void as void_ } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Service as Service$1 } from './executor-service.mjs';
import { Service as Service$2 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { runForEach, unwrap, mapEffect, takeUntil, suspend as suspend$1, flatMap, fromIterable, concat, catchCause as catchCause$1, fail as fail$1, mapError as mapError$1, onEnd } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { decodeUnknownEffect, decodeUnknownOption } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { encodeJson, Json } from '../utils/json.mjs';
import { isFailReason } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';
import { getOrElse } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const makeRouteLanguageModel = (route, mapped) => {
  const provider = route.provider ?? ("provider" in mapped ? mapped.provider : void 0);
  if (!provider) throw new Error(`Route.model(${route.id}) requires a provider`);
  if (!route.endpoint.baseURL)
    throw new ProviderConfigurationError({
      provider: ProviderID.make(provider),
      message: `Route.model(${route.id}) requires an endpoint baseURL — configure it on the route first`
    });
  return LanguageModel.make({
    ...mapped,
    provider,
    route
  });
};
function canCompact(target, options) {
  const model = target instanceof LanguageModel ? target : target.model;
  if (options?.mechanism === "trigger") return model.route.compact?.trigger !== void 0;
  if (options?.mechanism !== void 0 && options.mechanism !== "endpoint") return false;
  return model.route.compact?.endpoint !== void 0;
}
const unsupportedCompaction = (model, mechanism) => {
  if (mechanism !== void 0 && mechanism !== "endpoint" && mechanism !== "trigger")
    return invalidRequest(`Unknown compaction mechanism: ${mechanism}`);
  return unsupportedOperation({
    operation: mechanism === "trigger" ? "compact.trigger" : "compact",
    provider: model.provider,
    route: model.route.id,
    message: `${model.provider}/${model.route.id} does not support ${mechanism === "trigger" ? "trigger" : "explicit"} compaction`
  });
};
class LLMClientService extends Service$2()("@opencode/LLMClient") {
}
const Service = LLMClientService;
const resolveRequestOptions = (request) => {
  const messages = normalizeToolHistory(request.messages);
  const normalized = messages === request.messages ? request : { ...request, messages };
  const options = normalized.model.options;
  const http = mergeTransport(options, normalized).http;
  return {
    ...normalized,
    ...mergeGeneration(options, normalized),
    providerOptions: mergeProviderOptions(options?.providerOptions, normalized.providerOptions),
    // Only a request carries `fetch`; the merge keeps the settings models and routes share.
    http: normalized.http?.fetch === void 0 ? http : { ...http, fetch: normalized.http.fetch }
  };
};
const streamError = (route, message, cause) => {
  const failed = cause.reasons.find(isFailReason)?.error;
  if (failed instanceof AIError) return failed;
  return eventError(route, message, void 0, cause);
};
const incompleteStreamError = (route) => new AIError({
  reason: new InvalidProviderOutputError({
    message: "The provider response ended unexpectedly.",
    classification: "incomplete-stream",
    route
  })
});
const requireTerminalEvent = (route) => (events) => suspend$1(() => {
  let terminal = false;
  return events.pipe(
    mapEffect((event) => {
      if (terminal && !LLMEvent.is.raw(event))
        return fail(
          eventError(route, `Provider emitted ${event.type} after the terminal event`)
        );
      if (LLMEvent.is.finish(event)) terminal = true;
      return succeed(event);
    }),
    onEnd(suspend(() => terminal ? void_ : fail(incompleteStreamError(route))))
  );
});
const decodeJsonOption = decodeUnknownOption(Json);
const rawFrame = (frame) => typeof frame === "string" ? getOrElse(decodeJsonOption(frame), () => frame) : frame;
const isProviderFrame = (frame) => typeof frame !== "object" || frame === null || Array.isArray(frame) || Object.getPrototypeOf(frame) === Object.prototype;
function makeFromTransport(input) {
  const protocol = input.protocol;
  const decodeEventEffect = decodeUnknownEffect(protocol.stream.event);
  const decodeEvent = (route) => (frame) => decodeEventEffect(frame).pipe(
    mapError(
      (cause) => eventError(
        input.id,
        `Invalid ${route} stream event`,
        typeof frame === "string" ? frame : encodeJson(frame),
        cause
      )
    )
  );
  const build = (routeInput) => {
    const route = {
      compact: routeInput.compact,
      id: routeInput.id,
      provider: routeInput.provider === void 0 ? void 0 : ProviderID.make(routeInput.provider),
      providerMetadataKey: routeInput.providerMetadataKey,
      protocol: protocol.id,
      endpoint: routeInput.endpoint,
      auth: routeInput.auth ?? none,
      headers: routeInput.headers,
      transport: routeInput.transport,
      options: routeInput.options,
      body: protocol.body,
      supportsEffortUpdates: protocol.supportsEffortUpdates,
      toolUpdates: protocol.toolUpdates,
      sanitizer: protocol.sanitizer,
      with: (patch) => {
        const { compact, id, provider, providerMetadataKey, auth, transport, endpoint, ...options } = patch;
        return build({
          ...routeInput,
          compact: "compact" in patch ? compact : routeInput.compact,
          id: id ?? routeInput.id,
          provider: provider ?? routeInput.provider,
          providerMetadataKey: providerMetadataKey ?? (provider !== void 0 && provider !== routeInput.provider ? provider : routeInput.providerMetadataKey),
          auth: auth ?? routeInput.auth,
          endpoint: endpoint ? merge(routeInput.endpoint, endpoint) : routeInput.endpoint,
          transport: transport ?? routeInput.transport,
          options: mergeRequestOptions(route.options, options)
        });
      },
      model: (input2) => makeRouteLanguageModel(route, input2),
      prepareTransport: (body, request, options) => routeInput.transport.prepare({
        body,
        request,
        endpoint: routeInput.endpoint,
        auth: routeInput.auth ?? none,
        encodeBody: encodeJson,
        middleware: withFetch(request.http?.fetch, options?.http),
        webSocket: options?.webSocket
      }),
      streamPrepared: (prepared, request, runtime, options) => {
        const route2 = `${request.model.provider}/${request.model.route.id}`;
        return unwrap(
          routeInput.transport.execute(prepared, request, runtime, options).pipe(
            map((execution) => {
              const terminal = protocol.stream.terminal;
              const frameError = (frame, event = frame) => (error) => new AIError({
                reason: AIErrorReason.make({
                  ...error.reason,
                  message: error.reason.message,
                  cause: error.reason.cause,
                  body: error.reason.body !== void 0 && error.reason.body !== encodeJson(event) ? error.reason.body : execution.body?.(frame) ?? (typeof frame === "string" ? frame : encodeJson(frame))
                })
              });
              const events = execution.frames.pipe(
                mapEffect(
                  (frame) => decodeEvent(route2)(frame).pipe(
                    catchCause(
                      (cause) => fail(streamError(route2, `Failed to decode ${route2} event`, cause))
                    ),
                    map((event) => ({ event, frame })),
                    mapError(frameError(frame))
                  )
                ),
                terminal ? takeUntil(({ event }) => terminal(event)) : (stream3) => stream3
              );
              const stream2 = suspend$1(() => {
                let state = protocol.stream.initial(request);
                const parsed = events.pipe(
                  mapEffect(
                    ({ event, frame }) => protocol.stream.step(state, event).pipe(
                      catchCause(
                        (cause) => fail(streamError(route2, `Failed to parse ${route2} event`, cause))
                      ),
                      map(([next, output]) => {
                        state = next;
                        return request.includeRaw && isProviderFrame(frame) ? [LLMEvent.raw({ data: execution.raw?.(frame) ?? rawFrame(frame) }), ...output] : output;
                      }),
                      mapError(frameError(frame, event))
                    )
                  ),
                  flatMap(fromIterable)
                );
                const onHalt = protocol.stream.onHalt;
                return onHalt ? parsed.pipe(
                  concat(
                    suspend$1(() => unwrap(onHalt(state).pipe(map(fromIterable))))
                  )
                ) : parsed;
              }).pipe(
                catchCause$1((cause) => fail$1(streamError(route2, `Failed to read ${route2} stream`, cause))),
                requireTerminalEvent(route2),
                mapError$1(
                  (error) => new AIError({
                    reason: AIErrorReason.make({
                      ...error.reason,
                      message: error.reason.message,
                      cause: error.reason.cause,
                      http: error.reason.http ?? execution.http
                    })
                  })
                )
              );
              return execution.complete ? stream2.pipe(onEnd(execution.complete)) : stream2;
            })
          )
        );
      }
    };
    return route;
  };
  return build({ ...input, options: mergeRequestOptions(input.options) });
}
function make(input) {
  if ("transport" in input) return makeFromTransport(input);
  const protocol = input.protocol;
  return makeFromTransport({
    compact: input.compact,
    id: input.id,
    provider: input.provider,
    providerMetadataKey: input.providerMetadataKey,
    protocol,
    endpoint: input.endpoint,
    auth: input.auth,
    headers: input.headers,
    transport: httpJson({ framing: input.framing }),
    options: input.options
  });
}
const prepareRequest = (request) => {
  const original = resolveRequestOptions(request);
  const sanitized = restoreClasses({ ...sanitizeSurrogates({ ...original, model: void 0 }), model: original.model });
  const dedupe = (tools) => [...new Map(tools.map((tool) => [`${tool.type}:${tool.name}`, tool])).values()].map(
    (tool) => tool.type === "tool" ? tool : { ...tool, tools: dedupe(tool.tools) }
  );
  const project = (tools) => ToolSchemaProjection.tools(dedupe(tools), sanitized.model);
  const updated = planToolUpdates(sanitized);
  const resolved = applyCachePolicy(
    applyEffortUpdates(mapToolUpdates({ ...updated, tools: project(updated.tools) }, project))
  );
  const headers = resolved.model.route.headers?.({ request: resolved });
  return headers === void 0 ? resolved : { ...resolved, http: { ...resolved.http, headers: { ...headers, ...resolved.http?.headers } } };
};
const restoreClasses = (request) => ({
  ...request,
  messages: request.messages.map(Message.make),
  tools: request.tools.map(ToolEntry.make),
  toolChoice: request.toolChoice === void 0 ? void 0 : ToolChoice.make(request.toolChoice)
});
const compile = fn("LLM.compile")(function* (request, options) {
  const references = request.messages.flatMap(
    (message) => message.content.flatMap((part) => {
      if (part.type === "media") {
        const source = part.media.source;
        return source.type === "url" ? [source.url] : source.type === "ref" ? [source.id] : [];
      }
      if (part.type !== "tool-result" || part.result.type !== "content") return [];
      return part.result.value.flatMap((item) => item.type === "file" ? [item.uri] : []);
    })
  );
  if (references.some((reference) => /^\s*file:/i.test(reference)))
    return yield* invalidRequest(
      "Local file references must be read with Media.file(path) before sending"
    );
  const resolved = prepareRequest(request);
  const route = resolved.model.route;
  const body = yield* route.body.from(resolved);
  const prepared = yield* route.prepareTransport(body, resolved, options);
  return {
    request: resolved,
    route,
    body,
    prepared
  };
});
fn("LLM.compileRequest")(function* (request) {
  const compiled = yield* compile(request);
  return {
    route: compiled.route.id,
    protocol: compiled.route.protocol,
    model: compiled.request.model,
    body: compiled.body,
    metadata: { transport: compiled.route.transport.id }
  };
});
const streamRequestWith = (runtime) => (request, options) => unwrap(
  gen(function* () {
    const compiled = yield* compile(request, options);
    return compiled.route.streamPrepared(compiled.prepared, compiled.request, runtime, options);
  })
);
const generateWith = (stream2) => fn("LLM.generate")(function* (request, options) {
  let state = ResponseFold.empty();
  yield* stream2(request, options).pipe(
    runForEach((event) => sync(() => state = ResponseFold.reduce(state, event))),
    mapError((error) => withPartial(error, ResponseFold.partial(state)))
  );
  if (state.finish) return ResponseFold.result(state.message, state.usage, state.finish);
  return yield* withPartial(
    incompleteStreamError(`${request.model.provider}/${request.model.route.id}`),
    ResponseFold.partial(state)
  );
});
function stream(request, options) {
  return unwrap(
    gen(function* () {
      return (yield* Service).stream(request, options);
    })
  );
}
function generate(request, options) {
  return gen(function* () {
    return yield* (yield* Service).generate(request, options);
  });
}
function compactRequest(request, options) {
  return gen(function* () {
    const client = yield* Service;
    if (options?.mechanism === "trigger" && canCompact(request, options)) return yield* client.compact(request, options);
    if ((options?.mechanism === void 0 || options.mechanism === "endpoint") && canCompact(request))
      return yield* client.compact(request, options);
    return yield* unsupportedCompaction(request.model, options?.mechanism);
  });
}
const layer = effect(
  Service,
  gen(function* () {
    const executor = yield* Service$1;
    const stream2 = streamRequestWith({ http: executor });
    function compact(request, options) {
      return suspend(() => {
        if (options?.mechanism === "trigger" && canCompact(request, options))
          return request.model.route.compact.trigger(prepareRequest(request), executor, options);
        if ((options?.mechanism === void 0 || options.mechanism === "endpoint") && canCompact(request))
          return request.model.route.compact.endpoint(prepareRequest(request), executor, options);
        return unsupportedCompaction(request.model, options?.mechanism);
      });
    }
    return Service.of({
      stream: stream2,
      generate: generateWith(stream2),
      compact
    });
  })
);
const Route = { make };
const LLMClient = {
  Service,
  layer,
  stream,
  generate
};

export { LLMClient, LLMClientService, Route, Service, canCompact, compactRequest, generate, generateWith, layer, make, stream };
