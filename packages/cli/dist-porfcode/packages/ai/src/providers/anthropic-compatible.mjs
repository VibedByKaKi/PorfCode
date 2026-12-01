import * as AnthropicCompatible from "./anthropic-compatible.mjs";
import { route } from '../protocols/anthropic-messages.mjs';
import { bearer, header } from '../route/auth.mjs';
import { apiKey } from '../route/auth-options.mjs';
import { ProviderID } from '../schema/ids.mjs';
import '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import { ProviderConfigurationError } from '../schema/errors.mjs';

const id = ProviderID.make("anthropic-compatible");
const compatibleRoute = route.with({ id: "anthropic-compatible-messages", provider: id });
const routes = [compatibleRoute];
const auth = (input) => apiKey(input, [], header("x-api-key"));
const configure = (input) => {
  const provider2 = input.provider ?? "anthropic-compatible";
  if (!input.baseURL)
    throw new ProviderConfigurationError({
      provider: ProviderID.make(provider2),
      message: "Anthropic-compatible providers require a baseURL"
    });
  const { provider: _, baseURL, apiKey: _apiKey, auth: _auth, ...rest } = input;
  const route$1 = (provider2 === "anthropic" ? route : compatibleRoute).with({
    ...rest,
    provider: provider2,
    endpoint: { baseURL },
    auth: auth(input)
  });
  return {
    id: ProviderID.make(provider2),
    model: (modelID) => route$1.model({ id: modelID }),
    configure
  };
};
const provider = {
  id,
  configure
};
const model = (modelID, { apiKey, authToken, baseURL, body, headers, provider: provider2, ...providerOptions }) => {
  if (apiKey !== void 0 && authToken !== void 0)
    throw new ProviderConfigurationError({
      provider: ProviderID.make(provider2 ?? id),
      message: "Anthropic-compatible apiKey cannot be combined with authToken"
    });
  return configure({
    ...authToken === void 0 ? { apiKey } : { auth: bearer(authToken) },
    baseURL,
    http: { headers, body },
    provider: provider2,
    providerOptions
  }).model(modelID);
};

export { anthropicCompatible as AnthropicCompatible, configure, id, model, provider, routes };
