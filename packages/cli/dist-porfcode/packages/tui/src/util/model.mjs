function parse(value) {
  const [providerID, ...modelID] = value.split("/");
  return { providerID, modelID: modelID.join("/") };
}
function formatRef(model) {
  return [model.providerID, model.id, model.variant].filter((value) => value !== void 0).join("/");
}
function switchLabel(model, models, previous) {
  if (previous?.providerID === model.providerID && previous.id === model.id)
    return `Switched variant to ${model.variant ?? "default"}`;
  const find = (ref) => models?.find((item) => item.providerID === ref.providerID && item.id === ref.id);
  const info = find(model);
  if (info === void 0) return `Switched model to ${formatRef(model)}`;
  const before = previous?.providerID === model.providerID ? find(previous) : void 0;
  if (before && (before.experimental?.speed?.base ?? before.id) === (info.experimental?.speed?.base ?? info.id))
    return `Switched speed to ${info.experimental?.speed?.id ?? "standard"}`;
  const variant = model.variant && model.variant !== "default" ? ` (${model.variant})` : "";
  return `Switched model to ${info.name}${variant}`;
}

export { formatRef, parse, switchLabel };
