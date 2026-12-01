import { sessionVariant, createSession } from './session.shared.mjs';
import { normalizeModelVariant, cycleModelVariant } from '../model-preference.mjs';

function modelInfo(providers, model) {
  const provider = providers?.find((item) => item.id === model.providerID);
  return {
    provider: provider?.name ?? model.providerID,
    model: provider?.models[model.modelID]?.name ?? model.modelID
  };
}
function formatModelLabel(model, variant, providers) {
  const names = modelInfo(providers, model);
  const label = variant ? ` · ${variant}` : "";
  return `${names.model} · ${names.provider}${label}`;
}
function cycleVariant(current, variants) {
  return cycleModelVariant(current, variants);
}
function pickVariant(model, input) {
  return sessionVariant(Array.isArray(input) ? createSession(input) : input, model);
}
function fitVariant(value, variants) {
  const normalized = normalizeModelVariant(value);
  return normalized && (variants.length === 0 || variants.includes(normalized)) ? normalized : void 0;
}
function resolveVariant(input, session, saved, variants) {
  if (input !== void 0) {
    return normalizeModelVariant(input);
  }
  return fitVariant(session, variants) ?? fitVariant(saved, variants);
}

export { cycleVariant, formatModelLabel, modelInfo, pickVariant, resolveVariant };
