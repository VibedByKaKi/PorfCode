import { takeWidth } from '../util/locale.mjs';
import { stringWidth } from '../util/string-width.node.mjs';

function footerStatuslinePolicy(input) {
  const group = (id, text, tone = "muted") => ({ id, parts: [{ text, tone }] });
  const action = (id, value, expanded = false) => ({
    id,
    parts: [
      { text: value.key, tone: "text" },
      { text: ` ${expanded ? value.expanded ?? value.label : value.label}`, tone: "muted" }
    ]
  });
  const identity = (cells) => {
    const name = input.model.name;
    const ellipsis = input.mono ? "..." : "…";
    const text = stringWidth(name) > cells + stringWidth(ellipsis) ? takeWidth(name, cells).trimEnd() + ellipsis : name;
    return group("model", text + (input.model.variant ? ` [${input.model.variant}]` : ""), "text");
  };
  const selected = /* @__PURE__ */ new Map();
  if (input.spinner) selected.set("spinner", group("spinner", input.spinner, "text"));
  if (input.status?.text) selected.set("status", group("status", input.status.text, "status"));
  if (input.escape) selected.set("escape", action("escape", input.escape));
  const place = () => {
    const order = [
      "spinner",
      "status",
      "escape",
      "queued",
      "subagents",
      "agent",
      "model",
      "context",
      "provider",
      "cost",
      "menu"
    ];
    const groups = order.flatMap((id) => selected.get(id) ?? []);
    const separator = input.mono ? " - " : " · ";
    return {
      groups,
      text: groups.map(
        (item, index) => (index === 0 ? "" : groups[index - 1].id === "spinner" ? " " : separator) + item.parts.map((part) => part.text).join("")
      ).join("")
    };
  };
  let layout = place();
  if (stringWidth(layout.text) > input.width || layout.text.includes("\n")) return layout;
  const stages = [
    ...input.work.map((item) => action(item.id, item)),
    ...input.model ? [identity(8)] : [],
    ...input.agent ? [group("agent", input.agent, "agent")] : [],
    ...input.context ? [group("context", input.context.compact)] : [],
    ...input.model ? [identity(24)] : [],
    ...input.context ? [group("context", input.context.full)] : [],
    ...input.cost ? [group("cost", input.cost)] : [],
    ...input.provider ? [group("provider", input.provider)] : [],
    ...input.menu ? [action("menu", input.menu)] : [],
    ...input.model ? [identity(Infinity)] : [],
    ...input.work.filter((item) => item.expanded).map((item) => action(item.id, item, true)),
    ...input.status?.expanded ? [group("status", input.status.expanded, "status")] : []
  ];
  for (const stage of stages) {
    selected.set(stage.id, stage);
    const next = place();
    if (stringWidth(next.text) > input.width || next.text.includes("\n")) break;
    layout = next;
  }
  return layout;
}

export { footerStatuslinePolicy };
