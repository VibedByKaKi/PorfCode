import * as Meta from "./meta.mjs";
import { framing, protocol as protocol$1 } from '../protocols/openai-chat.mjs';
import { framing as framing$1 } from '../protocols/anthropic-messages.mjs';
import { httpTransport, protocol } from '../protocols/meta-responses.mjs';
import { protocol as protocol$2 } from '../protocols/meta-messages.mjs';
import { model as model$1 } from '../protocols/meta-images.mjs';
import { Route } from '../route/client.mjs';
import { path } from '../route/endpoint.mjs';
import { deployment } from '../route/media.mjs';
import { ProviderID } from '../schema/ids.mjs';
import '../schema/options.mjs';
import { ToolDefinition } from '../schema/messages.mjs';
import '../schema/events.mjs';
import '../schema/errors.mjs';
import { toConfig, bearerRouteDefaults } from './settings.mjs';

const id = ProviderID.make("meta");
const baseURL = "https://api.meta.ai/v1";
const webSearch = (options = {}) => ToolDefinition.make({
  name: "web_search",
  description: "Search the web with Meta's hosted search tool.",
  inputSchema: { type: "object", properties: {}, additionalProperties: false },
  native: {
    meta: {
      type: "web_search",
      search_context_size: options.searchContextSize,
      user_location: options.userLocation === void 0 ? void 0 : { type: "approximate", ...options.userLocation }
    }
  }
});
const imageGeneration = (options = {}) => ToolDefinition.make({
  name: "image_generation",
  description: "Generate or edit an image with Muse Image.",
  inputSchema: { type: "object", properties: {}, additionalProperties: false },
  native: {
    meta: {
      type: "image_generation",
      size: options.size,
      output_format: options.outputFormat,
      reasoning_strength: options.reasoningStrength,
      enable_image_search: options.enableImageSearch,
      enable_web_search: options.enableWebSearch,
      enable_shell: options.enableShell
    }
  }
});
const responsesRoute = Route.make({
  id: "meta-responses",
  provider: id,
  providerMetadataKey: "meta",
  protocol: protocol,
  endpoint: path("/responses", { baseURL }),
  // Meta Responses does not support WebSocket upgrades; always use HTTP/SSE.
  transport: httpTransport,
  options: { providerOptions: { store: false, include: ["reasoning.encrypted_content"] } }
});
const chatRoute = Route.make({
  id: "meta-chat",
  provider: id,
  providerMetadataKey: "meta",
  protocol: protocol$1,
  endpoint: path("/chat/completions", { baseURL }),
  framing: framing
});
const messagesRoute = Route.make({
  id: "meta-messages",
  provider: id,
  providerMetadataKey: "meta",
  protocol: protocol$2,
  endpoint: path("/messages", { baseURL }),
  framing: framing$1,
  options: { providerOptions: { thinking: { type: "adaptive", display: "omitted" } } }
});
const routes = [responsesRoute, chatRoute, messagesRoute];
const configure = (input = {}) => {
  const options = bearerRouteDefaults(input, "META_API_KEY", baseURL);
  const configuredResponses = responsesRoute.with(options);
  const configuredChat = chatRoute.with(options);
  const configuredMessages = messagesRoute.with(options);
  const responses2 = (modelID) => configuredResponses.model({ id: modelID });
  const chat2 = (modelID) => configuredChat.model({
    id: modelID,
    compatibility: { maxTokensField: "max_completion_tokens" },
    capabilities: { cache: { affinity: true } }
  });
  const messages2 = (modelID) => configuredMessages.model({
    id: modelID
  });
  const media = deployment(input, options.auth);
  const image2 = (modelID) => model$1({ ...media, id: modelID });
  return { id, model: responses2, responses: responses2, chat: chat2, messages: messages2, image: image2, configure };
};
const provider = configure();
const responses = provider.responses;
const chat = provider.chat;
const messages = provider.messages;
const image = provider.image;
const model = (modelID, settings) => configure(toConfig(settings)).responses(modelID);
const chatModel = (modelID, settings) => configure(toConfig(settings)).chat(modelID);
const messagesModel = (modelID, settings) => configure(toConfig(settings)).messages(modelID);
const imageModel = (modelID, settings) => configure(toConfig(settings)).image(modelID);

export { meta as Meta, chat, chatModel, configure, id, image, imageGeneration, imageModel, messages, messagesModel, model, provider, responses, routes, webSearch };
