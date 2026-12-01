import * as CodeModeCatalog from "./catalog.mjs";
import { Struct, Number, Array as ArraySchema, String, optionalKey } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Listing = Struct({
  path: String,
  line: String
});
const NamespaceSummary = Struct({
  name: String,
  description: optionalKey(String),
  /** Every tool's path, so an update can tell a new tool from one that was not shown. */
  tools: ArraySchema(String),
  entries: ArraySchema(Listing)
});
const Summary = Struct({
  total: Number,
  namespaces: ArraySchema(NamespaceSummary)
});
const DESCRIPTION_LIMIT = 2e3;
const CHARACTERS_PER_TOKEN = 4;
const INLINE_BUDGET = 2e3;
function summarize(inventory, options = {}) {
  const budget = options.budget ?? INLINE_BUDGET;
  const flattened = flatten(inventory.tools);
  const namespaces = [...Map.groupBy(flattened.tools, (tool) => tool.path.split(".", 1)[0] ?? tool.path)].sort(([left], [right]) => {
    if (left < right) return -1;
    if (left > right) return 1;
    return 0;
  }).map(([name, namespaceEntries]) => {
    const description = flattened.namespaces.get(name)?.description;
    const sorted = namespaceEntries.toSorted((left, right) => {
      if (left.path < right.path) return -1;
      if (left.path > right.path) return 1;
      return 0;
    });
    return {
      name,
      ...description === void 0 ? {} : { description },
      tools: sorted.map((entry) => entry.path),
      selectionOrder: sorted.filter((entry) => !entry.tool.pinned),
      selectedListings: sorted.filter((entry) => entry.tool.pinned).map(listing),
      selectionIndex: 0
    };
  });
  const active = new Set(namespaces);
  let remaining = budget - namespaces.reduce(
    (total, namespace) => total + cost(
      namespaceLine({
        name: namespace.name,
        ...namespace.description === void 0 ? {} : { description: namespace.description },
        tools: namespace.tools,
        entries: []
      })
    ),
    0
  ) - namespaces.flatMap((namespace) => namespace.selectedListings).reduce((total, listing2) => total + cost(listing2.line), 0);
  while (remaining > 0 && active.size > 0) {
    for (const namespace of active) {
      if (remaining <= 0) break;
      const entry = namespace.selectionOrder[namespace.selectionIndex];
      if (!entry) {
        active.delete(namespace);
        continue;
      }
      namespace.selectionIndex += 1;
      if (namespace.selectionIndex === namespace.selectionOrder.length) active.delete(namespace);
      const suffix = unpinnedSuffix(entry.tool.description);
      if (cost(`  - ${suffix}`) > remaining) continue;
      const candidate = { path: entry.path, line: `  - ${entry.tool.signature}${suffix}` };
      const candidateCost = cost(candidate.line);
      if (candidateCost > remaining) continue;
      namespace.selectedListings.push(candidate);
      remaining -= candidateCost;
    }
  }
  return {
    total: flattened.tools.length,
    namespaces: namespaces.map((namespace) => ({
      name: namespace.name,
      ...namespace.description === void 0 ? {} : { description: namespace.description },
      tools: namespace.tools,
      entries: namespace.selectedListings
    }))
  };
}
function lookup(inventory) {
  const tools = new Map(flatten(inventory.tools).tools.map((entry) => [entry.path, entry]));
  return (path) => {
    const entry = tools.get(path);
    return entry === void 0 ? void 0 : listing(entry);
  };
}
function listing(entry) {
  if (entry.tool.pinned) {
    const [first = "", ...rest] = entry.tool.description.trim().split("\n");
    const suffix = first.length === 0 ? "" : ` // ${first.trimEnd()}`;
    const continuation = rest.map((line) => `    // ${line}`.trimEnd());
    return { path: entry.path, line: [`  - ${entry.tool.signature}${suffix}`, ...continuation].join("\n") };
  }
  return { path: entry.path, line: `  - ${entry.tool.signature}${unpinnedSuffix(entry.tool.description)}` };
}
function unpinnedSuffix(description) {
  const firstLine = description.split("\n", 1)[0]?.trim() ?? "";
  const text = firstLine.length > DESCRIPTION_LIMIT ? firstLine.slice(0, DESCRIPTION_LIMIT - 3) + "..." : firstLine;
  return text.length === 0 ? "" : ` // ${text}`;
}
function flatten(entries, path = []) {
  const tools = [];
  const namespaces = /* @__PURE__ */ new Map();
  for (const entry of entries) {
    if (entry.type === "tool") {
      tools.push({ path: [...path, entry.name].join("."), tool: entry });
      continue;
    }
    const next = [...path, entry.name];
    namespaces.set(next.join("."), entry);
    const nested = flatten(entry.tools, next);
    tools.push(...nested.tools);
    for (const [name, namespace] of nested.namespaces) namespaces.set(name, namespace);
  }
  return { tools, namespaces };
}
function namespaceLine(namespace, shown = namespace.entries.length) {
  const count = namespace.tools.length === 1 ? "1 tool" : `${namespace.tools.length} tools`;
  const label = shown === namespace.tools.length ? count : shown === 0 ? `${count}, none shown` : `${count}, ${shown} shown`;
  return `- ${namespace.name} (${label})${namespace.description === void 0 ? "" : ` // ${namespace.description}`}`;
}
function cost(text) {
  return Math.round(text.length / CHARACTERS_PER_TOKEN);
}

export { Summary, cost, lookup, namespaceLine, summarize };
