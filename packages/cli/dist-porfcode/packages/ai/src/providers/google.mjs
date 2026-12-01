import { header } from '../route/auth.mjs';
import { apiKey } from '../route/auth-options.mjs';
import { deployment } from '../route/media.mjs';
import { ProviderID } from '../schema/ids.mjs';
import { mergeTransport } from '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import '../schema/errors.mjs';
import { route } from '../protocols/gemini.mjs';
import { GoogleEmbedContent } from '../protocols/google-embed-content.mjs';
import { route as route$2 } from '../protocols/google-decisions.mjs';
import { route as route$1 } from '../protocols/google-interactions.mjs';
import { GoogleInteractionsVideo } from '../protocols/google-interactions-video.mjs';
import { GoogleImages } from '../protocols/google-images.mjs';
import { GoogleSpeech } from '../protocols/google-speech.mjs';
import { GoogleTranscription } from '../protocols/google-transcription.mjs';
import { toConfig } from './settings.mjs';

const id = ProviderID.make("google");
const routes = [route, route$1];
const auth = (options) => apiKey(options, "GOOGLE_GENERATIVE_AI_API_KEY", header("x-goog-api-key"));
const configuredRoute = (input) => {
  const { apiKey: _, auth: _auth, baseURL, ...rest } = input;
  return route.with({ ...rest, endpoint: { baseURL }, auth: auth(input) });
};
const interactionsRoute = (input) => {
  const { apiKey: _, auth: _auth, baseURL, ...rest } = input;
  return route$1.with({ ...rest, endpoint: { baseURL }, auth: auth(input) });
};
const configure = (input = {}) => {
  const route = configuredRoute(input);
  const media = deployment(input, auth(input));
  const gemini2 = (modelID) => route.model({ id: modelID });
  const embeddingRoute = GoogleEmbedContent.route.with({
    provider: id,
    endpoint: { baseURL: input.baseURL },
    auth: auth(input),
    ...mergeTransport(input)
  });
  return {
    id,
    model: gemini2,
    gemini: gemini2,
    interactions: (modelID) => interactionsRoute(input).model({ id: modelID }),
    image: (modelID, providerOptions) => GoogleImages.model({ ...media, id: modelID, providerOptions }),
    video: (modelID, providerOptions) => GoogleInteractionsVideo.model({ ...media, id: modelID, providerOptions }),
    speech: (modelID) => GoogleSpeech.model({ ...media, id: modelID }),
    transcription: (modelID) => GoogleTranscription.model({ ...media, id: modelID }),
    embedding: (modelID, providerOptions) => embeddingRoute.model({ id: modelID, providerOptions }),
    decision: (modelID, providerOptions) => route$2.with({
      endpoint: { baseURL: media.baseURL },
      auth: media.auth,
      ...media.transport
    }).model({ id: modelID, providerOptions }),
    configure
  };
};
const provider = configure();
const model = (modelID, settings) => configure(toConfig(settings)).model(modelID);
const imageModel = (modelID, settings) => {
  const input = toConfig(settings);
  return configure(input).image(modelID, input.providerOptions);
};
const videoModel = (modelID, settings) => {
  const input = toConfig(settings);
  return configure(input).video(modelID, input.providerOptions);
};
const embeddingModel = (modelID, settings) => {
  const input = toConfig(settings);
  return configure(input).embedding(modelID, input.providerOptions);
};
const decisionModel = (modelID, settings) => {
  const input = toConfig(settings);
  return configure(input).decision(modelID, input.providerOptions);
};
const image = provider.image;
const video = provider.video;
const embedding = provider.embedding;
const gemini = provider.gemini;
const interactions = provider.interactions;
const speech = provider.speech;
const transcription = provider.transcription;
const decision = provider.decision;

export { configure, decision, decisionModel, embedding, embeddingModel, gemini, id, image, imageModel, interactions, model, provider, routes, speech, transcription, video, videoModel };
