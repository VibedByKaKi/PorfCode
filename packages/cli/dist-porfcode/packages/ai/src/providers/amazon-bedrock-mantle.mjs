import { Route } from '../route/client.mjs';
import { path } from '../route/endpoint.mjs';
import { protocol as protocol$1, transport, PATH as PATH$1 } from '../protocols/anthropic-messages.mjs';
import { route } from '../protocols/openai-chat.mjs';
import { httpTransport, protocol, PATH } from '../protocols/open-responses.mjs';
import { resolveRegion, resolveAuth } from '../protocols/utils/bedrock-auth.mjs';
import { claudeVersion } from '../protocols/utils/claude-model.mjs';
import { ProviderID } from '../schema/ids.mjs';
import '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import { ProviderConfigurationError } from '../schema/errors.mjs';
import { withOpenAIOptions } from './openai-options.mjs';

const id = ProviderID.make("amazon-bedrock");
const responsesRoute = Route.make({
  id: "bedrock-mantle-responses",
  provider: id,
  providerMetadataKey: "mantle",
  protocol: protocol,
  endpoint: path(PATH),
  transport: httpTransport,
  options: { providerOptions: { store: false, include: ["reasoning.encrypted_content"] } }
});
const chatRoute = route.with({
  id: "bedrock-mantle-chat",
  provider: id,
  providerMetadataKey: "mantle"
});
const messagesRoute = Route.make({
  id: "bedrock-mantle-messages",
  provider: id,
  providerMetadataKey: "mantle",
  protocol: {
    ...protocol$1,
    // Mantle rejects mid-conversation `output_config` on Opus 5.0; support starts at 5.1+.
    supportsEffortUpdates: (request) => {
      if (!(protocol$1.supportsEffortUpdates?.(request) ?? false)) return false;
      if (request.model.capabilities?.reasoning?.updates !== void 0) return true;
      const version = claudeVersion(request.model.id);
      return version !== void 0 && (version.major > 5 || version.major === 5 && version.minor >= 1);
    }
  },
  endpoint: path(PATH$1),
  transport: transport(),
  headers: () => ({ "anthropic-version": "2023-06-01" })
});
const configuredRoute = (route, input, defaultBaseURL = (region) => `https://bedrock-mantle.${region}.api.aws/v1`) => {
  const region = resolveRegion(input);
  return route.with({
    endpoint: { baseURL: input.baseURL ?? defaultBaseURL(region) },
    auth: resolveAuth(input, region, {
      service: "bedrock-mantle",
      name: "Bedrock Mantle",
      mode: input.auth
    })
  });
};
const defaults = (input) => {
  const {
    apiKey: _,
    auth: _auth,
    baseURL: _baseURL,
    credentials: _credentials,
    profile: _profile,
    region: _region,
    ...rest
  } = input;
  return rest;
};
const configure = (input = {}) => {
  if (input.auth === "bearer" && input.apiKey === void 0 && process.env.AWS_BEARER_TOKEN_BEDROCK === void 0)
    throw new ProviderConfigurationError({ provider: id, message: "Amazon Bedrock Mantle bearer auth requires apiKey" });
  if (input.auth === "sigv4" && input.apiKey !== void 0)
    throw new ProviderConfigurationError({
      provider: id,
      message: "Amazon Bedrock Mantle SigV4 auth does not accept apiKey"
    });
  const configuredResponsesRoute = configuredRoute(responsesRoute, input);
  const configuredChatRoute = configuredRoute(chatRoute, input);
  const configuredMessagesRoute = configuredRoute(
    messagesRoute,
    input,
    (region) => `https://bedrock-mantle.${region}.api.aws/anthropic/v1`
  );
  const modelDefaults = defaults(input);
  const responses2 = (modelID) => configuredResponsesRoute.with(withOpenAIOptions(modelID, modelDefaults)).model({ id: modelID });
  const chat2 = (modelID) => configuredChatRoute.with(withOpenAIOptions(modelID, modelDefaults)).model({ id: modelID });
  const messages2 = (modelID) => configuredMessagesRoute.with(modelDefaults).model({ id: modelID });
  return {
    id,
    model: responses2,
    chat: chat2,
    messages: messages2,
    responses: responses2,
    configure
  };
};
configure();
const fromSettings = ({
  apiKey,
  auth,
  baseURL,
  body,
  credentials,
  headers,
  profile,
  region,
  topP,
  ...providerOptions
} = {}) => configure({
  apiKey,
  auth,
  baseURL,
  credentials,
  topP,
  http: { headers, body },
  profile,
  providerOptions,
  region
});
const chatModel = (modelID, settings) => fromSettings(settings).chat(modelID);
const messagesModel = (modelID, settings) => fromSettings(settings).messages(modelID);
const responsesModel = (modelID, settings) => fromSettings(settings).responses(modelID);

export { chatModel, configure, id, messagesModel, responsesModel };
