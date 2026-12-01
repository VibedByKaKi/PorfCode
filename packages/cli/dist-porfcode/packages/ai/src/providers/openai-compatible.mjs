import * as OpenAICompatible from "./openai-compatible.mjs";
import { ProviderID } from '../schema/ids.mjs';
import { mergeTransport, mergeProviderOptions } from '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import '../schema/errors.mjs';
import { route } from '../protocols/openai-compatible-chat.mjs';
import { OpenAIEmbeddings } from '../protocols/openai-embeddings.mjs';
import { OpenAIImages } from '../protocols/openai-images.mjs';
import { SystemOne } from '../protocols/system-one.mjs';
import { deployment } from '../route/media.mjs';
import { bearer } from '../route/auth-options.mjs';
import { toConfig } from './settings.mjs';

const id = ProviderID.make("openai-compatible");
const routes = [route];
const configure = (input) => {
  const provider2 = input.provider ?? "openai-compatible";
  const { provider: _, baseURL, apiKey: _apiKey, auth: _auth, ...rest } = input;
  const auth = bearer(input, []);
  const route$1 = route.with({
    ...rest,
    provider: provider2,
    endpoint: { baseURL },
    auth
  });
  const media = deployment(input, auth);
  const embeddingRoute = OpenAIEmbeddings.route.with({
    provider: provider2,
    endpoint: { baseURL },
    auth,
    ...mergeTransport(input)
  });
  const decisionRoute = SystemOne.route.with({
    provider: provider2,
    endpoint: { baseURL },
    auth,
    ...mergeTransport(input)
  });
  return {
    id: ProviderID.make(provider2),
    model: (modelID) => route$1.model({ id: modelID }),
    // Many compatible hosts default to hosted URLs. GPT Image models always return bytes and reject the field; a
    // proxy serving one under another name can drop the default with `response_format: null`.
    image: (modelID, providerOptions) => OpenAIImages.model({
      ...media,
      id: modelID,
      provider: provider2,
      providerOptions: mergeProviderOptions(
        /gpt-image|chatgpt-image/.test(modelID) ? void 0 : { response_format: "b64_json" },
        providerOptions
      )
    }),
    embedding: (modelID, providerOptions) => embeddingRoute.model({ id: modelID, providerOptions }),
    // Compatible hosts follow llama.cpp's System One API, which takes inline media in root `images` (alias of `files`).
    decision: (modelID, providerOptions) => decisionRoute.model({ id: modelID, compatibility: { mediaInput: "root" }, providerOptions }),
    configure
  };
};
const provider = {
  id,
  configure
};
const model = (modelID, settings) => configure(config(settings)).model(modelID);
const imageModel = (modelID, settings) => {
  const input = config(settings);
  return configure(input).image(modelID, input.providerOptions);
};
const embeddingModel = (modelID, settings) => {
  const input = config(settings);
  return configure(input).embedding(modelID, input.providerOptions);
};
const decisionModel = (modelID, settings) => {
  const input = config(settings);
  return configure(input).decision(modelID, input.providerOptions);
};
function config({ provider: provider2, ...settings }) {
  return { ...toConfig(settings), provider: provider2 };
}

export { openaiCompatible as OpenAICompatible, configure, decisionModel, embeddingModel, id, imageModel, model, provider, routes };
