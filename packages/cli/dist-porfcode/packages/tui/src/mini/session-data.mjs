function pickBlockerView(input) {
  if (input.permission) return { type: "permission", request: input.permission };
  if (input.form) return { type: "form", request: input.form };
  return { type: "prompt" };
}
function blockerStatus(view) {
  if (view.type === "permission") return "awaiting permission";
  if (view.type === "form") return "awaiting form";
  return "";
}

export { blockerStatus, pickBlockerView };
