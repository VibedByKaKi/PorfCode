import * as ProviderShared from "./shared.mjs";
import '../../../schema/src/tool.mjs';
import { parseDataUrl, from, url, base64 } from '../media.mjs';
import '../schema/ids.mjs';
import '../schema/options.mjs';
import { SystemMessage, AssistantMessage, ToolMessage, ToolDefinition, ToolChoice, MediaPart } from '../schema/messages.mjs';
import '../schema/events.mjs';
import { AIError, InvalidRequestError, UnsupportedOperationError, InvalidProviderOutputError } from '../schema/errors.mjs';
import { decodeJson, encodeJson } from '../utils/json.mjs';
export { Json } from '../utils/json.mjs';
import { isRecord } from '../utils/record.mjs';
import { toolsUpdate, foldTools, withdrawnTools } from '../tool-updates.mjs';
import { optional, NullOr, Array as ArraySchema, declare, Record, Unknown, String as String$1, decodeUnknownOption, Struct, optionalKey, UndefinedOr, catchDecoding, is, Json, Finite, isGreaterThanOrEqualTo, Union, makeFilter, decodeTo, toType } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { mapError, try as try_, map, gen, fnUntraced, succeed, callback, fail } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { getOrUndefined, filter, some } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { set, fromInput } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/Headers.mjs';
import { post, setHeaders, bodyText, bodyUint8Array } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientRequest.mjs';
import { forbidden, transform } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/SchemaGetter.mjs';
import { transformOptional } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/SchemaTransformation.mjs';
import { isNotNullish } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Predicate.mjs';

