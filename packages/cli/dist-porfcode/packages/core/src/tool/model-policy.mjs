const fullCodeModeHidden = ["glob", "grep", "webfetch"];
function modelTools(input) {
  const hidden = /* @__PURE__ */ new Set();
  if (!input.websearch) hidden.add("websearch");
  if (input.fullCodeMode) for (const name of fullCodeModeHidden) hidden.add(name);
  if (input.model) {
    for (const name of usesPatch(input.model) ? ["edit", "write"] : ["patch"]) hidden.add(name);
  }
  return { hidden, direct: /* @__PURE__ */ new Set() };
}
function usesPatch(model) {
  const id = model.id.toLowerCase();
  const modelID = model.modelID.toLowerCase();
  return (id.includes("gpt-") || modelID.includes("gpt-")) && !id.includes("oss") && !modelID.includes("oss") && !id.includes("gpt-4") && !modelID.includes("gpt-4");
}

export { modelTools };
