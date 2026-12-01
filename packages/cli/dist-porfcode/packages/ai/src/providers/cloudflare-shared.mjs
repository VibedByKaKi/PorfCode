import * as CloudflareShared from "./cloudflare-shared.mjs";
import { trimBaseUrl } from '../route/endpoint.mjs';
import '../schema/ids.mjs';
import '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import { ProviderConfigurationError } from '../schema/errors.mjs';

const requireAccountId = (input, provider, name) => {
  if (input.accountId) return input.accountId;
  throw new ProviderConfigurationError({
    provider,
    message: `${name}.configure requires accountId unless baseURL is supplied`
  });
};
const baseURL = (input, provider, name) => {
  if (input.baseURL) return input.baseURL;
  return `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(requireAccountId(input, provider, name))}/ai/v1`;
};
const runBaseURL = (input, provider, name) => {
  const url = trimBaseUrl(baseURL(input, provider, name));
  if (!url.endsWith("/ai/v1"))
    throw new ProviderConfigurationError({
      provider,
      message: `${name} needs accountId or a baseURL ending in /ai/v1 to derive the Run API base`
    });
  return `${url.slice(0, -"/v1".length)}/run`;
};

export { baseURL, requireAccountId, runBaseURL };
