import * as CloudflareWorkersAI from "./cloudflare-workers-ai.mjs";
import { CloudflareRunExtraction } from '../experimental/cloudflare-run-extraction.mjs';
import { CloudflareRunDecisions } from '../protocols/cloudflare-run-decisions.mjs';
import { CloudflareWorkersAIImages } from '../protocols/cloudflare-workers-ai-images.mjs';
import { framing, protocol } from '../protocols/openai-chat.mjs';
import { bearer } from '../route/auth-options.mjs';
import { Route } from '../route/client.mjs';
import { path } from '../route/endpoint.mjs';
import { deployment } from '../route/media.mjs';
import { ProviderID } from '../schema/ids.mjs';
import { mergeTransport } from '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import '../schema/errors.mjs';
import { baseURL as baseURL$1, runBaseURL as runBaseURL$1 } from './cloudflare-shared.mjs';

const id = ProviderID.make("cloudflare-workers-ai");
const authEnvVars = ["CLOUDFLARE_API_KEY", "CLOUDFLARE_WORKERS_AI_TOKEN", "CLOUDFLARE_API_TOKEN"];
const baseURL = (input) => baseURL$1(input, id, "CloudflareWorkersAI");
const runBaseURL = (input) => runBaseURL$1(input, id, "CloudflareWorkersAI");
const route = Route.make({
  id: "cloudflare-workers-ai",
  provider: id,
  providerMetadataKey: "cloudflare-workers-ai",
  protocol: protocol,
  endpoint: path("/chat/completions"),
  framing: framing
});
const routes = [route];
const configure = (input) => {
  const { accountId: _accountId, apiKey: _apiKey, auth: _auth, baseURL: _baseURL, ...defaults } = input;
  const auth = bearer(input, authEnvVars);
  const configured = route.with({ ...defaults, endpoint: { baseURL: baseURL(input) }, auth });
  const runDeployment = () => deployment({ ...input, baseURL: runBaseURL(input) }, auth);
  const decision = (modelID, providerOptions) => CloudflareRunDecisions.route.with({
    provider: id,
    endpoint: { baseURL: runBaseURL(input) },
    auth,
    ...mergeTransport(input)
  }).model({ id: modelID, providerOptions });
  return {
    id,
    model: (modelID) => configured.model({ id: modelID }),
    decision,
    image: (modelID, providerOptions) => CloudflareWorkersAIImages.model({ ...runDeployment(), id: modelID, providerOptions }),
    experimental: {
      extraction: (modelID) => CloudflareRunExtraction.model({ ...runDeployment(), id: modelID })
    },
    configure
  };
};
const provider = { id, configure };
const model = (modelID, settings) => configure(config(settings)).model(modelID);
const imageModel = (modelID, settings) => {
  const input = config(settings);
  return configure(input).image(modelID, input.providerOptions);
};
const decisionModel = (modelID, settings) => {
  const input = config(settings);
  return configure(input).decision(modelID, input.providerOptions);
};
function config(settings) {
  const { accountId: _, apiKey, baseURL: _url, body, headers, ...providerOptions } = settings;
  return {
    apiKey,
    baseURL: baseURL(settings),
    http: { headers, body },
    providerOptions
  };
}

export { cloudflareWorkersAi as CloudflareWorkersAI, authEnvVars, baseURL, configure, decisionModel, id, imageModel, model, provider, route, routes, runBaseURL };
