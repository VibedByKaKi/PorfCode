function servedByConsole(provider) {
  return provider?.integrationID === "opencode" && provider.id !== "opencode-go";
}
function modelUsage(info, model, provider) {
  if (model.cost.length > 0 && model.cost.every((cost) => cost.input === 0)) return void 0;
  const limits = info.budgets.flatMap((budget) => {
    if (budget.coverage === "all") return servedByConsole(provider) ? [limit(budget, budget.spent)] : [];
    const entry = budget.models.find((item) => item.providerID === model.providerID && item.modelID === model.id);
    if (!entry) return [];
    return [limit(budget, budget.per === "model" ? entry.spent ?? 0 : budget.spent)];
  }).toSorted((a, b) => a.left - b.left);
  const binding = limits[0];
  if (!binding) return void 0;
  return {
    left: binding.left,
    reached: limits.some((item) => item.spent >= item.budget.limit),
    resetsAt: Math.min(...limits.map((item) => item.budget.resetsAt)),
    limits
  };
}
function usageLevel(usage, model) {
  if (usage.reached || usage.left <= 0) return "reached";
  const request = model.limit.context / 1e6 * (model.cost[0]?.input ?? 0);
  if (usage.left < request) return "out";
  if (usage.left < request * 3) return "low";
  return "plenty";
}
function formatDollars(value) {
  if (value > 0 && value < 0.01) return "<$0.01";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2
  }).format(value);
}
function formatReset(at) {
  const date = new Date(at);
  const time = date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).replace(/\u202f/g, " ");
  if (date.toDateString() === (/* @__PURE__ */ new Date()).toDateString()) return `${time} today`;
  const day = date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  return date.getHours() === 0 && date.getMinutes() === 0 ? day : `${day}, ${time}`;
}
function refusalReset(error) {
  const at = Date.parse(/"resetsAt"\s*:\s*"([^"]+)"/.exec(error?.response?.body ?? "")?.[1] ?? "");
  return Number.isNaN(at) ? void 0 : at;
}
function retryReset(error, base) {
  const delay = error?.retryAfterMs;
  if (delay === void 0 || !Number.isFinite(delay) || delay < 0 || delay > 45 * 864e5) return void 0;
  const at = base + delay;
  return Number.isNaN(new Date(at).getTime()) ? void 0 : at;
}
function goLimitName(error) {
  return /"limitName"\s*:\s*"([^"]+)"/.exec(error?.response?.body ?? "")?.[1];
}
function goLimitLink(error) {
  const workspace = /"workspace"\s*:\s*"((?:org|wrk)_[\w-]+)"/.exec(error?.response?.body ?? "")?.[1];
  return workspace ? `https://opencode.ai/console/${workspace}/go` : "https://opencode.ai/console";
}
function limitScope(budget, workspace) {
  const who = budget.scope === "each" ? "Only you" : budget.shared ? `Everyone in ${workspace ?? "the workspace"}` : "You and others";
  if (budget.per === "model") return who;
  return `${who} · ${limitModels(budget)}`;
}
function limitModels(budget) {
  if (budget.coverage === "all") return "All models";
  const vendors = budget.vendors.length > 0 ? list(budget.vendors) : void 0;
  const price = budget.inputPriceAtLeast === void 0 ? void 0 : `${formatDollars(budget.inputPriceAtLeast)} per 1M`;
  if (vendors && price) return `${vendors} models over ${price}`;
  if (vendors) return `All ${vendors} models`;
  if (price) return `Models over ${price}`;
  const names = budget.models.map((model) => model.name);
  if (names.length > 3) return `${names.slice(0, 3).join(", ")} +${names.length - 3} more`;
  return names.join(", ");
}
function list(items) {
  return new Intl.ListFormat("en-US", { style: "long", type: "conjunction" }).format(items);
}
function limit(budget, spent) {
  return { budget, spent, left: Math.max(0, budget.limit - spent) };
}

export { formatDollars, formatReset, goLimitLink, goLimitName, limitScope, modelUsage, refusalReset, retryReset, servedByConsole, usageLevel };
