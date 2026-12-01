import * as OpenCode from "./opencode.mjs";
import { ProviderID } from '../schema/ids.mjs';
import { mergeTransport } from '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import '../schema/errors.mjs';
import { bearer } from '../route/auth-options.mjs';
import { SystemOne } from '../protocols/system-one.mjs';
import { toConfig } from './settings.mjs';

const id = ProviderID.make("opencode");
const baseURL = "https://opencode.ai/inference/systemone/v1";
const configure = (input = {}) => {
  const route = SystemOne.route.with({
    provider: id,
    providerMetadataKey: "opencode",
    endpoint: { baseURL: input.baseURL ?? baseURL },
    auth: bearer(input, "OPENCODE_API_KEY"),
    // Zen forwards TypeSafe's image opt-in header; text-only requests are unchanged with it.
    ...mergeTransport({ http: { headers: { "TypeSafe-Danger-Zone-Images": "true" } } }, input)
  });
  const decision2 = (modelID, providerOptions) => route.model({ id: modelID, providerOptions });
  return { id, decision: decision2, configure };
};
configure();
const decisionModel = (modelID, settings) => {
  const input = toConfig(settings);
  return configure(input).decision(modelID, input.providerOptions);
};

export { configure, decisionModel, id };
