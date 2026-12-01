import * as ConfigMarkdown from "./markdown.mjs";
import matter from '../../../../_virtual/index95.mjs';

function parse(content) {
  try {
    return matter(content, {});
  } catch {
    return matter(sanitize(content), {});
  }
}
function parseOption(content) {
  try {
    return parse(content);
  } catch {
    return void 0;
  }
}
function joinLegacyVariant(data) {
  if (typeof data.model !== "string" || data.model.includes("#")) return data;
  if (typeof data.variant !== "string" || !/^[^#]+$/.test(data.variant)) return data;
  return { ...data, model: `${data.model}#${data.variant}` };
}
function sanitize(content) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return content;
  const frontmatter = match[1];
  let flow;
  const result = frontmatter.split(/\r?\n/).flatMap((line) => {
    if (flow) {
      flow = scanFlow(line, flow).state;
      return [line];
    }
    if (line.trim().startsWith("#") || line.trim() === "" || /^\s+/.test(line)) return [line];
    const entry = line.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s*:\s*(.*)$/);
    if (!entry) return [line];
    const value = entry[2].trim();
    if (value === "" || value.startsWith('"') || value.startsWith("'")) return [line];
    if (value.startsWith("[") || value.startsWith("{")) {
      const scan = scanFlow(value, { stack: [], quote: void 0 });
      if (scan.status === "open") flow = scan.state;
      if (scan.status !== "trailing") return [line];
      return [`${entry[1]}: |-`, `  ${value}`];
    }
    if (!value.includes(":") || isValidYaml(line)) return [line];
    return [`${entry[1]}: |-`, `  ${value}`];
  });
  return content.replace(frontmatter, () => result.join("\n"));
}
function isValidYaml(line) {
  try {
    matter(`---
${line}
---`, {});
    return true;
  } catch {
    return false;
  }
}
function scanFlow(text, state) {
  const stack = [...state.stack];
  let quote = state.quote;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quote === '"') {
      if (ch === "\\") {
        i++;
        continue;
      }
      if (ch === '"') quote = void 0;
      continue;
    }
    if (quote === "'") {
      if (ch === "'") {
        if (text[i + 1] === "'") {
          i++;
          continue;
        }
        quote = void 0;
      }
      continue;
    }
    if ((ch === '"' || ch === "'") && (i === 0 || /[\s[{,:]/.test(text[i - 1]))) {
      quote = ch;
      continue;
    }
    if (ch === "#" && (i === 0 || /\s/.test(text[i - 1]))) break;
    if (ch === "[") {
      stack.push("]");
      continue;
    }
    if (ch === "{") {
      stack.push("}");
      continue;
    }
    if (ch === "]" || ch === "}") {
      if (stack.at(-1) !== ch) return { status: "invalid", state: void 0 };
      stack.pop();
      if (stack.length === 0) {
        const rest = text.slice(i + 1).trim();
        if (rest === "" || rest.startsWith("#")) return { status: "closed", state: void 0 };
        return { status: "trailing", state: void 0 };
      }
    }
  }
  return { status: "open", state: { stack, quote } };
}

export { joinLegacyVariant, parse, parseOption, sanitize };
