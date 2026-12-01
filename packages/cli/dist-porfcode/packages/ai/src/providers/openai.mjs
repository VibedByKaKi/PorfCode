import { bearer } from '../route/auth-options.mjs';
import { deployment } from '../route/media.mjs';
import { ProviderID } from '../schema/ids.mjs';
import { mergeTransport } from '../schema/options.mjs';
import { ToolDefinition } from '../schema/messages.mjs';
import '../schema/events.mjs';
import '../schema/errors.mjs';
import { route as route$1 } from '../protocols/openai-chat.mjs';
import { route } from '../protocols/openai-responses.mjs';
import { withOpenAIOptions } from './openai-options.mjs';
import { OpenAIImages } from '../protocols/openai-images.mjs';
import { OpenAISpeech } from '../protocols/openai-speech.mjs';
import { OpenAITranscription } from '../protocols/openai-transcription.mjs';
import { OpenAIDecisions } from '../protocols/openai-decisions.mjs';
import { OpenAIEmbeddings } from '../protocols/openai-embeddings.mjs';

const id = ProviderID.make("openai");
const routes = [route, route$1];
const imageGeneration = (options = {}) => ToolDefinition.make({
  name: "image_generation",
  description: "Generate or edit an image using OpenAI's hosted image generation tool.",
  inputSchema: { type: "object", properties: {}, additionalProperties: false },
  native: {
    openai: {
      type: "image_generation",
      action: options.action,
      background: options.background,
      input_fidelity: options.inputFidelity,
      output_compression: options.outputCompression,
      output_format: options.outputFormat,
      partial_images: options.partialImages,
      quality: options.quality,
      size: options.size
    }
  }
});
const auth = (options) => bearer(options, "OPENAI_API_KEY");
const defaults = (input) => {
  const { apiKey: _, auth: _auth, baseURL: _baseURL, queryParams: _queryParams, ...rest } = input;
  return rest;
};
const configuredRoute = (route, input) => route.with({
  auth: auth(input),
  endpoint: { baseURL: input.baseURL, query: input.queryParams }
});
const configure = (input = {}) => {
  const responsesRoute = configuredRoute(route, input);
  const chatRoute = configuredRoute(route$1, input);
  const modelDefaults = defaults(input);
  const responses2 = (id2) => responsesRoute.with(withOpenAIOptions(id2, modelDefaults)).model({ id: id2 });
  const chat2 = (id2) => chatRoute.with(withOpenAIOptions(id2, modelDefaults)).model({
    id: id2,
    capabilities: { cache: { affinity: true } }
  });
  const media = deployment(
    { ...mergeTransport(input, { http: { query: input.queryParams } }), baseURL: input.baseURL },
    auth(input)
  );
  const imageInput = media.baseURL?.startsWith("https://chatgpt.com/") ? "json-edits" : void 0;
  const image2 = (modelID, providerOptions) => OpenAIImages.model({ ...media, id: modelID, providerOptions, imageInput });
  const speech2 = (modelID) => OpenAISpeech.model({ ...media, id: modelID });
  const transcription2 = (modelID) => OpenAITranscription.model({ ...media, id: modelID });
  const decisionRoute = OpenAIDecisions.route.with({
    endpoint: { baseURL: media.baseURL },
    auth: media.auth,
    ...media.transport
  });
  const decision2 = (modelID, providerOptions) => decisionRoute.model({ id: modelID, providerOptions });
  const embeddingRoute = OpenAIEmbeddings.route.with({
    endpoint: { baseURL: media.baseURL },
    auth: media.auth,
    ...media.transport
  });
  const embedding2 = (modelID, providerOptions) => embeddingRoute.model({ id: modelID, providerOptions });
  return {
    id,
    model: responses2,
    responses: responses2,
    chat: chat2,
    image: image2,
    speech: speech2,
    transcription: transcription2,
    decision: decision2,
    embedding: embedding2,
    configure
  };
};
const provider = configure();
const config = ({
  apiKey,
  baseURL,
  body,
  headers: given,
  organization,
  project,
  queryParams,
  ...providerOptions
} = {}) => {
  const headers = {
    ...organization === void 0 ? {} : { "OpenAI-Organization": organization },
    ...project === void 0 ? {} : { "OpenAI-Project": project },
    ...given
  };
  return {
    apiKey,
    baseURL,
    http: { headers: Object.keys(headers).length === 0 ? void 0 : headers, body },
    providerOptions,
    queryParams
  };
};
const model = (modelID, settings) => {
  return configure(config(settings)).responses(modelID);
};
const chatModel = (modelID, settings) => configure(config(settings)).chat(modelID);
const imageModel = (modelID, settings) => {
  const input = config(settings);
  return configure(input).image(modelID, input.providerOptions);
};
const decisionModel = (modelID, settings) => {
  const input = config(settings);
  return configure(input).decision(modelID, input.providerOptions);
};
const embeddingModel = (modelID, settings) => {
  const input = config(settings);
  return configure(input).embedding(modelID, input.providerOptions);
};
const responses = provider.responses;
const chat = provider.chat;
const image = provider.image;
const speech = provider.speech;
const transcription = provider.transcription;
const decision = provider.decision;
const embedding = provider.embedding;

export { chat, chatModel, configure, decision, decisionModel, embedding, embeddingModel, id, image, imageGeneration, imageModel, model, provider, responses, routes, speech, transcription };
