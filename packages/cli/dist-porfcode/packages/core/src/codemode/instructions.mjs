import * as CodeModeInstructions from "./instructions.mjs";
import '../../../codemode/src/codemode/codemode.mjs';
import '../../../codemode/src/codemode/openapi/runtime.mjs';
import '../../../codemode/src/codemode/tool-error.mjs';
import { removed, make as make$1, Key, diffByKey } from '../instructions/index.mjs';
import { summarize, lookup, Summary, namespaceLine, cost } from './catalog.mjs';
import { searchSignature, toolExpression } from '../../../codemode/src/codemode/tool-runtime.mjs';
import { succeed } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { toCodecJson } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const prompt = (hasMoreTools) => `# Code Mode

The tools listed below${hasMoreTools ? ", and `search`," : ""} cannot be called directly: they only work as JavaScript inside the \`execute\` tool. Every other tool you have is a normal tool call: call it directly, never inside \`execute\`.

${hasMoreTools ? `The catalog is partial. Before calling a tool that is not listed below, find it with the global \`search(...)\` function. Do not guess tool names. Each result's \`path\` is the complete call expression: write it out as code, for example \`await tools.ns.tool_name({ ... })\`. Do not use it as a key such as \`tools[path]\`.

- ${searchSignature}` : "The catalog is complete. Do not guess tool names."}

## Code Mode tools (call only inside \`execute\`)`;
const searchNote = `You can also look up tools that aren't listed with the global \`search(...)\` function inside \`execute\`. Before calling a tool that is not listed, find it this way. Do not guess tool names. Each result's \`path\` is the complete call expression: write it out as code, for example \`await tools.ns.tool_name({ ... })\`. Do not use it as a key such as \`tools[path]\`.

- ${searchSignature}`;
const UPDATE_BUDGET = 1e3;
function render(catalog) {
  if (catalog.total === 0)
    return "No Code Mode tools are currently available. Later Code Mode catalog updates may add or remove tools. Do not call `execute` unless there is at least one available Code Mode tool.";
  const tools = catalog.namespaces.flatMap((namespace) => {
    return [namespaceLine(namespace), ...namespace.entries.map((entry) => entry.line)];
  });
  return `${prompt(!complete(catalog))}

${tools.join("\n")}`;
}
function update(previous, current, lookup) {
  const replacement = `The Code Mode tool catalog has changed. This catalog supersedes the previous Code Mode tool catalog.

${render(current)}`;
  if (current.total === 0 || previous.total === 0) return replacement;
  const namespaces = diffByKey(
    previous.namespaces,
    current.namespaces,
    (namespace) => namespace.name,
    (before2, after2) => before2.description !== after2.description
  );
  const restated = [...namespaces.added, ...namespaces.changed.map((change) => change.current)];
  const unchanged = new Set(
    current.namespaces.map((namespace) => namespace.name).filter((name) => !restated.some((item) => item.name === name))
  );
  const kept = (path) => unchanged.has(path.split(".", 1)[0] ?? path);
  const before = new Set(previous.namespaces.flatMap((namespace) => namespace.tools));
  const after = new Set(current.namespaces.flatMap((namespace) => namespace.tools));
  const added = [...after].filter((path) => kept(path) && !before.has(path));
  const removed = [...before].filter((path) => kept(path) && !after.has(path));
  const changed = previous.namespaces.flatMap((namespace) => namespace.entries).filter((entry) => kept(entry.path) && after.has(entry.path)).flatMap((entry) => {
    const listing = lookup(entry.path);
    return listing === void 0 || listing.line === entry.line ? [] : [listing];
  });
  const budget = complete(current) ? Infinity : UPDATE_BUDGET / (restated.length + (added.length > 0 ? 1 : 0) || 1);
  const parts = ["The Code Mode tool catalog has changed."];
  if (restated.length > 0) {
    parts.push(
      [
        "New tools are available:",
        ...restated.map((namespace) => {
          const shown = fit(namespace.tools, lookup, budget);
          return [namespaceLine(namespace, shown.length), ...shown.map((entry) => entry.line)].join(
            "\n"
          );
        })
      ].join("\n")
    );
  }
  if (added.length > 0) {
    const shown = fit(added, lookup, budget);
    const rest = added.length - shown.length;
    parts.push(
      [
        "New tools are available in addition to those previously listed:",
        ...shown.map((entry) => entry.line),
        ...rest === 0 ? [] : [`  - ${rest} more; search for them`]
      ].join("\n")
    );
  }
  if (complete(previous) && !complete(current)) parts.push(searchNote);
  if (changed.length > 0) {
    parts.push(
      ["Changed tool listings supersede the previously listed ones:", ...changed.map((entry) => entry.line)].join("\n")
    );
  }
  if (removed.length > 0) {
    parts.push(
      `The following tools are no longer available and must not be called: ${removed.map(toolExpression).join(", ")}.`
    );
  }
  if (namespaces.removed.length > 0) {
    parts.push(
      `The following tool namespaces are no longer available and must not be used: ${namespaces.removed.map((namespace) => `\`${namespace.name}\``).join(", ")}.`
    );
  }
  if (parts.length === 1) return void 0;
  const delta = parts.join("\n\n");
  if (delta.length < replacement.length) return delta;
  return replacement;
}
function complete(catalog) {
  return catalog.namespaces.every((namespace) => namespace.entries.length === namespace.tools.length);
}
function fit(paths, lookup, budget) {
  const listings = [];
  let total = 0;
  for (const path of paths) {
    const listing = lookup(path);
    if (listing === void 0) continue;
    total += cost(listing.line);
    if (total > budget) break;
    listings.push(listing);
  }
  return listings;
}
const key = Key.make("core/codemode");
const codec = toCodecJson(Summary);
const make = (inventory) => {
  const catalog = inventory === void 0 ? removed : summarize(inventory);
  return make$1({
    key,
    codec,
    read: succeed(catalog),
    render: {
      initial: render,
      // Rendered once, against the inventory that produced `current`, and stored with the update.
      changed: (previous, current) => update(previous, current, inventory === void 0 ? () => void 0 : lookup(inventory)),
      removed: () => "The `execute` tool is no longer available. Permitted tools are now available as direct tool calls."
    }
  });
};

export { make, render, update };
