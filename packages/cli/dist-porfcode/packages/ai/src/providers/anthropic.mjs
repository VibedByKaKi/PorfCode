import { bearer, header } from '../route/auth.mjs';
import { apiKey } from '../route/auth-options.mjs';
import { ProviderID } from '../schema/ids.mjs';
import '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import { ProviderConfigurationError } from '../schema/errors.mjs';
import { route, DEFAULT_BASE_URL } from '../protocols/anthropic-messages.mjs';
import { configure as configure$1 } from './anthropic-compatible.mjs';

const id = ProviderID.make("anthropic");
const routes = [route];
const auth = (options) => apiKey(options, "ANTHROPIC_API_KEY", header("x-api-key"));
const configure = (input = {}) => {
  const { apiKey: _, auth: _auth, baseURL, ...rest } = input;
  const compatible = configure$1({
    ...rest,
    auth: auth(input),
    baseURL: baseURL ?? DEFAULT_BASE_URL,
    provider: id
  });
  return {
    id,
    model: (modelID) => compatible.model(modelID),
    configure
  };
};
const provider = configure();
const model = (modelID, { apiKey, authToken, baseURL, body, headers, ...providerOptions } = {}) => {
  if (apiKey !== void 0 && authToken !== void 0)
    throw new ProviderConfigurationError({
      provider: id,
      message: "Anthropic apiKey cannot be combined with authToken"
    });
  return configure({
    ...authToken === void 0 ? { apiKey } : { auth: bearer(authToken) },
    baseURL,
    http: { headers, body },
    providerOptions
  }).model(modelID);
};

export { configure, id, model, provider, routes };
