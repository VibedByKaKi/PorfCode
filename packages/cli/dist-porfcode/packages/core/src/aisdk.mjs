import * as AISDK from "./aisdk.mjs";
import { makeLocationNode } from '../../util/src/effect/app-node.mjs';
import { httpFetch } from '../../util/src/effect/app-node-platform.mjs';
import { APICallError } from '../../../node_modules/.bun/@ai-sdk_provider@3.0.19/node_modules/@ai-sdk/provider/dist/index.mjs';
import { sender } from './effect/client-tls/client-tls.node.mjs';
import '../../ai/src/decision.mjs';
import '../../ai/src/embedding.mjs';
import '../../ai/src/image.mjs';
import { path } from '../../ai/src/route/endpoint.mjs';
import '../../ai/src/route/media.mjs';
import { ProviderID } from '../../ai/src/schema/ids.mjs';
import { LanguageModel, ProviderMetadata } from '../../ai/src/schema/options.mjs';
import { ToolResultValue } from '../../ai/src/schema/messages.mjs';
import { LLMEvent } from '../../ai/src/schema/events.mjs';
import { AIError, TransportError } from '../../ai/src/schema/errors.mjs';
import '../../ai/src/route/client.mjs';
import { encodeJson } from '../../ai/src/utils/json.mjs';
import { invalidRequest, flattenRequest, flattenTools, parseToolInput, wrapSystemUpdate, toolFileMedia, unsupportedContent, unsupportedOperation } from '../../ai/src/protocols/shared.mjs';
import '../../ai/src/speech.mjs';
import '../../ai/src/transcription.mjs';
import '../../ai/src/video.mjs';
import '../../ai/src/ai.mjs';
import { none } from '../../ai/src/route/auth.mjs';
import { httpFailure } from '../../ai/src/route/executor.mjs';
import '../../ai/src/media.mjs';
import '../../ai/src/generation.mjs';
import '../../ai/src/provider-error.mjs';
import { makeParser } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/encoding/Sse.mjs';
import '../../ai/src/route/transport/websocket.mjs';
import { isRecord } from '../../util/src/record.mjs';
import { AsyncLocalStorage } from 'node:async_hooks';
import { ID, nativeSettings, timeouts, tls } from './provider.mjs';
import './state.mjs';
import { stringify } from './tool/runtime.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fnUntraced, isEffect, fn, sync, catchCause, fail, succeed, try as try_, runPromiseWith, promise, tryPromise, mapError, context, map, catch as catch_ } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Fetch } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/FetchHttpClient.mjs';
import { isAISDK, packageName, mergeOverlay } from './aisdk-native.mjs';
import { Scope, addFinalizer } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Scope.mjs';
import { Service as Service$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { Unknown, TaggedError, Defect, is, Struct, Literal, decodeUnknownOption, fromJsonString, Record, Json, String as String$1, Union, decodeUnknownSync, optionalKey, Finite } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { getOrUndefined } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { squash } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';
import { empty, toReadableStreamEffect, unwrap, fromReadableStream, mapEffect, flatMap, fromIterable } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { bodyUint8Array, fromWeb, toWeb } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientRequest.mjs';
import { fromWeb as fromWeb$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientResponse.mjs';
import { omit } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Struct.mjs';

const decodeJsonRecord = decodeUnknownOption(fromJsonString(Record(String$1, Json)));
function wrapSSE(res, ms, ctl) {
  if (typeof ms !== "number" || ms <= 0) return res;
  if (!res.body) return res;
  if (!res.headers.get("content-type")?.includes("text/event-stream")) return res;
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let deadline;
  const parser = makeParser((event) => {
    if (event._tag === "Event") deadline = Date.now() + ms;
  });
  const body = new ReadableStream({
    async pull(ctrl) {
      const expires = deadline ?? Date.now() + ms;
      deadline = expires;
      const part = await new Promise((resolve, reject) => {
        const remaining = Math.max(0, expires - Date.now());
        const id = setTimeout(() => {
          const err = new Error("SSE read timed out");
          ctl.abort(err);
          void reader.cancel(err);
          reject(err);
        }, remaining);
        reader.read().then(
          (part2) => {
            clearTimeout(id);
            resolve(part2);
          },
          (err) => {
            clearTimeout(id);
            reject(err);
          }
        );
      });
      if (part.done) {
        ctrl.close();
        return;
      }
      parser.feed(decoder.decode(part.value, { stream: true }));
      ctrl.enqueue(part.value);
    },
    async cancel(reason) {
      ctl.abort(reason);
      await reader.cancel(reason);
    }
  });
  return new Response(body, {
    headers: new Headers(res.headers),
    status: res.status,
    statusText: res.statusText
  });
}
function prepareOptions(model, pkg, outbound) {
  const projected = mapBodyToProviderOptions(model, pkg);
  const settings = model.settings ?? {};
  const options = {
    name: model.canonical ?? model.providerID,
    ...nativeSettings(settings),
    headers: model.headers,
    body: projected.body
  };
  const customFetch = settings.fetch;
  const timeouts$1 = timeouts(settings, model.family);
  const tls$1 = tls(settings);
  options.fetch = async (input, init) => {
    const opts = { ...init ?? {} };
    const headers = new AbortController();
    const headerTimer = timeouts$1.headerTimeout === false ? void 0 : setTimeout(() => headers.abort(new Error(HEADER_TIMEOUT_MESSAGE)), timeouts$1.headerTimeout);
    const chunks = new AbortController();
    opts.signal = AbortSignal.any(
      [
        opts.signal,
        headers.signal,
        chunks.signal,
        timeouts$1.timeout ? AbortSignal.timeout(timeouts$1.timeout) : void 0
      ].filter((item) => item !== void 0 && item !== null)
    );
    if (typeof opts.body === "string" && model.body !== void 0) {
      const decoded = getOrUndefined(decodeJsonRecord(opts.body));
      if (decoded) {
        opts.body = JSON.stringify(mergeOverlay(decoded, model.body));
      }
    }
    const https = String(input instanceof Request ? input.url : input).startsWith("https:");
    const certified = tls$1 && https ? sender(tls$1) : void 0;
    if (tls$1 && https && !certified) throw new Error("Client certificates aren't supported on this runtime");
    if (certified) Object.assign(opts, certified.init, { redirect: "error" });
    const send = certified ? certified.fetch : isFetch(customFetch) ? customFetch : outbound;
    const middleware = httpMiddleware.getStore();
    const res = await (middleware ? throughMiddleware(middleware, send, input, { ...opts, timeout: false }) : send(input, { ...opts, timeout: false })).finally(() => clearTimeout(headerTimer));
    if (timeouts$1.chunkTimeout === false) return res;
    return wrapSSE(res, timeouts$1.chunkTimeout, chunks);
  };
  return options;
}
const isFetch = (value) => typeof value === "function";
const httpMiddleware = new AsyncLocalStorage();
function throughMiddleware(store, send, input, init) {
  const toError = (cause) => cause instanceof Error ? cause : new Error(String(cause));
  const request = input instanceof Request ? new Request(input, init) : new Request(String(input), init);
  return runPromiseWith(store.context)(
    gen(function* () {
      const body = request.body ? new Uint8Array(yield* promise(() => request.arrayBuffer())) : void 0;
      const response = yield* store.http(
        body ? bodyUint8Array(
          fromWeb(request),
          body,
          request.headers.get("content-type") ?? void 0
        ) : fromWeb(request),
        (sent) => gen(function* () {
          const web = yield* toWeb(sent);
          const response2 = yield* tryPromise(
            async () => send(web.url, {
              ...init,
              method: web.method,
              headers: web.headers,
              body: web.body ? await web.arrayBuffer() : void 0
            })
          );
          return fromWeb$1(sent, response2);
        }).pipe(mapError(toError))
      );
      const stream = [204, 205, 304].includes(response.status) ? null : yield* toReadableStreamEffect(response.stream);
      return new Response(stream, { status: response.status, headers: response.headers });
    }),
    { signal: init.signal ?? void 0 }
  );
}
const HEADER_TIMEOUT_MESSAGE = "Response headers timed out";
class InitError extends TaggedError()("AISDK.InitError", {
  providerID: ID,
  cause: Defect()
}) {
}
function initError(providerID) {
  return catchCause((cause) => fail(new InitError({ providerID, cause: squash(cause) })));
}
class Service extends Service$1()("@opencode/AISDK") {
}
const locationLayer = effect(
  Service,
  gen(function* () {
    const outbound = yield* Fetch;
    let sdkHooks = [];
    let languageHooks = [];
    const languages = /* @__PURE__ */ new Map();
    const sdks = /* @__PURE__ */ new Map();
    const functionIDs = /* @__PURE__ */ new WeakMap();
    let nextFunctionID = 0;
    const cacheKey = (input) => JSON.stringify(input, (_key, value) => {
      if (typeof value !== "function") return value;
      const existing = functionIDs.get(value);
      if (existing !== void 0) return `function:${existing}`;
      const id = nextFunctionID++;
      functionIDs.set(value, id);
      return `function:${id}`;
    }) ?? "";
    const register = (hooks, update) => fn("AISDK.hook")(function* (callback) {
      const scope = yield* Scope;
      let active = true;
      update([...hooks(), callback]);
      const dispose = sync(() => {
        if (!active) return;
        active = false;
        update(hooks().filter((item) => item !== callback));
      });
      yield* addFinalizer(scope, dispose);
      return { dispose };
    });
    const run = fnUntraced(function* (hooks, event) {
      for (const hook of hooks) {
        const result = hook(event);
        if (isEffect(result)) yield* result;
      }
      return event;
    });
    const service = Service.of({
      hook: {
        sdk: register(
          () => sdkHooks,
          (next) => sdkHooks = next
        ),
        language: register(
          () => languageHooks,
          (next) => languageHooks = next
        )
      },
      runSDK: (event) => run(sdkHooks, event),
      runLanguage: (event) => run(languageHooks, event),
      language: fn("AISDK.language")(function* (model) {
        const key = cacheKey({
          providerID: model.providerID,
          canonical: model.canonical,
          id: model.id,
          modelID: model.modelID,
          package: model.package,
          settings: model.settings,
          headers: model.headers,
          body: model.body,
          limit: model.limit
        });
        const existing = languages.get(key);
        if (existing) return existing;
        if (!isAISDK(model.package))
          return yield* new InitError({
            providerID: model.providerID,
            cause: new Error(`Unsupported package ${model.package}`)
          });
        const packageName$1 = packageName(model.package);
        const options = prepareOptions(model, packageName$1, outbound);
        const sdkKey = cacheKey({
          providerID: model.providerID,
          canonical: model.canonical,
          package: packageName$1,
          settings: model.settings,
          headers: model.headers,
          body: model.body
        });
        const sdk = sdks.get(sdkKey) ?? (yield* service.runSDK({ model, package: packageName$1, options }).pipe(initError(model.providerID))).sdk;
        if (!sdk)
          return yield* new InitError({
            providerID: model.providerID,
            cause: new Error("No AISDK provider plugin returned an SDK")
          });
        sdks.set(sdkKey, sdk);
        const result = yield* service.runLanguage({ model, sdk, options }).pipe(initError(model.providerID));
        const language = yield* sync(() => result.language ?? sdk.languageModel(model.modelID ?? model.id)).pipe(
          initError(model.providerID)
        );
        languages.set(key, language);
        return language;
      }),
      model: fn("AISDK.model")(function* (model) {
        return modelFromLanguage(model, yield* service.language(model));
      })
    });
    return service;
  })
);
function modelFromLanguage(info, language) {
  const packageName$1 = packageName(info.package);
  const projected = mapBodyToProviderOptions(info, packageName$1);
  const providerID = info.canonical ?? info.providerID;
  const optionKey = providerOptionKey(packageName$1, providerID);
  const route = {
    compact: void 0,
    id: `ai-sdk:${packageName$1}`,
    provider: ProviderID.make(providerID),
    providerMetadataKey: optionKey,
    protocol: "ai-sdk",
    // AI SDK providers convert tool schemas themselves, so model-family sanitizers stay off here.
    sanitizer: "none",
    endpoint: path("/", { baseURL: "https://ai-sdk.local" }),
    auth: none,
    transport: {
      id: "ai-sdk",
      prepare: (input) => succeed(input.body),
      execute: () => succeed({ frames: empty })
    },
    options: {
      http: { headers: info.headers, body: projected.body === void 0 ? void 0 : { ...projected.body } },
      providerOptions: projected.settings
    },
    body: {
      schema: Unknown,
      from: (request) => try_({
        try: () => callOptions(request, packageName$1, info.modelID ?? info.id, optionKey),
        catch: (cause) => cause instanceof AIError ? cause : invalidRequest("Invalid AI SDK request", cause)
      })
    },
    with: () => route,
    model: (input) => LanguageModel.make({ ...input, provider: "provider" in input ? input.provider : providerID, route }),
    prepareTransport: (body) => succeed(body),
    streamPrepared: (prepared, _request, _runtime, options) => streamLanguage(language, prepared, options?.http)
  };
  return LanguageModel.make({
    id: info.modelID ?? info.id,
    provider: providerID,
    route,
    compatibility: info.compatibility
  });
}
function gatewayProviderOptions(modelID, settings) {
  const gateway = isRecord(settings.gateway) ? { ...settings.gateway } : void 0;
  const model = Object.fromEntries(Object.entries(settings).filter(([key]) => key !== "gateway"));
  if (Object.keys(model).length === 0) return gateway === void 0 ? void 0 : { gateway };
  const separator = modelID.indexOf("/");
  const prefix = separator > 0 ? modelID.slice(0, separator) : void 0;
  if (prefix)
    return { ...gateway === void 0 ? {} : { gateway }, [prefix === "amazon" ? "bedrock" : prefix]: model };
  if (gateway !== void 0) return { gateway: { ...gateway, ...model } };
  return { gateway: model };
}
function providerOptionKey(packageName, providerID) {
  if (packageName === "@ai-sdk/google") return "google";
  if (packageName === "@ai-sdk/google-vertex") return "vertex";
  if (packageName === "@ai-sdk/google-vertex/anthropic") return "anthropic";
  if (packageName === "@ai-sdk/amazon-bedrock") return "bedrock";
  if (packageName === "@ai-sdk/amazon-bedrock/mantle") return "openai";
  if (packageName === "@ai-sdk/azure") return "azure";
  if (packageName === "@jerome-benoit/sap-ai-provider-v2") return "sap-ai";
  if (packageName === "@ai-sdk/openai-compatible") return providerID.split(".")[0];
  if (packageName === "@openrouter/ai-sdk-provider") return "openrouter";
  if (packageName === "ai-gateway-provider") return "openaiCompatible";
  if (packageName?.startsWith("@ai-sdk/")) return packageName.slice("@ai-sdk/".length);
  return providerID;
}
function requestSettings(settings) {
  if (settings === void 0) return void 0;
  const result = omit(nativeSettings(settings), [
    "accessToken",
    "apiKey",
    "authToken",
    "baseURL",
    "fetch"
  ]);
  return Object.keys(result).length === 0 ? void 0 : result;
}
function mapBodyToProviderOptions(model, packageName) {
  const settings = requestSettings(model.settings);
  const pro = is(Struct({ mode: Literal("pro") }))(model.body?.reasoning);
  const forceReasoning = ["@ai-sdk/openai", "@ai-sdk/azure", "@ai-sdk/amazon-bedrock/mantle"].includes(packageName) && (pro || settings?.reasoningEffort !== void 0 || settings?.reasoningSummary !== void 0);
  const normalized = forceReasoning ? mergeOverlay(settings, { forceReasoning: true }) : settings;
  if (!pro) return { settings: normalized, body: model.body };
  const body = { ...model.body };
  delete body.reasoning;
  return {
    settings: mergeOverlay(normalized, { reasoningMode: "pro" }),
    body: Object.keys(body).length === 0 ? void 0 : body
  };
}
function callOptions(request, packageName, modelID, optionKey) {
  const flat = flattenRequest(request);
  return {
    prompt: prompt(flat),
    maxOutputTokens: request.maxTokens,
    temperature: request.temperature,
    stopSequences: request.stop === void 0 ? void 0 : [...request.stop],
    topP: request.topP,
    topK: request.topK,
    presencePenalty: request.presencePenalty,
    frequencyPenalty: request.frequencyPenalty,
    seed: request.seed,
    tools: flattenTools(flat.tools).map(tool),
    toolChoice: toolChoice(flat.toolChoice),
    headers: request.http?.headers,
    providerOptions: requestProviderOptions(request.providerOptions, packageName, modelID, optionKey)
  };
}
function prompt(request) {
  const system = request.system.map((part) => part.text).filter(Boolean).join("\n\n");
  const pending = [];
  const messages = request.messages.flatMap((input, index) => {
    if (input.role !== "tool") return message(input);
    const lowered = toolMessage(input);
    pending.push(...lowered.media);
    if (request.messages[index + 1]?.role === "tool" || pending.length === 0) return lowered.messages;
    const media = [...pending];
    pending.length = 0;
    return [
      ...lowered.messages,
      {
        role: "user",
        content: [{ type: "text", text: "Attached media from tool result:" }, ...media]
      }
    ];
  });
  if (!system.length) return messages;
  return [{ role: "system", content: system }, ...messages];
}
function message(input) {
  switch (input.role) {
    case "system":
      return [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: wrapSystemUpdate(input.content.filter((part) => part.type === "text"))
            }
          ]
        }
      ];
    case "user":
      return [{ role: "user", content: input.content.flatMap(userPart) }];
    case "assistant":
      return [{ role: "assistant", content: input.content.flatMap(assistantPart) }];
  }
}
function toolMessage(input) {
  const media = [];
  const content = input.content.flatMap((part) => {
    if (part.type !== "tool-result" || part.result.type !== "content") return toolResultPart(part);
    const value = part.result.value.filter((item) => {
      if (item.type !== "file") return true;
      if (!item.mime.startsWith("image/") && item.mime !== "application/pdf") return true;
      media.push({
        type: "file",
        mediaType: item.mime,
        data: fileData(toolFileMedia(item).media),
        filename: item.name
      });
      return false;
    });
    return toolResultPart({
      ...part,
      result: value.length === 0 ? { type: "text", value: "Media attached in the following user message." } : { ...part.result, value }
    });
  });
  return {
    messages: content.length ? [{ role: "tool", content }] : [],
    media
  };
}
function userPart(part) {
  if (part.type === "text") return [{ type: "text", text: part.text }];
  if (part.type === "media")
    return [{ type: "file", mediaType: part.media.mediaType, data: fileData(part.media), filename: part.filename }];
  return [];
}
function assistantPart(part) {
  switch (part.type) {
    case "compaction":
      throw unsupportedOperation({
        operation: "compaction-replay",
        provider: part.provider,
        message: "AI SDK routes cannot replay native provider compaction state"
      });
    case "text":
      return [{ type: "text", text: part.text, providerOptions: metadataProviderOptions(part.providerMetadata) }];
    case "media":
      return [{ type: "file", mediaType: part.media.mediaType, data: fileData(part.media), filename: part.filename }];
    case "reasoning":
      return [{ type: "reasoning", text: part.text, providerOptions: metadataProviderOptions(part.providerMetadata) }];
    case "tool-call":
      return [
        {
          type: "tool-call",
          toolCallId: part.id,
          toolName: part.name,
          input: part.input,
          providerExecuted: part.providerExecuted,
          providerOptions: metadataProviderOptions(part.providerMetadata)
        }
      ];
    case "tool-result":
      return toolResultPart(part);
    case "effort":
      throw unsupportedContent("AI SDK", "assistant", [
        "text",
        "media",
        "reasoning",
        "tool-call",
        "tool-result"
      ]);
  }
}
function fileData(media) {
  const source = media.source;
  if (source.type === "bytes" || source.type === "base64") return source.data;
  if (source.type === "url") return new URL(source.url);
  throw unsupportedOperation({
    operation: "media-ref",
    provider: source.provider,
    message: "AI SDK routes cannot forward provider media references"
  });
}
function toolResultPart(part) {
  if (part.type !== "tool-result") return [];
  return [
    {
      type: "tool-result",
      toolCallId: part.id,
      toolName: part.name,
      output: toolOutput(part.result),
      providerOptions: metadataProviderOptions(part.providerMetadata)
    }
  ];
}
function toolOutput(result) {
  switch (result.type) {
    case "text":
    case "error":
      return { type: "text", value: stringify(result.value) };
    case "content":
      return {
        type: "content",
        value: result.value.map((item) => {
          if (item.type === "text") return { type: "text", text: item.text };
          const data = /^data:[^;,]+(?:;[^,]*)*;base64,(.*)$/s.exec(item.uri)?.[1];
          const image = item.mime.toLowerCase().startsWith("image/");
          if (data !== void 0)
            return image ? { type: "image-data", data, mediaType: item.mime } : { type: "file-data", data, mediaType: item.mime, filename: item.name };
          return image ? { type: "image-url", url: item.uri } : { type: "file-url", url: item.uri };
        })
      };
    case "json":
      return { type: "json", value: jsonValue(result.value) };
  }
}
function tool(input) {
  return {
    type: "function",
    name: input.name,
    description: input.description,
    inputSchema: input.inputSchema
  };
}
function toolChoice(input) {
  if (!input) return void 0;
  if (input.type === "tool") return input.name === void 0 ? void 0 : { type: "tool", toolName: input.name };
  return { type: input.type };
}
function requestProviderOptions(input, packageName, modelID, optionKey) {
  if (!input) return void 0;
  const options = jsonObject(input);
  if (packageName === "@ai-sdk/gateway") return gatewayProviderOptions(modelID, options);
  if (packageName === "@ai-sdk/azure") return { openai: options, azure: options };
  return { [optionKey]: options };
}
function metadataProviderOptions(input) {
  if (!input) return void 0;
  return Object.fromEntries(Object.entries(input).map(([key, value]) => [key, jsonObject(value)]));
}
function streamLanguage(language, options, http) {
  const state = { toolNames: {}, open: {} };
  return unwrap(
    gen(function* () {
      const context$1 = yield* context();
      return yield* tryPromise({
        try: () => http ? httpMiddleware.run({ http, context: context$1 }, () => language.doStream(options)) : language.doStream(options),
        catch: (error) => llmError(error, "request")
      });
    }).pipe(
      map(
        (result) => fromReadableStream({
          evaluate: () => result.stream,
          onError: (error) => llmError(error, "read")
        }).pipe(
          mapEffect((event) => streamPartEvents(state, event)),
          flatMap((events) => fromIterable(events))
        )
      )
    )
  );
}
function streamPartEvents(state, event) {
  switch (event.type) {
    case "stream-start":
    case "response-metadata":
    case "raw":
    case "file":
    case "source":
    case "tool-approval-request":
      return succeed([]);
    case "text-start":
      return succeed(openFragment(state, "text", event.id, providerMetadata(event.providerMetadata)));
    case "text-delta":
      return succeed([
        ...openFragment(state, "text", event.id),
        LLMEvent.textDelta({
          id: event.id,
          text: event.delta,
          providerMetadata: providerMetadata(event.providerMetadata)
        })
      ]);
    case "text-end":
      return succeed(closeFragment(state, "text", event.id, providerMetadata(event.providerMetadata)));
    case "reasoning-start":
      return succeed(openFragment(state, "reasoning", event.id, providerMetadata(event.providerMetadata)));
    case "reasoning-delta":
      return succeed([
        ...openFragment(state, "reasoning", event.id),
        LLMEvent.reasoningDelta({
          id: event.id,
          text: event.delta,
          providerMetadata: providerMetadata(event.providerMetadata)
        })
      ]);
    case "reasoning-end":
      return succeed(closeFragment(state, "reasoning", event.id, providerMetadata(event.providerMetadata)));
    case "tool-input-start":
      state.toolNames[event.id] = event.toolName;
      return succeed([
        LLMEvent.toolInputStart({
          id: event.id,
          name: event.toolName,
          providerExecuted: event.providerExecuted,
          providerMetadata: providerMetadata(event.providerMetadata)
        })
      ]);
    case "tool-input-delta":
      return succeed([
        LLMEvent.toolInputDelta({ id: event.id, name: state.toolNames[event.id] ?? "unknown", text: event.delta })
      ]);
    case "tool-input-end":
      return succeed([
        LLMEvent.toolInputEnd({
          id: event.id,
          name: state.toolNames[event.id] ?? "unknown",
          providerMetadata: providerMetadata(event.providerMetadata)
        })
      ]);
    case "tool-call":
      state.toolNames[event.toolCallId] = event.toolName;
      return parseToolInput("aisdk", event.toolName, event.input).pipe(
        map((input) => [
          LLMEvent.toolCall({
            id: event.toolCallId,
            name: event.toolName,
            input,
            providerExecuted: event.providerExecuted,
            providerMetadata: providerMetadata(event.providerMetadata)
          })
        ]),
        catch_(
          (error) => event.providerExecuted ? fail(error) : succeed([
            LLMEvent.toolInputError({
              id: event.toolCallId,
              name: event.toolName,
              raw: event.input
            })
          ])
        )
      );
    case "tool-result":
      delete state.toolNames[event.toolCallId];
      return succeed([
        LLMEvent.toolResult({
          id: event.toolCallId,
          name: event.toolName,
          result: ToolResultValue.make(event.result, event.isError ? "error" : "json"),
          providerExecuted: true,
          providerMetadata: providerMetadata(event.providerMetadata)
        })
      ]);
    case "finish":
      return succeed([
        LLMEvent.finish({
          reason: finishReason(event.finishReason),
          raw: event.finishReason.raw,
          usage: usage(event.usage),
          providerMetadata: providerMetadata(event.providerMetadata)
        })
      ]);
    case "error":
      return fail(llmError(event.error, "read"));
  }
}
function openFragment(state, kind, id, providerMetadata2) {
  const open = state.open[kind];
  if (open === id) return [];
  state.open[kind] = id;
  const start = kind === "text" ? LLMEvent.textStart({ id, providerMetadata: providerMetadata2 }) : LLMEvent.reasoningStart({ id, providerMetadata: providerMetadata2 });
  if (open === void 0) return [start];
  return [fragmentEnd(kind, open), start];
}
function closeFragment(state, kind, id, providerMetadata2) {
  if (state.open[kind] !== id) return [];
  state.open[kind] = void 0;
  return [fragmentEnd(kind, id, providerMetadata2)];
}
function fragmentEnd(kind, id, providerMetadata2) {
  return kind === "text" ? LLMEvent.textEnd({ id, providerMetadata: providerMetadata2 }) : LLMEvent.reasoningEnd({ id, providerMetadata: providerMetadata2 });
}
function usage(input) {
  const output = {
    inputTokens: input.inputTokens.total,
    nonCachedInputTokens: input.inputTokens.noCache,
    cacheReadInputTokens: input.inputTokens.cacheRead,
    cacheWriteInputTokens: input.inputTokens.cacheWrite,
    outputTokens: input.outputTokens.total,
    reasoningTokens: input.outputTokens.reasoning,
    totalTokens: input.inputTokens.total === void 0 || input.outputTokens.total === void 0 ? void 0 : input.inputTokens.total + input.outputTokens.total
  };
  return Object.values(output).some((value) => value !== void 0) ? output : void 0;
}
function finishReason(value) {
  return value.unified === "other" ? "unknown" : value.unified;
}
function providerMetadata(value) {
  return is(ProviderMetadata)(value) ? value : void 0;
}
function jsonObject(input) {
  return Object.fromEntries(Object.entries(input).map(([key, value]) => [key, jsonValue(value)]));
}
function jsonValue(input) {
  try {
    const encoded = JSON.stringify(input);
    return encoded === void 0 ? null : decodeUnknownSync(fromJsonString(Json))(encoded);
  } catch {
    return stringify(input);
  }
}
function llmError(error, operation) {
  if (error instanceof AIError) return error;
  if (APICallError.isInstance(error)) return apiCallError(error);
  const network = networkFailure(error);
  if (network)
    return new AIError({
      reason: new TransportError({
        message: network.message.trim() === "" ? unknownErrorMessage(error) : network.message,
        cause: error,
        transport: "http",
        operation,
        code: network.code
      })
    });
  return httpFailure({
    message: unknownErrorMessage(error),
    data: errorValue(error) ?? error,
    responseBody: errorBody(error),
    cause: error
  });
}
const errorValue = (error) => isRecord(error) ? error.value : void 0;
const NETWORK_ERROR_CODES = /* @__PURE__ */ new Set([
  "ECONNRESET",
  "ECONNREFUSED",
  "ETIMEDOUT",
  "EPIPE",
  "ENOTFOUND",
  "EAI_AGAIN",
  "ENETUNREACH",
  "EHOSTUNREACH",
  "ENETDOWN",
  "ConnectionRefused",
  "ConnectionClosed",
  "FailedToOpenSocket"
]);
const NETWORK_ERROR_MESSAGES = /* @__PURE__ */ new Set([
  "fetch failed",
  "failed to fetch",
  "terminated",
  "other side closed",
  "sse read timed out",
  HEADER_TIMEOUT_MESSAGE.toLowerCase()
]);
const NativeErrorShape = Struct({
  message: String$1,
  code: optionalKey(String$1),
  cause: optionalKey(Unknown)
});
const decodeNativeErrorShape = decodeUnknownOption(NativeErrorShape);
function networkFailure(error, depth = 0) {
  if (depth > 4) return void 0;
  const shape = getOrUndefined(decodeNativeErrorShape(error));
  if (!shape) return void 0;
  const cause = networkFailure(shape.cause, depth + 1);
  if (cause) return cause;
  if (shape.code !== void 0 && (NETWORK_ERROR_CODES.has(shape.code) || shape.code.startsWith("UND_ERR")))
    return { message: shape.message, code: shape.code };
  if (NETWORK_ERROR_MESSAGES.has(shape.message.trim().toLowerCase()))
    return { message: shape.message, code: shape.code };
  return void 0;
}
function apiCallError(error) {
  const failure = httpFailure({
    message: providerErrorMessage(error),
    url: error.url,
    status: error.statusCode,
    data: error.data,
    responseHeaders: error.responseHeaders,
    responseBody: error.responseBody ?? errorBody(error.data),
    cause: error
  });
  if (error.statusCode !== void 0 || !error.isRetryable) return failure;
  const code = networkFailure(error.cause)?.code;
  return new AIError({
    reason: new TransportError({
      message: failure.message,
      body: failure.reason.body,
      http: failure.reason.http,
      cause: failure.reason.cause,
      transport: "http",
      operation: "request",
      url: error.url,
      ...code === void 0 ? {} : { code }
    })
  });
}
function errorBody(value) {
  if (typeof value === "string") return value;
  if (value instanceof Error || !is(Json)(value)) return void 0;
  return encodeJson(value);
}
const ProviderErrorDetail = Struct({
  message: optionalKey(String$1),
  code: optionalKey(Union([String$1, Finite]))
});
const ProviderErrorBody = Struct({
  ...ProviderErrorDetail.fields,
  error: optionalKey(ProviderErrorDetail)
});
const decodeProviderError = decodeUnknownOption(
  Union([ProviderErrorBody, fromJsonString(ProviderErrorBody)])
);
function unknownErrorMessage(error) {
  const message2 = error instanceof Error ? error.message : typeof error === "string" ? error : [error, errorValue(error)].map((value) => getOrUndefined(decodeProviderError(value))).flatMap((decoded) => [decoded?.error?.message, decoded?.message]).find((value) => value?.trim()) ?? "";
  return message2.trim() === "" ? "Provider request failed" : message2;
}
function providerErrorMessage(error) {
  const data = getOrUndefined(decodeProviderError(error.data));
  const body = getOrUndefined(decodeProviderError(error.responseBody));
  const details = [data?.error, data, body?.error, body];
  const message2 = details.map((detail) => detail?.message).find((value2) => value2?.trim());
  const value = details.map((detail) => detail?.code).find((value2) => value2 !== void 0);
  const code = value === void 0 ? void 0 : String(value);
  const prefix = error.statusCode === void 0 ? "Provider request failed" : `Provider request failed with HTTP ${error.statusCode}`;
  return error.message.trim() !== "" ? error.message : message2 ?? (code === void 0 ? prefix : `${prefix}: ${code}`);
}
const node = makeLocationNode({ service: Service, layer: locationLayer, deps: [httpFetch] });

export { InitError, Service, locationLayer, node };
