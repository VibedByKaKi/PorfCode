import { define } from '../../../../plugin/src/effect/plugin.mjs';
import { Fields } from '../../../../schema/src/form.mjs';
import { ID } from '../../provider.mjs';
import { configuredSettings } from './configured.mjs';
import { credentialSettings, metadataSettings } from './credential-settings.mjs';
import { fn } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const providerID = ID.make("cloudflare-workers-ai");
const CloudflareWorkersAIPlugin = define({
  id: "opencode.provider.cloudflare.workers.ai",
  effect: fn(function* (ctx) {
    const configured = yield* configuredSettings(providerID);
    const form = typeof configured?.baseURL === "string" || resolveAccountId(configured ?? {}) ? void 0 : Fields.make([
      {
        type: "string",
        key: "accountId",
        title: "Enter your Cloudflare Account ID",
        placeholder: "e.g. 1234567890abcdef1234567890abcdef",
        required: true
      }
    ]);
    yield* ctx.integration.transform((editor) => {
      editor.method.update({
        integrationID: providerID,
        method: { type: "env", names: ["CLOUDFLARE_API_KEY", "CLOUDFLARE_WORKERS_AI_TOKEN", "CLOUDFLARE_API_TOKEN"] }
      });
      editor.method.update({
        integrationID: providerID,
        method: {
          type: "key",
          label: "API key",
          form
        }
      });
    });
    const login = yield* credentialSettings(
      ctx,
      providerID,
      (value) => value.type === "key" ? metadataSettings(value.metadata, ["accountId"]) : {}
    );
    yield* ctx.provider.transform((evt) => {
      const item = evt.get(providerID);
      if (!item) return;
      evt.update(item.provider.id, (provider) => {
        if (typeof provider.settings?.baseURL === "string") return;
        const accountId = resolveAccountId({ ...provider.settings, ...login.settings });
        if (!accountId) return;
        provider.settings = provider.package === "@opencode/ai/providers/cloudflare-workers-ai" ? { ...provider.settings, accountId } : { ...provider.settings, baseURL: workersEndpoint(accountId) };
      });
    });
  })
});
function resolveAccountId(options) {
  return stringOption(options, "accountId") ?? process.env.CLOUDFLARE_ACCOUNT_ID;
}
function workersEndpoint(accountId) {
  return `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/v1`;
}
function stringOption(options, key) {
  return typeof options[key] === "string" ? options[key] : void 0;
}

export { CloudflareWorkersAIPlugin };
