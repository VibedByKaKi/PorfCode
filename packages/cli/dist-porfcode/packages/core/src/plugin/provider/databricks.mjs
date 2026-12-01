import { define } from '../../../../plugin/src/effect/plugin.mjs';
import { fn } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const DatabricksPlugin = define({
  id: "opencode.provider.databricks",
  effect: fn(function* (ctx) {
    yield* ctx.integration.transform((editor) => {
      editor.method.update({ integrationID: "databricks", method: { type: "env", names: ["DATABRICKS_TOKEN"] } });
    });
    yield* ctx.provider.transform((evt) => {
      const host = process.env.DATABRICKS_HOST?.replace(/^https?:\/\//i, "").replace(/\/+$/, "");
      if (!host) return;
      const baseURL = evt.get("databricks")?.provider.settings?.baseURL;
      if (typeof baseURL !== "string" || !baseURL.includes("${DATABRICKS_HOST}")) return;
      evt.update("databricks", (provider) => {
        provider.settings = { ...provider.settings, baseURL: baseURL.replaceAll("${DATABRICKS_HOST}", host) };
      });
    });
    yield* ctx.model.transform((models) => {
      for (const item of models.list("databricks")) {
        if (!(item.modelID ?? item.id).includes("claude")) continue;
        models.update(item.providerID, item.id, (model) => {
          model.compatibility = { cacheFormat: "anthropic", ...model.compatibility };
        });
      }
    });
  })
});

export { DatabricksPlugin };
