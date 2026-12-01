import * as OpenRouter from "./openrouter.mjs";
import { Route } from '../route/client.mjs';
import { path } from '../route/endpoint.mjs';
import { make } from '../route/protocol.mjs';
import { ProviderID } from '../schema/ids.mjs';
import { mergeTransport } from '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import '../schema/errors.mjs';
import { SystemOne } from '../protocols/system-one.mjs';
import { OpenAIEmbeddings } from '../protocols/openai-embeddings.mjs';
import { OpenAIImages } from '../protocols/openai-images.mjs';
import { OpenRouterVideo } from '../protocols/openrouter-video.mjs';
import { deployment } from '../route/media.mjs';
import { sseJson } from '../route/transport/http.mjs';
import '../route/transport/websocket.mjs';
import { protocol as protocol$1, framing, bodyFields, fromRequest as fromRequest$1 } from '../protocols/openai-chat.mjs';
import { protocol as protocol$2, fromRequest, OpenResponsesBody } from '../protocols/open-responses.mjs';
import { cacheControl } from '../protocols/utils/cache.mjs';
import { lenient, JsonObject, fitThinkingBudget } from '../protocols/shared.mjs';
import { bearerRouteDefaults, toConfig } from './settings.mjs';
import { isRecord } from '../utils/record.mjs';
import { map } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Struct, decodeUnknownSync, Array as ArraySchema, String, Union, Boolean, StructWithRest, optional } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const id = ProviderID.make("openrouter");
const baseURL = "https://openrouter.ai/api/v1";
const ADAPTER = "openrouter";
const SharedOptions = Struct({
  models: lenient(ArraySchema(String)),
  provider: lenient(JsonObject),
  plugins: lenient(ArraySchema(JsonObject)),
  debug: lenient(JsonObject),
  user: lenient(String)
});
const Options = Struct({
  ...SharedOptions.fields,
  usage: lenient(Union([Boolean, JsonObject])),
  web_search_options: lenient(JsonObject),
  reasoning: lenient(JsonObject)
});
const decodeOptions = decodeUnknownSync(Options);
const OpenRouterBody = StructWithRest(
  Struct({
    ...bodyFields,
    ...Options.fields,
    usage: optional(JsonObject)
  }),
  [JsonObject]
);
const protocol = make({
  id: "openrouter-chat",
  body: {
    schema: OpenRouterBody,
    from: (request) => fromRequest$1(request, {
      cacheControl: cacheControl(),
      assistant: (source, message) => {
        if (message.role !== "assistant") return message;
        const reasoning = source.content.filter((part) => part.type === "reasoning").map((part) => part.text).join("");
        const reasoningDetails = Array.isArray(message.reasoning_details) ? message.reasoning_details : void 0;
        return {
          ...message,
          reasoning_content: void 0,
          reasoning_text: void 0,
          reasoning: reasoning && reasoningDetails && reasoningDetails.length > 0 ? reasoning : void 0,
          reasoning_details: reasoningDetails
        };
      }
    }).pipe(map((body) => bodyOptions(body, request.providerOptions, request.maxTokens)))
  },
  stream: protocol$1.stream
});
const fitReasoning = (reasoning, maxTokens) => typeof reasoning.max_tokens === "number" ? { ...reasoning, max_tokens: fitThinkingBudget(reasoning.max_tokens, maxTokens, 1024) } : reasoning;
const bodyOptions = (body, input, maxTokens) => {
  const openrouter = isRecord(input) ? input : {};
  const options = Object.fromEntries(
    Object.entries(openrouter).filter(([key]) => !(key in Options.fields) && key !== "promptCacheKey")
  );
  const known = decodeOptions(openrouter);
  const usage = openrouter.usage === void 0 || known.usage === true ? { include: true } : known.usage === false ? { include: false } : known.usage;
  return {
    ...options,
    ...body,
    ...usage !== void 0 ? { usage } : {},
    ...sharedOptions(known),
    ...known.web_search_options !== void 0 ? { web_search_options: known.web_search_options } : {},
    ...known.reasoning !== void 0 ? { reasoning: fitReasoning(known.reasoning, maxTokens) } : {}
  };
};
const IMAGE_RESOLUTIONS = /* @__PURE__ */ new Set(["512", "768", "1K", "1.5K", "2K", "4K"]);
const imageSizing = (request) => {
  const resolution = request.resolution?.toUpperCase().replace(/^0\.5K$/, "512").replace(/^0\.75K$/, "768");
  return {
    aspect_ratio: request.aspect,
    resolution: resolution !== void 0 && IMAGE_RESOLUTIONS.has(resolution) ? resolution : void 0
  };
};
const sharedOptions = (known) => ({
  ...known.models !== void 0 ? { models: known.models } : {},
  ...known.provider !== void 0 ? { provider: known.provider } : {},
  ...known.plugins !== void 0 ? { plugins: known.plugins } : {},
  ...known.debug !== void 0 ? { debug: known.debug } : {},
  ...known.user !== void 0 ? { user: known.user } : {}
});
const OpenRouterResponsesBody = Struct({
  ...OpenResponsesBody.fields,
  ...SharedOptions.fields
});
const responsesProtocol = make({
  id: "openrouter-responses",
  body: {
    schema: OpenRouterResponsesBody,
    from: (request) => fromRequest(request).pipe(
      map((body) => ({ ...body, ...sharedOptions(decodeOptions(request.providerOptions ?? {})) }))
    )
  },
  stream: protocol$2.stream,
  supportsEffortUpdates: protocol$2.supportsEffortUpdates
});
const route = Route.make({
  id: ADAPTER,
  provider: id,
  providerMetadataKey: "openrouter",
  protocol,
  endpoint: path("/chat/completions", { baseURL }),
  framing: framing
});
const responsesRoute = Route.make({
  id: "openrouter-responses",
  provider: id,
  providerMetadataKey: "openrouter",
  protocol: responsesProtocol,
  endpoint: path("/responses", { baseURL }),
  transport: sseJson.with(),
  options: { providerOptions: { store: false, include: ["reasoning.encrypted_content"] } }
});
const routes = [route, responsesRoute];
const configure = (input = {}) => {
  const options = bearerRouteDefaults(input, "OPENROUTER_API_KEY", baseURL);
  const chatRoute = route.with(options);
  const configuredResponses = responsesRoute.with(options);
  const decisionRoute = SystemOne.route.with({
    provider: id,
    providerMetadataKey: "openrouter",
    endpoint: options.endpoint,
    auth: options.auth,
    ...mergeTransport(input)
  });
  const media = deployment({ ...input, baseURL: options.endpoint.baseURL }, options.auth);
  const image2 = (modelID, providerOptions) => OpenAIImages.model({
    ...media,
    id: modelID,
    provider: id,
    providerOptions,
    sizing: imageSizing,
    imageInput: "references"
  });
  const video2 = (modelID, providerOptions) => OpenRouterVideo.model({ ...media, id: modelID, providerOptions });
  const decision2 = (modelID, providerOptions) => decisionRoute.model({
    id: modelID,
    compatibility: { mediaInput: "state" },
    providerOptions
  });
  const embeddingRoute = OpenAIEmbeddings.route.with({
    provider: id,
    endpoint: options.endpoint,
    auth: options.auth,
    ...mergeTransport(input)
  });
  const embedding2 = (modelID, providerOptions) => embeddingRoute.model({ id: modelID, providerOptions });
  const chat2 = (modelID) => chatRoute.model({ id: modelID, capabilities: { cache: { affinity: true } } });
  return {
    id,
    model: chat2,
    chat: chat2,
    responses: (modelID) => configuredResponses.model({ id: modelID }),
    image: image2,
    video: video2,
    decision: decision2,
    embedding: embedding2,
    configure
  };
};
const provider = configure();
const decision = provider.decision;
const embedding = provider.embedding;
const image = provider.image;
const video = provider.video;
const chat = provider.chat;
const responses = provider.responses;
const model = (modelID, settings) => configure(toConfig(settings)).model(modelID);
const responsesModel = (modelID, settings) => configure(toConfig(settings)).responses(modelID);
const imageModel = (modelID, settings) => {
  const input = toConfig(settings);
  return configure(input).image(modelID, input.providerOptions);
};
const videoModel = (modelID, settings) => {
  const input = toConfig(settings);
  return configure(input).video(modelID, input.providerOptions);
};
const decisionModel = (modelID, settings) => {
  const input = toConfig(settings);
  return configure(input).decision(modelID, input.providerOptions);
};
const embeddingModel = (modelID, settings) => {
  const input = toConfig(settings);
  return configure(input).embedding(modelID, input.providerOptions);
};

export { openrouter as OpenRouter, chat, configure, decision, decisionModel, embedding, embeddingModel, id, image, imageModel, model, protocol, provider, responses, responsesModel, route, routes, video, videoModel };
