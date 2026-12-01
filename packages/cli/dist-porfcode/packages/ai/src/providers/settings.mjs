import { bearer } from '../route/auth-options.mjs';

function toConfig({ apiKey, baseURL, body, headers, ...providerOptions } = {}) {
  return {
    apiKey,
    baseURL,
    http: headers === void 0 && body === void 0 ? void 0 : { headers, body },
    providerOptions
  };
}
function bearerRouteDefaults(input, envVar, baseURL) {
  const { apiKey: _apiKey, auth: _auth, baseURL: endpoint, ...defaults } = input;
  const resolved = endpoint ?? baseURL;
  return {
    ...defaults,
    endpoint: resolved === void 0 ? void 0 : { baseURL: resolved },
    auth: bearer(input, envVar)
  };
}

export { bearerRouteDefaults, toConfig };
