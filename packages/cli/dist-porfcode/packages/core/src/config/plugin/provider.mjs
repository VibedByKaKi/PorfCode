import * as ConfigProviderPlugin from "./provider.mjs";
import { define } from '../../../../plugin/src/effect/plugin.mjs';
import '../../../../schema/src/config.mjs';
import '../../../../schema/src/config/provider.mjs';
import { USDPerMillionTokens } from '../../../../schema/src/money.mjs';
import { Service, latest } from '../../config.mjs';
import { mergeCapabilities } from '../../model.mjs';
import '../../provider.mjs';
import { resolve, supports } from '../../variant.mjs';
import { Document } from '../integration.mjs';
import { observe } from './entry-observer.mjs';
import { mergeOverlay, mergeHeaders } from '../../aisdk-native.mjs';
import { fn, andThen } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const Plugin = define({
  id: "opencode.config.provider",
  effect: fn(function* (ctx) {
    const config = yield* Service;
    const loaded = yield* observe(
      config,
      ctx.event,
      ctx.integration.reload().pipe(andThen(ctx.provider.reload()))
    );
    yield* ctx.integration.transform((integrations) => {
      for (const [id, provider] of configuredProviders(loaded.entries)) {
        const integrationID = id;
        if (!integrations.get(integrationID)) {
          integrations.method.update({
            integrationID,
            method: { type: "key", label: "Manually enter API Key" }
          });
        }
        integrations.update(integrationID, (integration) => {
          integration.name = provider.name || integration.name;
        });
        if (provider.env !== void 0) {
          integrations.method.update({
            integrationID,
            method: { type: "env", names: [...provider.env] }
          });
        }
      }
    });
    const sources = {
      defaultModel: void 0,
      models: /* @__PURE__ */ new Map()
    };
    yield* ctx.provider.transform((providers) => {
      const next = /* @__PURE__ */ new Map();
      for (const [id, item] of configuredProviders(loaded.entries)) {
        const providerID = id;
        const { current, source, changed } = overlayProvider(providers, providerID, item);
        const definitions = /* @__PURE__ */ new Map();
        for (const [id2, config2] of Object.entries(item.models ?? {})) {
          const base = source?.models.get(config2.modelID ?? id2) ?? source?.models.get(id2);
          const inherit = changed || !current?.models.has(id2);
          definitions.set(id2, { inherit, base: base && structuredClone(base) });
          if (!inherit) continue;
          providers.models.update(providerID, id2, (model) => {
            if (base) Object.assign(model, structuredClone(base));
            if (item.package !== void 0) model.package = void 0;
          });
        }
        if (item.settings?.baseURL !== void 0) {
          for (const [id2, model] of providers.get(providerID)?.models ?? [])
            if (model.settings?.baseURL !== void 0)
              providers.models.update(providerID, id2, (model2) => {
                delete model2.settings?.baseURL;
              });
        }
        next.set(item, { providerID, models: definitions });
      }
      for (const [item, definition] of next) {
        for (const [id, config2] of Object.entries(item.models ?? {})) {
          if (config2.limit === void 0) continue;
          providers.models.update(definition.providerID, id, (model) => {
            model.limit = { ...model.limit, ...config2.limit };
          });
        }
      }
      sources.defaultModel = latest(loaded.entries, "model");
      sources.models = next;
    });
    yield* ctx.model.transform((models) => {
      const configuredDefault = sources.defaultModel;
      if (configuredDefault !== void 0) models.default.set(configuredDefault.providerID, configuredDefault.model);
      for (const [item, definition] of sources.models) {
        const providerID = definition.providerID;
        for (const [id, config2] of Object.entries(item.models ?? {})) {
          const source = definition.models.get(id);
          const existing = models.get(providerID, id);
          const hadVariants = (existing?.variants.length ?? 0) > 0;
          const inherit = source?.inherit || !existing;
          overlay(
            models,
            models.provider.get(providerID)?.provider.package,
            item,
            providerID,
            id,
            config2,
            inherit && source?.base ? { base: source.base } : void 0
          );
          const repackaged = source?.base !== void 0 && source.base.variants.length > 0 && models.get(providerID, id)?.package !== source.base.package;
          if (config2.variants === void 0 && config2.capabilities?.reasoning === void 0 && // Custom models start without variants, so non-empty variants here came from an earlier transform.
          (!source?.base && !hadVariants || repackaged))
            models.update(providerID, id, (model) => {
              model.variants = [
                ...resolve({
                  ...model,
                  package: model.package ?? models.provider.get(providerID)?.provider.package
                })
              ];
            });
        }
      }
    });
  })
});
function configuredProviders(entries) {
  return entries.filter((entry) => entry.type === "document" && !(entry instanceof Document)).flatMap((file) => Object.entries(file.info.providers ?? {}));
}
function integrate(providers, document) {
  for (const [providerID, item] of Object.entries(document.info.providers ?? {})) {
    const { source } = overlayProvider(providers, providerID, item, document.integrationID);
    for (const [id, config] of Object.entries(item.models ?? {})) {
      overlay(providers.models, providers.get(providerID)?.provider.package, item, providerID, id, config, {
        base: source?.models.get(config.modelID ?? id) ?? source?.models.get(id)
      });
    }
    const configured = providers.get(providerID);
    if (configured)
      providers.add({
        info: configured.provider,
        models: Array.from(configured.models.values()),
        sourceConnection: document.connection
      });
  }
}
function overlayProvider(providers, providerID, item, integrationID) {
  const current = providers.get(providerID);
  const source = providers.get(item.canonical ?? current?.provider.canonical ?? providerID);
  const changed = item.canonical !== void 0 && item.canonical !== current?.provider.canonical;
  providers.update(providerID, (provider) => {
    if (changed && source && source.provider !== provider)
      Object.assign(provider, structuredClone(source.provider), {
        id: provider.id,
        integrationID: provider.integrationID
      });
    if (integrationID) provider.integrationID = integrationID;
    provider.activation = "enabled";
    if (item.canonical !== void 0) provider.canonical = item.canonical;
    if (item.name) provider.name = item.name;
    if (item.package !== void 0) provider.package = item.package;
    if (item.compatibility !== void 0) provider.compatibility = { ...provider.compatibility, ...item.compatibility };
    if (item.settings !== void 0) provider.settings = mergeOverlay(provider.settings, item.settings);
    if (item.headers !== void 0) provider.headers = mergeHeaders(provider.headers, item.headers);
    if (item.body !== void 0) provider.body = mergeOverlay(provider.body, item.body);
  });
  return { current, source, changed };
}
function overlay(models, providerPackage, item, providerID, id, config, inherit) {
  models.update(providerID, id, (model) => {
    if (inherit) {
      if (inherit.base) Object.assign(model, structuredClone(inherit.base));
      if (item.package !== void 0) model.package = void 0;
      if (item.settings?.baseURL !== void 0 && model.settings) delete model.settings.baseURL;
    }
    if (config.type !== void 0) model.type = config.type;
    if (config.family !== void 0) model.family = config.family;
    if (config.name) model.name = config.name;
    if (config.modelID !== void 0) model.modelID = config.modelID;
    if (config.releaseDate !== void 0) model.time = { released: Date.parse(config.releaseDate) };
    if (config.compatibility !== void 0) model.compatibility = { ...model.compatibility, ...config.compatibility };
    if (config.package !== void 0) model.package = config.package;
    if (config.settings !== void 0) model.settings = mergeOverlay(model.settings, config.settings);
    if (config.headers !== void 0) model.headers = mergeHeaders(model.headers, config.headers);
    if (config.body !== void 0) model.body = mergeOverlay(model.body, config.body);
    if (config.capabilities !== void 0)
      model.capabilities = mergeCapabilities(config.capabilities, model.capabilities);
    if (config.limit !== void 0) model.limit = { ...model.limit, ...config.limit };
  });
  models.update(providerID, id, (model) => {
    if (config.capabilities?.reasoning !== void 0)
      model.variants = [
        ...resolve(
          { ...model, package: model.package ?? providerPackage },
          supports(config.capabilities.reasoning)
        )
      ];
    if (config.variants !== void 0) {
      model.variants ??= [];
      for (const variant of config.variants) {
        let existing = model.variants.find((item2) => item2.id === variant.id);
        if (!existing) {
          existing = { id: variant.id };
          model.variants.push(existing);
        }
        if (variant.settings !== void 0)
          existing.settings = mergeOverlay(existing.settings, variant.settings);
        if (variant.headers !== void 0) existing.headers = mergeHeaders(existing.headers, variant.headers);
        if (variant.body !== void 0) existing.body = mergeOverlay(existing.body, variant.body);
      }
    }
    if (config.cost !== void 0) {
      model.cost = (Array.isArray(config.cost) ? config.cost : [config.cost]).map((cost) => ({
        tier: cost.tier && { ...cost.tier },
        input: cost.input,
        output: cost.output,
        cache: {
          read: cost.cache?.read ?? USDPerMillionTokens.zero,
          write: cost.cache?.write ?? USDPerMillionTokens.zero
        }
      }));
    }
    if (config.disabled !== void 0) model.enabled = !config.disabled;
  });
}

export { Plugin, integrate };
