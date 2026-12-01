import { ProviderID } from '../schema/ids.mjs';
import '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import { ProviderConfigurationError } from '../schema/errors.mjs';
import { route } from '../protocols/bedrock-converse.mjs';
import { resolveRegion, resolveAuth } from '../protocols/utils/bedrock-auth.mjs';

const id = ProviderID.make("amazon-bedrock");
const routes = [route];
const bedrockBaseURL = (region) => `https://bedrock-runtime.${region}.amazonaws.com`;
const configuredRoute = (input) => {
  const { apiKey, auth, credentials, profile, region, baseURL, ...rest } = input;
  if (auth === "bearer" && apiKey === void 0 && process.env.AWS_BEARER_TOKEN_BEDROCK === void 0)
    throw new ProviderConfigurationError({ provider: id, message: "Amazon Bedrock bearer auth requires apiKey" });
  if (auth === "sigv4" && apiKey !== void 0)
    throw new ProviderConfigurationError({ provider: id, message: "Amazon Bedrock SigV4 auth does not accept apiKey" });
  const resolvedRegion = resolveRegion(input);
  return route.with({
    ...rest,
    provider: id,
    providerMetadataKey: "bedrock",
    endpoint: { baseURL: baseURL ?? bedrockBaseURL(resolvedRegion) },
    auth: resolveAuth({ apiKey, credentials, profile }, resolvedRegion, { mode: auth })
  });
};
const configure = (input = {}) => {
  const route = configuredRoute(input);
  return {
    id,
    model: (modelID) => route.model({ id: modelID }),
    configure
  };
};
const provider = configure();
const model = (modelID, { apiKey, auth, baseURL, credentials, profile, region, topP, headers, body, ...providerOptions } = {}) => configure({
  apiKey,
  auth,
  baseURL,
  credentials,
  topP,
  http: {
    headers: headers === void 0 ? void 0 : { ...headers },
    body: body === void 0 ? void 0 : { ...body }
  },
  providerOptions,
  profile,
  region
}).model(modelID);

export { configure, id, model, provider, routes };
