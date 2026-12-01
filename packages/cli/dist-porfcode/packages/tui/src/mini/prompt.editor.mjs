import { realignPromptMentions } from '../prompt/mention.mjs';
import { parseSlashHead } from '../prompt/parse.mjs';

function resolveEditorSlashValue(text) {
  const head = parseSlashHead(text);
  if (!head || head.name.toLowerCase() !== "editor") {
    return text;
  }
  return head.arguments;
}
function realignEditorPromptParts(content, parts, widthMethod) {
  const matches = realignPromptMentions(
    content,
    parts.map((part) => {
      if (part.type !== "file" && part.type !== "agent" && part.type !== "skill") return;
      return promptPartMention(part);
    }),
    widthMethod
  );
  return parts.flatMap((part, index) => {
    if (part.type !== "file" && part.type !== "agent" && part.type !== "skill") return [part];
    const mention = promptPartMention(part);
    if (!mention?.text) return [part];
    const match = matches[index];
    return match ? [updatePromptPart(part, match.start, match.end, match.text)] : [];
  });
}
function promptPartMention(part) {
  const source = part.type === "file" ? part.source?.text : part.source;
  if (!source) return;
  return { start: source.start, end: source.end, text: source.value };
}
function updatePromptPart(part, start, end, text) {
  if (part.type === "agent" || part.type === "skill") {
    return {
      ...part,
      source: {
        start,
        end,
        value: text
      }
    };
  }
  if (!part.source?.text) {
    return part;
  }
  return {
    ...part,
    source: {
      ...part.source,
      text: {
        ...part.source.text,
        start,
        end,
        value: text
      }
    }
  };
}

export { realignEditorPromptParts, resolveEditorSlashValue };
