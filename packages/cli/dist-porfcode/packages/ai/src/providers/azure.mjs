import { remove, header } from '../route/auth.mjs';
import { apiKey } from '../route/auth-options.mjs';
import { trimBaseUrl } from '../route/endpoint.mjs';
import { deployment } from '../route/media.mjs';
import { ProviderID } from '../schema/ids.mjs';
import { mergeTransport } from '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import { ProviderConfigurationError } from '../schema/errors.mjs';
import { route as route$2 } from '../protocols/anthropic-messages.mjs';
import { OpenAIImages } from '../protocols/openai-images.mjs';
import { OpenAIEmbeddings } from '../protocols/openai-embeddings.mjs';
import { route as route$1 } from '../protocols/openai-chat.mjs';
import { route, channelTransport } from '../protocols/openai-responses.mjs';
import { withOpenAIOptions } from './openai-options.mjs';

const id = ProviderID.make("azure");
const routeAuth = remove("authorization");
const RESPONSES_WEBSOCKET_ROTATE_AFTER_MS = 55 * 60 * 1e3;
const resourceBaseURL = (resourceName) => `https://${resourceName.trim()}.openai.azure.com/openai`;
const responsesRoute = route.with({
  compact: { endpoint: route.compact.endpoint },
  id: "azure-openai-responses",
  provider: id,
  auth: routeAuth,
  transport: channelTransport({
    id: "azure-openai-responses",
    name: "Azure OpenAI Responses",
    rotateAfterMs: RESPONSES_WEBSOCKET_ROTATE_AFTER_MS,
    enabled: (value) => {
      const url = new URL(value);
      return url.protocol === "https:" && url.hostname.endsWith(".openai.azure.com") && url.pathname.endsWith("/openai/v1/responses") && url.searchParams.get("api-version") === "v1";
    },
    url: (value) => {
      const url = new URL(value);
      url.searchParams.delete("api-version");
      return url.toString();
    }
  })
});
const chatRoute = route$1.with({
  id: "azure-openai-chat",
  provider: id,
  auth: routeAuth
});
const messagesRoute = route$2.with({ id: "azure-anthropic-messages", provider: id });
const routes = [responsesRoute, chatRoute, messagesRoute];
const defaults = (input) => {
  const {
    apiKey: _,
    apiVersion: _apiVersion,
    resourceName: _resourceName,
    useDeploymentBasedUrls: _useDeploymentBasedUrls,
    baseURL: _baseURL,
    queryParams: _queryParams,
    ...rest
  } = input;
  if ("auth" in rest) {
    const { auth: _2, ...withoutAuth } = rest;
    return withoutAuth;
  }
  return rest;
};
const auth = (input, header$1 = "api-key") => {
  if ("auth" in input && input.auth) return input.auth;
  return remove("authorization").andThen(apiKey(input, "AZURE_OPENAI_API_KEY", header(header$1)));
};
const configuredRoute = (route, input, modelID) => route.with({
  auth: auth(input),
  endpoint: endpoint(input, modelID)
});
function endpoint(input, modelID) {
  const baseURL = trimBaseUrl(input.baseURL ?? resourceBaseURL(input.resourceName));
  const query = { "api-version": input.apiVersion ?? "v1", ...input.queryParams };
  if (input.useDeploymentBasedUrls) return { baseURL: `${baseURL}/deployments/${modelID}`, query };
  if (input.baseURL !== void 0 && !new URL(input.baseURL).hostname.endsWith(".openai.azure.com")) {
    return { baseURL, query: input.queryParams };
  }
  return { baseURL: `${baseURL}/v1`, query };
}
const configure = (input) => {
  const modelDefaults = defaults(input);
  const responses2 = (modelID) => configuredRoute(responsesRoute, input, modelID).with(withOpenAIOptions(modelID, modelDefaults)).model({ id: modelID });
  const chat2 = (modelID) => configuredRoute(chatRoute, input, modelID).with(withOpenAIOptions(modelID, modelDefaults)).model({ id: modelID, capabilities: { cache: { affinity: true } } });
  const messages = (modelID) => messagesRoute.with({
    ...modelDefaults,
    auth: auth(input, "x-api-key"),
    endpoint: {
      baseURL: trimBaseUrl(
        input.baseURL ?? `https://${input.resourceName.trim()}.services.ai.azure.com/anthropic/v1`
      ),
      query: input.queryParams
    }
  }).model({ id: modelID });
  const image = (modelID, providerOptions) => {
    const target = endpoint(input, modelID);
    const transport = mergeTransport(input, { http: { query: target.query } });
    const media = deployment({ ...transport, baseURL: target.baseURL }, auth(input));
    return OpenAIImages.model({ ...media, id: modelID, provider: id, providerOptions });
  };
  const embedding = (modelID, providerOptions) => OpenAIEmbeddings.route.with({
    provider: id,
    endpoint: endpoint(input, modelID),
    auth: auth(input),
    ...mergeTransport(input)
  }).model({ id: modelID, providerOptions });
  return {
    id,
    model: responses2,
    responses: responses2,
    chat: chat2,
    messages,
    image,
    embedding,
    configure
  };
};
const provider = {
  id,
  configure
};
const config = ({
  apiKey,
  apiVersion,
  baseURL,
  body,
  headers,
  queryParams,
  resourceName,
  useDeploymentBasedUrls,
  ...providerOptions
}) => {
  const common = {
    apiKey,
    apiVersion,
    http: { headers, body },
    providerOptions,
    queryParams,
    useDeploymentBasedUrls
  };
  if (baseURL !== void 0) return { ...common, baseURL };
  if (resourceName !== void 0) return { ...common, resourceName };
  throw new ProviderConfigurationError({ provider: id, message: "Azure requires resourceName or baseURL" });
};
const responsesModel = (modelID, settings) => configure(config(settings)).responses(modelID);
const chatModel = (modelID, settings) => configure(config(settings)).chat(modelID);
const messagesModel = (modelID, settings) => configure(config(settings)).messages(modelID);
const imageModel = (modelID, settings) => {
  const input = config(settings);
  return configure(input).image(modelID, input.providerOptions);
};
const embeddingModel = (modelID, settings) => {
  const input = config(settings);
  return configure(input).embedding(modelID, input.providerOptions);
};
const model = responsesModel;
const responses = responsesModel;
const chat = chatModel;

export { chat, chatModel, configure, embeddingModel, id, imageModel, messagesModel, model, provider, responses, responsesModel, routes };
