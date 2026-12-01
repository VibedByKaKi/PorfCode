import { AutocompletePrompt as nD } from '../../../../node_modules/.bun/@clack_core@1.0.0-alpha.1/node_modules/@clack/core/dist/index.mjs';
import { S_BAR as o, symbol as E, S_RADIO_ACTIVE as P, S_RADIO_INACTIVE as L, S_BAR_END as f } from '../../../../node_modules/.bun/@clack_prompts@1.0.0-alpha.1/node_modules/@clack/prompts/dist/index.mjs';
import color from '../../../../_virtual/picocolors.mjs';

async function selectIntegration(choices, kind = "integration") {
  const result = await new nD({
    options: choices,
    filter: (search, choice) => [choice.label, choice.value, choice.category].some((value) => value.toLowerCase().includes(search.toLowerCase())),
    validate: (value) => value ? void 0 : `Select an ${kind}`,
    render() {
      const title = `${color.gray(o)}
${E(this.state)}  Select ${kind}`;
      if (this.state === "submit") {
        const choice = choices.find((item) => item.value === this.value);
        return `${title}
${color.gray(o)}  ${color.dim(choice?.label ?? "")}`;
      }
      if (this.state === "cancel")
        return `${title}
${color.gray(o)}  ${color.strikethrough(color.dim(this.userInput))}`;
      const maxItems = Math.min(8, Math.max(2, (process.stdout.rows ?? 24) - 14 - Number(this.state === "error")));
      const compact = (process.stdout.rows ?? 24) < 18;
      const start = Math.min(
        Math.max(0, this.cursor - Math.min(2, maxItems - 1)),
        Math.max(0, this.filteredOptions.length - maxItems)
      );
      const visible = this.filteredOptions.slice(start, start + maxItems);
      const rows = visible.flatMap((choice, index) => [
        ...index === 0 || visible[index - 1].category !== choice.category ? [...compact ? [] : [`${color.cyan(o)}  `], `${color.cyan(o)}  ${color.bold(choice.category)}`] : [],
        `${color.cyan(o)}  ${start + index === this.cursor ? color.green(P) : color.dim(L)} ${start + index === this.cursor ? choice.label : color.dim(choice.label)}${choice.connected ? ` ${color.green("✓")}` : ""}${choice.hint ? ` ${color.dim(`(${choice.hint})`)}` : ""}`
      ]);
      return [
        title,
        `${color.cyan(o)}  ${color.dim("Search:")} ${this.isNavigating ? color.dim(this.userInput) : this.userInputWithCursor}`,
        ...visible.length === 0 && this.userInput ? [`${color.cyan(o)}  ${color.yellow(`No ${kind}s found`)}`] : [],
        ...this.state === "error" && visible.length > 0 ? [`${color.yellow(o)}  ${color.yellow(this.error)}`] : [],
        ...start > 0 ? [`${color.cyan(o)}  ${color.dim("…")}`] : [],
        ...rows,
        ...start + maxItems < this.filteredOptions.length ? [`${color.cyan(o)}  ${color.dim("…")}`] : [],
        `${color.cyan(o)}  ${color.dim(
          (process.stdout.columns ?? 80) < 50 ? "↑/↓ navigate • Enter select" : "↑/↓ to select • Enter: confirm • Type: to search"
        )}`,
        color.cyan(f)
      ].join("\n");
    }
  }).prompt();
  if (typeof result === "string" || typeof result === "symbol") return result;
  throw new Error(`No ${kind} selected`);
}

export { selectIntegration };
