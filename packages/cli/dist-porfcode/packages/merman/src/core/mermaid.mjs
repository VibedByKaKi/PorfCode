import { decodeHTMLStrict } from '../../../../node_modules/.bun/entities@7.0.1/node_modules/entities/dist/esm/decode.mjs';

function* numberedMermaidLines(content) {
  const lines = content.split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    yield { lineNumber: index + 1, text: lines[index].trim() };
  }
}
function* meaningfulNumberedMermaidLines(content) {
  for (const line of numberedMermaidLines(content)) {
    if (line.text && !line.text.startsWith("%%")) yield line;
  }
}
function firstMeaningfulMermaidLine(content) {
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line && !line.startsWith("%%")) return line;
  }
  return void 0;
}
function stripMermaidQuotes(value) {
  const trimmed = value.trim();
  if (trimmed.startsWith('"') && trimmed.endsWith('"') || trimmed.startsWith("'") && trimmed.endsWith("'")) {
    return decodeMermaidText(trimmed.slice(1, -1));
  }
  return decodeMermaidText(trimmed);
}
function decodeMermaidText(value) {
  return decodeHTMLStrict(value);
}

export { decodeMermaidText, firstMeaningfulMermaidLine, meaningfulNumberedMermaidLines, numberedMermaidLines, stripMermaidQuotes };
