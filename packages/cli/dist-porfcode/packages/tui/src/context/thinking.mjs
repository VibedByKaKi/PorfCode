const MODES = ["show", "hide"];
function reasoningSummary(text) {
  const content = text.trim();
  const match = content.match(/^\*\*([^*\n]+)\*\*(?:\r?\n\r?\n|$)/);
  if (!match) return { title: null, body: content };
  return { title: match[1].trim(), body: content.slice(match[0].length).trimEnd() };
}
function nextThinkingMode(current) {
  const idx = MODES.indexOf(current);
  return MODES[(idx + 1) % MODES.length] ?? "show";
}

export { nextThinkingMode, reasoningSummary };
