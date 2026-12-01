import * as Cohere from "./cohere.mjs";
import { route as route$1, DEFAULT_BASE_URL } from '../protocols/cohere-chat.mjs';
import { framing, protocol } from '../protocols/openai-chat.mjs';
import { OpenAIEmbeddings } from '../protocols/openai-embeddings.mjs';
import { Route } from '../route/client.mjs';
import { path } from '../route/endpoint.mjs';
import { ProviderID } from '../schema/ids.mjs';
import { mergeTransport } from '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import '../schema/errors.mjs';
import { bearerRouteDefaults, toConfig } from './settings.mjs';

const id = ProviderID.make("cohere");
const COMPATIBILITY_BASE_URL = "https://api.cohere.ai/compatibility/v1";
const route = route$1;
const chatRoute = Route.make({
  id: "cohere-chat-completions",
  provider: id,
  providerMetadataKey: "cohere",
  protocol: protocol,
  endpoint: path("/chat/completions", { baseURL: COMPATIBILITY_BASE_URL }),
  framing: framing
});
const routes = [route, chatRoute];
const configure = (input = {}) => {
  const options = bearerRouteDefaults(input, "COHERE_API_KEY", DEFAULT_BASE_URL);
  const native = route.with(options);
  const compatibility = { ...options, endpoint: { baseURL: input.baseURL ?? COMPATIBILITY_BASE_URL } };
  const chat2 = chatRoute.with(compatibility);
  const embeddingRoute = OpenAIEmbeddings.route.with({
    provider: id,
    endpoint: compatibility.endpoint,
    auth: options.auth,
    ...mergeTransport(input)
  });
  return {
    id,
    model: (modelID) => native.model({ id: modelID }),
    chat: (modelID) => chat2.model({
      id: modelID,
      compatibility: {
        maxTokensField: "max_tokens",
        reasoningField: "reasoning_content"
      },
      capabilities: { tools: { strict: false } }
    }),
    /** Embeddings through the OpenAI-compatible API; the native `/v2/embed` API is not wired up. */
    embedding: (modelID, providerOptions) => embeddingRoute.model({ id: modelID, providerOptions }),
    configure
  };
};
const provider = configure();
const chat = provider.chat;
const embedding = provider.embedding;
const model = (modelID, settings) => configure(toConfig(settings)).model(modelID);
const embeddingModel = (modelID, settings) => {
  const input = toConfig(settings);
  return configure(input).embedding(modelID, input.providerOptions);
};

export { cohere as Cohere, chat, chatRoute, configure, embedding, embeddingModel, id, model, provider, route, routes };
