import * as CloudflareAIGateway from "./cloudflare-ai-gateway.mjs";
import { CloudflareRunDecisions } from '../protocols/cloudflare-run-decisions.mjs';
import { route as route$1 } from '../protocols/anthropic-messages.mjs';
import '../protocols/bedrock-converse.mjs';
import '../protocols/cohere-chat.mjs';
import '../protocols/gemini.mjs';
import '../protocols/google-decisions.mjs';
import '../protocols/google-embed-content.mjs';
import '../protocols/google-interactions.mjs';
import '../protocols/google-vertex-predict-embeddings.mjs';
import '../protocols/mistral-chat.mjs';
import { route as route$3 } from '../protocols/openai-chat.mjs';
import '../protocols/openai-decisions.mjs';
import '../protocols/openai-embeddings.mjs';
import '../protocols/openai-images.mjs';
import '../protocols/openai-compatible-chat.mjs';
import '../protocols/openai-compatible-responses.mjs';
import { route as route$2 } from '../protocols/openai-responses.mjs';
import '../protocols/open-responses.mjs';
import '../protocols/open-responses-channel.mjs';
import '../protocols/system-one.mjs';
import '../protocols/xai-responses.mjs';
import { bearerHeader } from '../route/auth.mjs';
import { apiKey } from '../route/auth-options.mjs';
import { ProviderID } from '../schema/ids.mjs';
import { mergeTransport } from '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import '../schema/errors.mjs';
import { encodeJson } from '../utils/json.mjs';
import { baseURL as baseURL$1, runBaseURL as runBaseURL$1, requireAccountId } from './cloudflare-shared.mjs';

const id = ProviderID.make("cloudflare-ai-gateway");
const authEnvVars = ["CLOUDFLARE_API_TOKEN", "CF_AIG_TOKEN"];
const baseURL = (input) => baseURL$1(input, id, "CloudflareAIGateway");
const runBaseURL = (input) => runBaseURL$1(input, id, "CloudflareAIGateway");
const passthroughURL = (input, provider2) => `https://gateway.ai.cloudflare.com/v1/${encodeURIComponent(requireAccountId(input, id, "CloudflareAIGateway"))}/${encodeURIComponent(gatewayId(input))}/${provider2}`;
const gatewayId = (input) => input.gatewayId?.trim() || "default";
const responsesRoute = route$2.with({
  id: "cloudflare-ai-gateway-responses",
  provider: id,
  endpoint: { baseURL: void 0 }
});
const messagesRoute = route$1.with({
  id: "cloudflare-ai-gateway-messages",
  provider: id,
  endpoint: { baseURL: void 0 }
});
const route = route$3.with({
  id: "cloudflare-ai-gateway-chat",
  provider: id,
  endpoint: { baseURL: void 0 }
});
const routes = [responsesRoute, messagesRoute, route];
const credential = (input, apply) => apiKey(
  { apiKey: input.gatewayApiKey ?? ("apiKey" in input ? input.apiKey : void 0) },
  authEnvVars,
  apply
);
const headers = (input) => ({
  ...input.metadata === void 0 ? {} : { "cf-aig-metadata": encodeJson(input.metadata) },
  ...input.cacheTtl === void 0 ? {} : { "cf-aig-cache-ttl": String(input.cacheTtl) },
  ...input.cacheKey === void 0 ? {} : { "cf-aig-cache-key": input.cacheKey },
  ...input.skipCache === void 0 ? {} : { "cf-aig-skip-cache": String(input.skipCache) },
  ...input.collectLog === void 0 ? {} : { "cf-aig-collect-log": String(input.collectLog) },
  ...input.http?.headers
});
const configure = (input) => {
  const custom = "auth" in input && input.auth ? input.auth : void 0;
  const rest = {
    endpoint: { baseURL: baseURL(input) },
    auth: custom ?? credential(input, (credential2) => credential2.bearer()),
    http: { ...input.http, headers: { "cf-aig-gateway-id": gatewayId(input), ...headers(input) } },
    providerOptions: input.providerOptions
  };
  const native = input.baseURL === void 0;
  const passthrough = (provider2) => native ? {
    ...rest,
    endpoint: { baseURL: passthroughURL(input, provider2) },
    auth: custom ?? credential(input, bearerHeader("cf-aig-authorization")),
    http: { ...input.http, headers: headers(input) }
  } : rest;
  const responsesConfigured = responsesRoute.with(passthrough("openai"));
  const messagesConfigured = messagesRoute.with(passthrough("anthropic/v1"));
  const chatConfigured = route.with(rest);
  const responses2 = (value) => responsesConfigured.model({
    id: native ? value.replace(/^openai\//, "") : value
  });
  const messages2 = (value) => messagesConfigured.model({
    id: native ? value.replace(/^anthropic\//, "").replaceAll(".", "-") : value
  });
  const chat2 = (value) => chatConfigured.model({ id: value.replace(/^workers-ai\//, "") });
  const decision = (value, providerOptions) => CloudflareRunDecisions.route.with({
    provider: id,
    endpoint: { baseURL: runBaseURL(input) },
    auth: rest.auth,
    ...mergeTransport(input, { http: { headers: rest.http.headers } })
  }).model({ id: value, providerOptions });
  return {
    id,
    model: (value) => {
      if (value.startsWith("openai/")) return responses2(value);
      if (value.startsWith("anthropic/")) return messages2(value);
      return chat2(value);
    },
    chat: chat2,
    responses: responses2,
    messages: messages2,
    decision,
    configure
  };
};
const provider = { id, configure };
const model = (modelID, settings) => configure(config(settings)).model(modelID);
const chat = (modelID, settings) => configure(config(settings)).chat(modelID);
const responses = (modelID, settings) => configure(config(settings)).responses(modelID);
const messages = (modelID, settings) => configure(config(settings)).messages(modelID);
const decisionModel = (modelID, settings) => {
  const input = config(settings);
  return configure(input).decision(modelID, input.providerOptions);
};
function config({
  accountId,
  apiKey,
  baseURL: configuredBaseURL,
  body,
  cacheKey,
  cacheTtl,
  collectLog,
  gatewayApiKey,
  gatewayId: gatewayId2,
  headers: headers2,
  metadata,
  skipCache,
  ...providerOptions
}) {
  const connection = configuredBaseURL === void 0 ? { accountId: accountId ?? "" } : { baseURL: configuredBaseURL };
  return {
    ...connection,
    apiKey,
    cacheKey,
    cacheTtl,
    collectLog,
    gatewayApiKey,
    gatewayId: gatewayId2,
    http: { headers: headers2, body },
    metadata,
    providerOptions,
    skipCache
  };
}

export { cloudflareAiGateway as CloudflareAIGateway, authEnvVars, baseURL, chat, configure, decisionModel, id, messages, messagesRoute, model, provider, responses, responsesRoute, route, routes, runBaseURL };
