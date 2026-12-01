import * as GoogleVertexShared from "./google-vertex-shared.mjs";
import { bearer, effect, MissingCredentialError } from '../route/auth.mjs';
import { ProviderID } from '../schema/ids.mjs';
import '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import { ProviderConfigurationError } from '../schema/errors.mjs';
import { tryPromise } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { make } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Redacted.mjs';

const SCOPE = "https://www.googleapis.com/auth/cloud-platform";
const id = ProviderID.make("google-vertex");
const loadADCClient = async (project2) => {
  const { GoogleAuth } = await import('../../../../_virtual/index84.mjs').then(n => n.i);
  class CloudSDKAuth extends GoogleAuth {
    async _tryGetApplicationCredentialsFromWellKnownFile(options) {
      const config = process.env.CLOUDSDK_CONFIG;
      if (!config) return super._tryGetApplicationCredentialsFromWellKnownFile(options);
      const { existsSync } = await import('node:fs');
      const { homedir } = await import('node:os');
      const { join } = await import('node:path');
      const directory = config === "~" ? homedir() : config.startsWith("~/") ? join(homedir(), config.slice(2)) : config;
      const file = join(directory, "application_default_credentials.json");
      if (!existsSync(file)) return null;
      return this._getApplicationCredentialsFromFilePath(file, options);
    }
  }
  return new CloudSDKAuth({ projectId: project2, scopes: [SCOPE] }).getClient();
};
const project = (value) => value ?? process.env.GOOGLE_VERTEX_PROJECT ?? process.env.GOOGLE_CLOUD_PROJECT ?? process.env.GCP_PROJECT ?? process.env.GCLOUD_PROJECT;
const location = (value) => value ?? process.env.GOOGLE_VERTEX_LOCATION ?? process.env.GOOGLE_CLOUD_LOCATION ?? process.env.VERTEX_LOCATION ?? "global";
const host = (location2) => {
  if (location2 === "global") return "aiplatform.googleapis.com";
  if (location2 === "eu" || location2 === "us") return `aiplatform.${location2}.rep.googleapis.com`;
  return `${location2}-aiplatform.googleapis.com`;
};
const requireProject = (value) => {
  if (value) return value;
  throw new ProviderConfigurationError({
    provider: id,
    message: "Google Vertex requires a project when baseURL is not configured"
  });
};
const apiKey = (input) => {
  if (input.apiKey !== void 0 && (input.accessToken !== void 0 || input.auth !== void 0))
    throw new ProviderConfigurationError({
      provider: id,
      message: "Google Vertex apiKey cannot be combined with accessToken or auth"
    });
  if (input.accessToken !== void 0 || input.auth !== void 0) return void 0;
  if (input.apiKey !== void 0) return input.apiKey;
  if (input.project !== void 0 || input.location !== void 0) return void 0;
  return process.env.GOOGLE_VERTEX_API_KEY;
};
const adc = (project2) => {
  let client;
  const loadClient = () => {
    if (client) return client;
    client = loadADCClient(project2);
    return client;
  };
  return effect(
    tryPromise({
      try: async () => {
        const token = await (await loadClient()).getAccessToken();
        if (!token.token) throw new Error("Google ADC returned an empty access token");
        return make(token.token);
      },
      catch: () => new MissingCredentialError("Google Application Default Credentials")
    })
  ).bearer();
};
const oauth = (input, project2) => {
  if (input.accessToken !== void 0 && input.auth !== void 0)
    throw new ProviderConfigurationError({
      provider: id,
      message: "Google Vertex accessToken cannot be combined with auth"
    });
  if (input.auth) return input.auth;
  if (input.accessToken !== void 0) return bearer(input.accessToken);
  return adc(project2);
};
const oauthRoute = (route, label, input, url) => {
  if ("apiKey" in input && input.apiKey !== void 0)
    throw new ProviderConfigurationError({ provider: id, message: `Google Vertex ${label} does not support API keys` });
  const {
    accessToken: _accessToken,
    auth: _auth,
    baseURL,
    location: inputLocation,
    project: inputProject,
    ...rest
  } = input;
  const resolvedLocation = location(inputLocation);
  const resolvedProject = project(inputProject);
  return route.with({
    ...rest,
    endpoint: { baseURL: baseURL ?? url(requireProject(resolvedProject), resolvedLocation) },
    auth: oauth(input, resolvedProject)
  });
};
const oauthSettings = (label, {
  accessToken,
  apiKey: apiKey2,
  baseURL,
  body,
  headers,
  location: location2,
  project: project2,
  ...providerOptions
}) => {
  if (apiKey2 !== void 0)
    throw new ProviderConfigurationError({ provider: id, message: `Google Vertex ${label} does not support API keys` });
  return {
    accessToken,
    baseURL,
    http: { headers, body },
    location: location2,
    project: project2,
    providerOptions
  };
};

export { apiKey, host, loadADCClient, location, oauth, oauthRoute, oauthSettings, project, requireProject };
