import { VariantID, ID } from '../../../schema/src/model.mjs';
import { ID as ID$1 } from '../../../schema/src/provider.mjs';
import { findModel, builtinCommands } from './catalog.mjs';
import { InvalidConfigOptionError, InvalidModeError, InvalidEffortError, InvalidModelError } from './error.mjs';
import { String } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Order.mjs';
import { fnUntraced } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const DEFAULT_VARIANT_VALUE = "default";
function currentModel(catalog, selection) {
  return selection.model ?? catalog.defaultModel;
}
function configOptions(catalog, selection) {
  const model = currentModel(catalog, selection);
  const variants = findModel(catalog.models, model)?.variants.map((variant) => variant.id) ?? [];
  return [
    {
      id: "model",
      name: "Model",
      category: "model",
      type: "select",
      currentValue: advertisedModel(model),
      options: catalog.models.toSorted((a, b) => String(a.providerID, b.providerID) || a.name.localeCompare(b.name)).map((item) => ({
        value: advertisedModel(item),
        name: `${catalog.providerNames.get(item.providerID) ?? item.providerID} / ${item.name}`
      }))
    },
    ...variants.length > 0 ? [
      {
        id: "effort",
        name: "Effort",
        description: "Available effort levels for this model",
        category: "thought_level",
        type: "select",
        currentValue: selectVariant(model.variant, variants),
        options: [.../* @__PURE__ */ new Set([...variants, DEFAULT_VARIANT_VALUE])].map((variant) => ({
          value: variant,
          name: variant.split(/[_-]/).map((part) => part ? part.charAt(0).toUpperCase() + part.slice(1) : part).join(" ")
        }))
      }
    ] : [],
    {
      id: "mode",
      name: "Session Mode",
      category: "mode",
      type: "select",
      currentValue: selection.modeID ?? catalog.defaultModeID,
      options: catalog.modes.map((mode) => ({
        value: mode.id,
        name: mode.name,
        ...mode.description ? { description: mode.description } : {}
      }))
    }
  ];
}
function availableCommands(catalog) {
  return [
    ...catalog.commands.map((command) => ({ name: command.name, description: command.description ?? "" })),
    ...Array.from(builtinCommands, ([name, command]) => ({ name, description: command.description })),
    ...catalog.skills.map((skill) => ({ name: skill.id, description: skill.description ?? "" }))
  ];
}
const resolveChange = fnUntraced(function* (catalog, selection, configId, value) {
  const current = currentModel(catalog, selection);
  switch (configId) {
    case "model":
      return { model: yield* requireModel(catalog, value, current) };
    case "effort": {
      const model = findModel(catalog.models, current);
      if (!model || value !== DEFAULT_VARIANT_VALUE && !model.variants.some((variant) => variant.id === value))
        return yield* new InvalidEffortError({ effort: value });
      return { model: { ...current, variant: VariantID.make(value) } };
    }
    case "mode": {
      const mode = catalog.modes.find((item) => item.id === value);
      if (!mode) return yield* new InvalidModeError({ mode: value });
      return { modeID: mode.id };
    }
    default:
      return yield* new InvalidConfigOptionError({ configId });
  }
});
function parseModelSelection(value, models) {
  const exact = models.find((model) => advertisedModel(model) === value);
  if (exact) return { providerID: exact.providerID, id: exact.id };
  const separator = value.lastIndexOf("/");
  const variant = VariantID.make(value.slice(separator + 1));
  const base = models.find(
    (model) => advertisedModel(model) === value.slice(0, separator) && model.variants.some((item) => item.id === variant)
  );
  if (base) return { providerID: base.providerID, id: base.id, variant };
  const providerEnd = value.indexOf("/");
  if (providerEnd === -1) return { providerID: ID$1.make(value), id: ID.make("") };
  return { providerID: ID$1.make(value.slice(0, providerEnd)), id: ID.make(value.slice(providerEnd + 1)) };
}
const requireModel = fnUntraced(function* (catalog, value, current) {
  const selected = parseModelSelection(value, catalog.models);
  const model = findModel(catalog.models, selected);
  if (!model) return yield* new InvalidModelError({ providerId: selected.providerID, modelId: value });
  const selectedVariant = model.variants.find((variant2) => variant2.id === selected.variant);
  if (selected.variant && !selectedVariant) return yield* new InvalidEffortError({ effort: selected.variant });
  const variant = selectedVariant?.id ?? (current.providerID === model.providerID && current.id === model.id && (current.variant === DEFAULT_VARIANT_VALUE || model.variants.some((variant2) => variant2.id === current.variant)) ? current.variant : void 0);
  return { providerID: model.providerID, id: model.id, variant };
});
function advertisedModel(model) {
  return `${model.providerID}/${model.id}`;
}
function selectVariant(variant, variants) {
  if (!variant || variant === DEFAULT_VARIANT_VALUE) return DEFAULT_VARIANT_VALUE;
  if (variants.includes(variant)) return variant;
  if (variants.includes(DEFAULT_VARIANT_VALUE)) return DEFAULT_VARIANT_VALUE;
  return variants[0] ?? DEFAULT_VARIANT_VALUE;
}

export { availableCommands, configOptions, currentModel, parseModelSelection, resolveChange };