const isJson = is(Json);
const JsonObject = Record(String$1, Unknown);
const optionalArray = (schema) => optional(ArraySchema(schema));
const optionalNull = (schema) => optional(NullOr(schema));
const optionalNullish = (schema) => optional(NullOr(schema)).pipe(
  decodeTo(
    optional(toType(schema)),
    transformOptional({
      decode: filter(isNotNullish),
      encode: (value) => value
    })
  )
);
const lenient = (schema) => optionalKey(
  UndefinedOr(schema).pipe(catchDecoding(() => succeed(some(void 0))))
);
const billedAmount = lenient(Finite.check(isGreaterThanOrEqualTo(0)));
const ReportedBilling = Struct({
  cost: billedAmount
});
const CopilotBilling = Struct({
  copilot_usage: Struct({ total_nano_aiu: Finite.check(isGreaterThanOrEqualTo(0)) })
});
const decodeCopilotBilling = decodeUnknownOption(CopilotBilling);
const reportedBilling = (usage, ...frames) => {
  const reported = getOrUndefined(decodeUnknownOption(ReportedBilling)(usage))?.cost;
  if (reported !== void 0) return { cost: reported };
  const nanoAiu = frames.map((frame) => getOrUndefined(decodeCopilotBilling(frame))?.copilot_usage.total_nano_aiu).find((value) => value !== void 0);
  return nanoAiu === void 0 ? {} : { cost: nanoAiu / 1e11 };
};
const contentFilterCategory = (...sources) => sources.flatMap((source) => isRecord(source) ? Object.entries(source) : []).find(([, value]) => isRecord(value) && "filtered" in value ? value.filtered === true : Boolean(value))?.[0];
const withUntypedFrames = (event) => Union([
  event,
  JsonObject.check(makeFilter((frame) => !("type" in frame))).pipe(
    decodeTo(event, {
      decode: transform((frame) => ({ ...frame, type: frame.error != null ? "error" : "ignored" })),
      encode: forbidden(() => "Untyped stream frames are decode-only")
    })
  )
]);
const knownString = () => declare((value) => typeof value === "string", {
  expected: "string"
});
const OPENAI_PROMPT_CACHE_KEY_MAX_LENGTH = 64;
const acceptsAffinity = (model) => {
  const cache = model.capabilities?.cache;
  return cache === false ? void 0 : cache?.affinity;
};
const sendsPromptCacheKey = (request) => request.cache !== "none" && acceptsAffinity(request.model) !== false;
const promptCacheKey = (request) => {
  if (!sendsPromptCacheKey(request) || request.affinity === void 0) return void 0;
  const chars = Array.from(request.affinity);
  if (chars.length <= OPENAI_PROMPT_CACHE_KEY_MAX_LENGTH) return request.affinity;
  return chars.slice(0, OPENAI_PROMPT_CACHE_KEY_MAX_LENGTH).join("");
};
const totalTokens = (inputTokens, outputTokens, total) => {
  if (total !== void 0) return total;
  if (inputTokens === void 0 && outputTokens === void 0) return void 0;
  return (inputTokens ?? 0) + (outputTokens ?? 0);
};
const subtractTokens = (total, subtrahend) => {
  if (total === void 0) return void 0;
  if (subtrahend === void 0) return total;
  return Math.max(0, total - subtrahend);
};
const sumTokens = (...values) => {
  if (values.every((value) => value === void 0)) return void 0;
  return values.reduce((acc, value) => acc + (value ?? 0), 0);
};
const fitThinkingBudget = (budget, maxTokens, minimum = 1) => maxTokens === void 0 || budget <= maxTokens / 2 ? budget : Math.max(minimum, Math.floor(maxTokens / 2));
const eventError = (route, message, body, cause) => new AIError({
  reason: new InvalidProviderOutputError({ route, message, body, cause })
});
const parseJson = (route, input, message) => try_({
  try: () => decodeJson(input),
  catch: (cause) => eventError(route, message, input, cause)
});
const joinText = (parts) => parts.map((part) => part.text).join("\n");
const escapeSystemUpdateText = (text) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const wrapSystemUpdate = (parts) => `<system-update>
${escapeSystemUpdateText(joinText(parts))}
</system-update>`;
const systemUpdateText = fnUntraced(function* (route, message) {
  const content = [];
  for (const part of message.content) {
    if (!supportsContent(part, ["text"])) return yield* unsupportedContent(route, "system", ["text"]);
    content.push(part);
  }
  return content;
});
const wrappedSystemUpdate = fnUntraced(function* (route, message) {
  const content = yield* systemUpdateText(route, message);
  return { type: "text", text: wrapSystemUpdate(content), cache: content.at(-1)?.cache };
});
const parseToolInput = (route, name, raw) => parseJson(route, raw || "{}", `Invalid JSON input for ${route} tool call ${name}`);
const requireInlineMedia = (route, asset) => {
  const inline = asset.inline();
  return inline ? succeed(inline) : fail(inlineRequired(route, asset));
};
const inlineRequired = (route, asset) => invalidRequest(
  `${route} requires inline media (bytes or base64); ${asset.source.type} sources must be materialized first`
);
const mediaUrl = (asset) => asset.source.type === "url" ? asset.source.url : void 0;
const mediaReference = (asset, provider, label) => {
  const inline = asset.inline();
  if (inline) return succeed({ type: "dataUrl", value: inline.dataUrl });
  const url = mediaUrl(asset);
  if (url) return succeed({ type: "url", value: url });
  if (provider !== void 0 && asset.source.type === "ref" && asset.source.provider === provider)
    return succeed({ type: "ref", value: asset.source.id });
  const accepted = provider === void 0 ? "" : `, and ${provider} references`;
  const got = asset.source.type === "ref" ? `; got ${asset.source.provider}:${asset.source.id}` : "";
  return fail(invalidRequest(`${label} accepts inline bytes, data URLs, http(s) URLs${accepted}${got}`));
};
const toolFileMedia = (item) => {
  const parsed = parseDataUrl(item.uri);
  const asset = parsed ? from({ ...parsed.source, mediaType: item.mime }) : item.uri.includes("://") ? url(item.uri, { mediaType: item.mime }) : base64(item.uri, item.mime);
  return MediaPart.make(asset, { filename: item.name });
};
const toolResultText = (part) => {
  if (part.result.type === "text") return String(part.result.value);
  if (part.result.type === "error") {
    const value = part.result.value;
    const prototype = typeof value === "object" && value !== null && !Array.isArray(value) && Object.getPrototypeOf(value);
    const structured = Array.isArray(value) || prototype === Object.prototype || prototype === null;
    return structured && isJson(value) ? encodeJson(value) : String(value);
  }
  return encodeJson(part.result.value);
};
const errorText = (error) => {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  if (typeof error === "number" || typeof error === "boolean" || typeof error === "bigint") return String(error);
  if (error === null) return "null";
  if (error === void 0) return "undefined";
  return "Unknown stream error";
};
const invalidRequest = (message, cause) => new AIError({
  reason: new InvalidRequestError({ message, cause })
});
const unsupportedOperation = (input) => new AIError({
  reason: new UnsupportedOperationError({
    operation: input.operation,
    message: input.message,
    provider: input.provider,
    route: input.route,
    cause: input.cause
  })
});
const flattenTools = (tools, path = []) => {
  const flat = tools.flatMap((tool) => {
    if (tool.type === "namespace") return flattenTools(tool.tools, [...path, tool.name]);
    if (path.length === 0) return [tool];
    return [new ToolDefinition({ ...tool, name: [...path, tool.name].join("_") })];
  });
  return [...new Map(flat.map((tool) => [tool.name, tool])).values()];
};
const flattenRequest = (request) => {
  const all = [...request.tools, ...request.messages.flatMap((message) => toolsUpdate(message)?.add ?? [])];
  const declared = new Set(flattenTools(all).map((tool) => tool.name));
  const flatten = (part) => flattenToolName(part, declared);
  let tools = request.tools;
  const messages = request.messages.map((message) => {
    if (message.role === "system" && message.tools !== void 0) {
      const next = foldTools(tools, message.tools.add, message.tools.remove);
      const remove = withdrawnTools(tools, next);
      tools = next;
      return new SystemMessage({ ...message, tools: { add: flattenTools(message.tools.add), remove } });
    }
    if (message.role === "assistant") {
      const content2 = message.content.map(
        (part) => part.type === "tool-call" || part.type === "tool-result" ? flatten(part) : part
      );
      return sameParts(content2, message.content) ? message : new AssistantMessage({ ...message, content: content2 });
    }
    if (message.role !== "tool") return message;
    const content = message.content.map(flatten);
    return sameParts(content, message.content) ? message : new ToolMessage({ ...message, content });
  });
  return {
    ...request,
    tools: flattenTools(request.tools),
    messages,
    toolChoice: flattenToolChoice(request.toolChoice, all, declared)
  };
};
const flattenToolChoice = (choice, tools, declared) => {
  if (choice?.type !== "tool" || choice.name === void 0 || declared.has(choice.name)) return choice;
  const name = new Map(namespacedPaths(tools)).get(choice.name);
  return name === void 0 ? choice : new ToolChoice({ ...choice, name });
};
const namespacedPaths = (tools, path = []) => tools.flatMap((tool) => {
  if (tool.type === "namespace") return namespacedPaths(tool.tools, [...path, tool.name]);
  return path.length === 0 ? [] : [[[...path, tool.name].join("."), [...path, tool.name].join("_")]];
});
const flattenToolName = (part, declared) => {
  const flat = part.namespace === void 0 ? part.name : `${part.namespace}_${part.name}`;
  const name = declared.has(flat) ? flat : flat.replace(/[^a-zA-Z0-9_-]/g, "_") || "_";
  return name === part.name && part.namespace === void 0 ? part : { ...part, name, namespace: void 0 };
};
const sameParts = (next, previous) => next.every((part, index) => part === previous[index]);
const matchToolChoice = (route, toolChoice, cases) => gen(function* () {
  if (toolChoice.type === "auto") return cases.auto();
  if (toolChoice.type === "none") return cases.none();
  if (toolChoice.type === "required") return cases.required();
  if (!toolChoice.name) return yield* invalidRequest(`${route} tool choice requires a tool name`);
  return cases.tool(toolChoice.name);
});
const formatContentTypes = (types) => {
  if (types.length <= 1) return types[0] ?? "";
  if (types.length === 2) return `${types[0]} and ${types[1]}`;
  return `${types.slice(0, -1).join(", ")}, and ${types.at(-1)}`;
};
const supportsContent = (part, types) => types.includes(part.type);
const unsupportedContent = (route, role, types) => invalidRequest(`${route} ${role} messages only support ${formatContentTypes(types)} content for now`);
const validateWith = (decode) => (payload) => decode(payload).pipe(mapError((error) => invalidRequest(error.message, error)));
const buildJsonPost = (input, compressed) => {
  const headers = set(fromInput(input.headers), "content-type", "application/json");
  if (!compressed)
    return post(input.url).pipe(
      setHeaders(headers),
      bodyText(input.body, "application/json")
    );
  return post(input.url).pipe(
    setHeaders(set(headers, "content-encoding", compressed.encoding)),
    bodyUint8Array(compressed.body, "application/json")
  );
};
const jsonPostEffect = (input) => map(compressBodyAsync(input.body, input.encoding), (compressed) => buildJsonPost(input, compressed));
const fastGzipThreshold = 2 * 1024 * 1024;
const gzipOptions = (text) => text.length > fastGzipThreshold ? { level: 1 } : {};
function compressBodyAsync(text, encoding) {
  if (encoding === void 0 || encoding === "none") return succeed(void 0);
  const zlib = globalThis.process?.getBuiltinModule?.("node:zlib");
  if (!zlib) return succeed(void 0);
  return callback((resume) => {
    const onDone = (error, body) => {
      resume(succeed(error || !body ? void 0 : { encoding, body }));
    };
    try {
      if (encoding === "zstd") {
        if (typeof zlib.zstdCompress !== "function") return resume(succeed(void 0));
        zlib.zstdCompress(text, onDone);
        return;
      }
      if (typeof zlib.gzip !== "function") return resume(succeed(void 0));
      zlib.gzip(text, gzipOptions(text), onDone);
    } catch {
      resume(succeed(void 0));
    }
  });
}

export { JsonObject, OPENAI_PROMPT_CACHE_KEY_MAX_LENGTH, ReportedBilling, acceptsAffinity, contentFilterCategory, decodeJson, encodeJson, errorText, eventError, fitThinkingBudget, flattenRequest, flattenTools, inlineRequired, invalidRequest, isRecord, joinText, jsonPostEffect, knownString, lenient, matchToolChoice, mediaReference, mediaUrl, optionalArray, optionalNull, optionalNullish, parseJson, parseToolInput, promptCacheKey, reportedBilling, requireInlineMedia, sendsPromptCacheKey, subtractTokens, sumTokens, supportsContent, systemUpdateText, toolFileMedia, toolResultText, totalTokens, unsupportedContent, unsupportedOperation, validateWith, withUntypedFrames, wrapSystemUpdate, wrappedSystemUpdate };
