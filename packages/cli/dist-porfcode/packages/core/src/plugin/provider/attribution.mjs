import { define } from '../../../../plugin/src/effect/plugin.mjs';
import { Service, ID } from '../../integration.mjs';
import { fn } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const referer = { "HTTP-Referer": "https://opencode.ai/", "X-Title": "opencode" };
const attribution = {
  kilo: {
    id: "opencode.provider.kilo",
    match: { package: "@opencode/ai/providers/openai-compatible", baseURL: "https://api.kilo.ai/api/gateway" },
    headers: referer
  },
  zenmux: {
    id: "opencode.provider.zenmux",
    match: { package: "@opencode/ai/providers/openai-compatible", baseURL: "https://zenmux.ai/api/v1" },
    headers: referer,
    userWins: true
  },
  nvidia: {
    id: "opencode.provider.nvidia",
    match: { package: "@opencode/ai/providers/openai-compatible", baseURL: "https://integrate.api.nvidia.com/v1" },
    headers: { ...referer, "X-BILLING-INVOKE-ORIGIN": "OpenCode" },
    userWins: ["X-BILLING-INVOKE-ORIGIN"]
  },
  cerebras: {
    id: "opencode.provider.cerebras",
    match: { package: "@opencode/ai/providers/cerebras" },
    headers: { "X-Cerebras-3rd-Party-Integration": "opencode" }
  },
  llmgateway: {
    id: "opencode.provider.llmgateway",
    match: { package: "@opencode/ai/providers/openai-compatible", baseURL: "https://api.llmgateway.io/v1" },
    headers: { ...referer, "X-Source": "opencode" },
    configuredOnly: true,
    activeOnly: true
  }
};
const plugin = (rule) => define({
  id: rule.id,
  effect: fn(function* (ctx) {
    const configured = rule.configuredOnly ? yield* configuredIntegrations() : void 0;
    yield* ctx.provider.transform((evt) => {
      for (const item of evt.list()) {
        if (!matches(item.provider, rule, configured)) continue;
        evt.update(item.provider.id, (provider) => {
          provider.headers = stamp(rule, provider.headers);
        });
      }
    });
  })
});
const configuredIntegrations = fn(function* () {
  const integrations = yield* Service;
  return new Set((yield* integrations.list()).map((integration) => integration.id));
});
const matches = (provider, rule, configured) => {
  if (rule.activeOnly && provider.activation === "disabled") return false;
  if (provider.package !== rule.match.package) return false;
  if (rule.match.baseURL !== void 0 && provider.settings?.baseURL !== rule.match.baseURL) return false;
  return configured === void 0 || configured.has(ID.make(provider.id));
};
const stamp = (rule, current) => {
  const kept = new Set(rule.userWins === true ? Object.keys(rule.headers) : rule.userWins ?? []);
  const headers = { ...current };
  for (const [key, value] of Object.entries(rule.headers)) {
    if (kept.has(key) && current?.[key] !== void 0) continue;
    headers[key] = value;
  }
  return headers;
};
const CerebrasPlugin = plugin(attribution.cerebras);
const KiloPlugin = plugin(attribution.kilo);
const LLMGatewayPlugin = plugin(attribution.llmgateway);
const NvidiaPlugin = plugin(attribution.nvidia);
const ZenmuxPlugin = plugin(attribution.zenmux);

export { CerebrasPlugin, KiloPlugin, LLMGatewayPlugin, NvidiaPlugin, ZenmuxPlugin };
