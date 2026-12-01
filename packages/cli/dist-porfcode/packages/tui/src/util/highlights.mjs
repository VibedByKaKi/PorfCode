function decide(input) {
  const current = stable(input.version);
  if (!current) return "none";
  const seen = input.seen === void 0 ? void 0 : stable(input.seen);
  if (!seen && !input.history) return "record";
  if (seen && !newer(current, seen)) return "none";
  return input.count > 0 ? "show" : "record";
}
async function claim(storage, input) {
  const [state, update] = storage.store("highlights", { initial: {} });
  if (decide({ ...input, seen: state.seen }) === "none") return false;
  const result = { action: "none" };
  await update((draft) => {
    result.action = decide({ ...input, seen: draft.seen });
    if (result.action !== "none") draft.seen = input.version;
  });
  return result.action === "show";
}
function stable(version) {
  return version.match(/^(\d+)\.(\d+)\.(\d+)$/)?.slice(1).map(Number);
}
function newer(current, seen) {
  const index = current.findIndex((part, index2) => part !== seen[index2]);
  return index !== -1 && current[index] > seen[index];
}

export { claim, decide };
