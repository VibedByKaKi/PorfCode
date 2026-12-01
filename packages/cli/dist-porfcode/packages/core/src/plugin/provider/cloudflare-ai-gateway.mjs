import { isArrayNonEmpty } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Array.mjs';
import { define } from '../../../../plugin/src/effect/plugin.mjs';
import { StringField, Fields } from '../../../../schema/src/form.mjs';
import { ID } from '../../provider.mjs';
import { configuredSettings } from './configured.mjs';
import { credentialSettings, metadataSettings } from './credential-settings.mjs';
import { fn } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const providerID = ID.make("cloudflare-ai-gateway");
const accountIdField = StringField.make({
  type: "string",
  key: "accountId",
  title: "Enter your Cloudflare Account ID",
  placeholder: "e.g. 1234567890abcdef1234567890abcdef",
  required: true
});
const gatewayIdField = StringField.make({
  type: "string",
  key: "gatewayId",
  title: "Enter your Cloudflare AI Gateway ID",
  placeholder: "e.g. my-gateway",
  required: true
});
const CloudflareAIGatewayPlugin = define({
  id: "opencode.provider.cloudflare.ai.gateway",
  effect: fn(function* (ctx) {
    const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
    const gatewayId = process.env.CLOUDFLARE_GATEWAY_ID;
    const configured = yield* configuredSettings(providerID);
    const fields = typeof configured?.baseURL === "string" ? [] : [
      ...accountId || typeof configured?.accountId === "string" ? [] : [accountIdField],
      ...gatewayId || typeof configured?.gatewayId === "string" ? [] : [gatewayIdField]
    ];
    yield* ctx.integration.transform((editor) => {
      editor.method.update({
        integrationID: providerID,
        method: {
          type: "key",
          label: "Gateway API token",
          form: isArrayNonEmpty(fields) ? Fields.make(fields) : void 0
        }
      });
    });
    const login = yield* credentialSettings(
      ctx,
      providerID,
      (value) => value.type === "key" ? metadataSettings(value.metadata, ["accountId", "gatewayId"]) : {}
    );
    yield* ctx.provider.transform((evt) => {
      const item = evt.get(providerID);
      if (!item || !accountId && !gatewayId && Object.keys(login.settings).length === 0) return;
      evt.update(item.provider.id, (provider) => {
        if (typeof provider.settings?.baseURL === "string") return;
        provider.settings = {
          ...accountId ? { accountId } : {},
          ...gatewayId ? { gatewayId } : {},
          ...provider.settings,
          ...login.settings
        };
      });
    });
  })
});

export { CloudflareAIGatewayPlugin };
