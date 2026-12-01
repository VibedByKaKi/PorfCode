import * as VercelAIGateway from "./vercel-ai-gateway.mjs";
import { framing, protocol } from '../protocols/anthropic-messages.mjs';
import { framing as framing$1, protocol as protocol$2 } from '../protocols/openai-chat.mjs';
import { protocol as protocol$1 } from '../protocols/open-responses.mjs';
import { OpenAIDecisions } from '../protocols/openai-decisions.mjs';
import { OpenAIEmbeddings } from '../protocols/openai-embeddings.mjs';
import { OpenAIImages } from '../protocols/openai-images.mjs';
import { XAIImages } from '../protocols/xai-images.mjs';
import { validateWith } from '../protocols/shared.mjs';
import { gatewayProtocol } from '../protocols/utils/gateway-protocol.mjs';
import { Route } from '../route/client.mjs';
import { path } from '../route/endpoint.mjs';
import { sse } from '../route/framing.mjs';
import { deployment } from '../route/media.mjs';
import { ProviderID } from '../schema/ids.mjs';
import { mergeTransport, ReasoningEffort, ProviderMetadata } from '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import '../schema/errors.mjs';
import { toConfig, bearerRouteDefaults } from './settings.mjs';
import { fnUntraced } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { decodeUnknownEffect, Struct, optional, Number, String, Record, Unknown } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const id = ProviderID.make("vercel-ai-gateway");
const baseURL = "https://ai-gateway.vercel.sh/v1";
const GatewayOptionsSchema = Struct({
  gateway: optional(Record(String, Unknown)),
  upstream: optional(ProviderMetadata),
  reasoningEffort: optional(ReasoningEffort),
  thinking: optional(
    Struct({
      type: String,
      budgetTokens: optional(Number),
      budget_tokens: optional(Number)
    })
  ),
  cacheTTL: optional(String),
  cacheAnchorItems: optional(Number)
});
const decodeOptions = validateWith(decodeUnknownEffect(GatewayOptionsSchema));
const prepare = (api) => fnUntraced(function* (request) {
  const options = yield* decodeOptions(request.providerOptions ?? {});
  const providerOptions = (() => {
    if (!options.upstream && !options.gateway) return void 0;
    if (!options.gateway) return options.upstream;
    return { ...options.upstream, gateway: options.gateway };
  })();
  switch (api) {
    case "messages": {
      const effort = options.reasoningEffort;
      if (effort === void 0) return { request, body: { providerOptions } };
      const enabled = effort !== "none";
      const thinking = request.providerOptions?.thinking ?? { type: enabled ? "adaptive" : "disabled" };
      const next = {
        ...request,
        providerOptions: {
          ...request.providerOptions,
          effort: enabled ? effort : void 0,
          thinking
        }
      };
      return { request: next, body: { providerOptions } };
    }
    case "responses":
      return {
        request,
        body: {
          providerOptions,
          cache_ttl: options.cacheTTL,
          cache_anchor_items: options.cacheAnchorItems
        }
      };
    case "chat": {
      if (!options.thinking) return { request, body: { providerOptions } };
      const reasoning = {
        enabled: options.thinking.type !== "disabled",
        max_tokens: options.thinking.budgetTokens ?? options.thinking.budget_tokens
      };
      return { request, body: { providerOptions, reasoning } };
    }
  }
});
const route = (input) => Route.make({
  id: input.id,
  provider: id,
  providerMetadataKey: id,
  protocol: gatewayProtocol(input.protocol, { id: input.id, prepare: prepare(input.api) }),
  endpoint: path(input.path, { baseURL }),
  framing: input.framing,
  headers: ({ request }) => request.affinity ? { "x-session-affinity": request.affinity } : {},
  options: input.options
});
const messagesRoute = route({
  id: "vercel-ai-gateway-messages",
  protocol: protocol,
  api: "messages",
  path: "/messages",
  framing: framing,
  options: { http: { headers: { "anthropic-version": "2023-06-01" } } }
});
const responsesRoute = route({
  id: "vercel-ai-gateway-responses",
  protocol: protocol$1,
  api: "responses",
  path: "/responses",
  framing: sse,
  options: { providerOptions: { store: false, include: ["reasoning.encrypted_content"] } }
});
const chatRoute = route({
  id: "vercel-ai-gateway-chat",
  protocol: protocol$2,
  api: "chat",
  path: "/chat/completions",
  framing: framing$1
});
const routes = [messagesRoute, responsesRoute, chatRoute];
const imageSizing = (request) => {
  if (!/^(spacexai|xai)\//.test(request.model.id)) return OpenAIImages.pixelSize(request);
  if (request.aspect === void 0 && request.resolution === void 0) return void 0;
  return { providerOptions: { xai: { aspect_ratio: request.aspect, resolution: XAIImages.resolution(request) } } };
};
const configure = (input = {}) => {
  const configured = bearerRouteDefaults(input, ["AI_GATEWAY_API_KEY", "VERCEL_OIDC_TOKEN"], baseURL);
  const messages2 = (modelID) => messagesRoute.with(configured).model({
    id: modelID,
    // Recorded Gateway translations for non-Claude models return thinking with empty signatures.
    compatibility: { requireSignature: modelID.startsWith("anthropic/") }
  });
  const responses2 = (modelID) => responsesRoute.with(configured).model({ id: modelID });
  const chat2 = (modelID) => chatRoute.with(configured).model({ id: modelID, compatibility: { reasoningField: "reasoning" } });
  const model2 = (modelID) => {
    if (/^(openai\/gpt-|spacexai\/grok-)/.test(modelID)) return responses2(modelID);
    if (modelID.startsWith("meta/muse-")) return chat2(modelID);
    return messages2(modelID);
  };
  const media = deployment({ ...input, baseURL: configured.endpoint.baseURL }, configured.auth);
  const image2 = (modelID, providerOptions) => OpenAIImages.model({ ...media, id: modelID, provider: id, providerOptions, sizing: imageSizing });
  const decisionRoute = OpenAIDecisions.route.with({
    provider: id,
    endpoint: { baseURL: configured.endpoint.baseURL },
    auth: configured.auth,
    ...mergeTransport(input)
  });
  const decision2 = (modelID, providerOptions) => decisionRoute.model({ id: modelID, providerOptions });
  const embeddingRoute = OpenAIEmbeddings.route.with({
    provider: id,
    endpoint: { baseURL: configured.endpoint.baseURL },
    auth: configured.auth,
    ...mergeTransport(input)
  });
  const embedding2 = (modelID, providerOptions) => embeddingRoute.model({ id: modelID, providerOptions });
  return { id, model: model2, messages: messages2, responses: responses2, chat: chat2, image: image2, decision: decision2, embedding: embedding2, configure };
};
const provider = configure();
const decision = provider.decision;
const embedding = provider.embedding;
const messages = provider.messages;
const responses = provider.responses;
const chat = provider.chat;
const image = provider.image;
const model = (modelID, settings) => configure(toConfig(settings)).model(modelID);
const messagesModel = (modelID, settings) => configure(toConfig(settings)).messages(modelID);
const responsesModel = (modelID, settings) => configure(toConfig(settings)).responses(modelID);
const chatModel = (modelID, settings) => configure(toConfig(settings)).chat(modelID);
const imageModel = (modelID, settings) => {
  const input = toConfig(settings);
  return configure(input).image(modelID, input.providerOptions);
};
const decisionModel = (modelID, settings) => {
  const input = toConfig(settings);
  return configure(input).decision(modelID, input.providerOptions);
};
const embeddingModel = (modelID, settings) => {
  const input = toConfig(settings);
  return configure(input).embedding(modelID, input.providerOptions);
};

export { vercelAiGateway as VercelAIGateway, chat, chatModel, configure, decision, decisionModel, embedding, embeddingModel, id, image, imageModel, messages, messagesModel, model, provider, responses, responsesModel, routes };
