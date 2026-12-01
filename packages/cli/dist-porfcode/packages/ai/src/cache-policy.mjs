import { CacheHint } from './schema/options.mjs';
import { ToolDefinition, ToolMessage, AssistantMessage, UserMessage, SystemMessage } from './schema/messages.mjs';
import { effortUpdate } from './effort-updates.mjs';
import { toolsUpdate } from './tool-updates.mjs';

const AUTO = {
  tools: true,
  system: true,
  messages: { tail: 1 }
};
const NONE = {};
const BREAKPOINT_CAP = 4;
const resolve = (policy) => {
  if (policy === "none") return NONE;
  if (typeof policy === "object" && !isAuto(policy)) return policy;
  return AUTO;
};
const isAuto = (policy) => policy === void 0 || policy === "auto" || typeof policy === "object" && policy.tools === void 0 && policy.system === void 0 && policy.messages === void 0;
const requestTTL = (request) => typeof request.cache === "object" ? request.cache.ttl : void 0;
const RESPECTS_INLINE_HINTS = /* @__PURE__ */ new Set([
  "alibaba-chat",
  "alibaba-messages",
  "anthropic-messages",
  "anthropic-compatible-messages",
  "bedrock-mantle-messages",
  "cloudflare-ai-gateway-messages",
  "google-vertex-messages",
  "meta-messages",
  "minimax-messages",
  "moonshot-messages",
  "vercel-ai-gateway-messages",
  "zai-coding-messages",
  "bedrock-converse",
  "openrouter",
  "digitalocean"
]);
const QWEN = { system: true, messages: { tail: 1 } };
const gatewayPolicy = (modelID) => {
  const id = modelID.replace(/^~/, "");
  if (id.startsWith("anthropic/")) return AUTO;
  if (id.startsWith("qwen/") || id.startsWith("alibaba/qwen")) return QWEN;
  return NONE;
};
const makeHint = (ttl) => ttl !== void 0 ? new CacheHint({ type: "ephemeral", ttl }) : new CacheHint({ type: "ephemeral" });
const markLastTool = (tools, hint, budget) => {
  const target = tools.at(-1);
  if (target === void 0) return tools;
  if (target.type === "namespace") {
    const nested = markLastTool(target.tools, hint, budget);
    return nested === target.tools ? tools : [...tools.slice(0, -1), { ...target, tools: nested }];
  }
  if (target.cache || budget.remaining === 0) return tools;
  budget.remaining -= 1;
  return [...tools.slice(0, -1), new ToolDefinition({ ...target, cache: hint })];
};
const countToolHints = (tools) => tools.reduce(
  (count, tool) => count + (tool.type === "tool" ? tool.cache === void 0 ? 0 : 1 : countToolHints(tool.tools)),
  0
);
const markSystemBoundaries = (system, hint, budget) => {
  if (system.length === 0) return system;
  let changed = false;
  const next = system.map((part, index) => {
    if (index !== 0 && index !== system.length - 1 || part.cache || budget.remaining === 0) return part;
    budget.remaining -= 1;
    changed = true;
    return { ...part, cache: hint };
  });
  return changed ? next : system;
};
const lastIndexOfRole = (messages, role) => messages.findLastIndex((m) => m.role === role);
const isCacheablePart = (part) => part.type !== "compaction" && part.type !== "effort";
const markMessageAt = (messages, index, hint, budget) => {
  if (index < 0 || index >= messages.length) return messages;
  const target = messages[index];
  if (target.content.length === 0) return messages;
  const lastTextIndex = target.content.findLastIndex((part) => part.type === "text");
  const markAt = lastTextIndex >= 0 ? lastTextIndex : target.content.findLastIndex(isCacheablePart);
  const existing = target.content[markAt];
  if (!existing || !isCacheablePart(existing) || existing.cache || budget.remaining === 0) return messages;
  budget.remaining -= 1;
  const next = cachePartAt(target, markAt, hint);
  const result = messages.slice();
  result[index] = next;
  return result;
};
const cachePartAt = (message, index, hint) => {
  switch (message.role) {
    case "system":
      return new SystemMessage({ ...message, content: cacheContentAt(message.content, index, hint) });
    case "user":
      return new UserMessage({ ...message, content: cacheContentAt(message.content, index, hint) });
    case "assistant":
      return new AssistantMessage({ ...message, content: cacheContentAt(message.content, index, hint) });
    case "tool":
      return new ToolMessage({ ...message, content: cacheContentAt(message.content, index, hint) });
  }
};
const cacheContentAt = (content, index, hint) => content.map((part, i) => i === index ? { ...part, cache: hint } : part);
const markMessages = (messages, strategy, hint, budget) => {
  if (messages.length === 0) return messages;
  if (strategy === "latest-user-message")
    return markMessageAt(messages, lastIndexOfRole(messages, "user"), hint, budget);
  if (strategy === "latest-assistant")
    return markMessageAt(messages, lastIndexOfRole(messages, "assistant"), hint, budget);
  let start = messages.length;
  let remaining = strategy.tail;
  while (remaining > 0 && start > 0) {
    start -= 1;
    if (!isMarker(messages[start])) remaining -= 1;
  }
  let next = messages;
  for (let i = start; i < messages.length; i++) if (!isMarker(messages[i])) next = markMessageAt(next, i, hint, budget);
  return next;
};
const isMarker = (message) => effortUpdate(message) !== void 0 || toolsUpdate(message) !== void 0;
const countHints = (request) => countToolHints(request.tools) + request.system.reduce((count, part) => count + (part.cache === void 0 ? 0 : 1), 0) + request.messages.reduce(
  (count, message) => count + message.content.reduce(
    (contentCount, part) => contentCount + (isCacheablePart(part) && part.cache !== void 0 ? 1 : 0),
    0
  ),
  0
);
const applyCachePolicy = (request) => {
  const policy = selectPolicy(request);
  if (!policy.tools && !policy.system && !policy.messages) return request;
  const hint = makeHint(requestTTL(request));
  const budget = { remaining: Math.max(0, BREAKPOINT_CAP - countHints(request)) };
  const tools = policy.tools ? markLastTool(request.tools, hint, budget) : request.tools;
  const system = policy.system ? markSystemBoundaries(request.system, hint, budget) : request.system;
  const messages = policy.messages ? markMessages(request.messages, policy.messages, hint, budget) : request.messages;
  if (tools === request.tools && system === request.system && messages === request.messages) return request;
  return { ...request, tools, system, messages };
};
const placesMarkers = (request) => {
  const policy = selectPolicy(request);
  return Boolean(policy.tools || policy.system || policy.messages);
};
const selectPolicy = (request) => {
  const format = request.model.compatibility?.cacheFormat;
  const route = request.model.route.id;
  const auto = isAuto(request.cache);
  if (format === "alibaba") return auto ? QWEN : { ...resolve(request.cache), tools: false };
  if (format === "anthropic") return resolve(request.cache);
  if (!RESPECTS_INLINE_HINTS.has(route)) return NONE;
  if (!auto) return resolve(request.cache);
  if (route === "openrouter" || route === "vercel-ai-gateway-messages") return gatewayPolicy(request.model.id);
  if (route === "alibaba-chat") return request.model.id.toLowerCase().startsWith("qwen") ? QWEN : NONE;
  return AUTO;
};

export { applyCachePolicy, placesMarkers, requestTTL };
