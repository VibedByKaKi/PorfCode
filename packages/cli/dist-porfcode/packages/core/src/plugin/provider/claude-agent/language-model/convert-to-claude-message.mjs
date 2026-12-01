import * as ConvertToClaudeMessage from "./convert-to-claude-message.mjs";
import { isToolMedia } from '../sync/fingerprint.mjs';

function content(prompt) {
  const blocks = [];
  const history = prompt.some((message) => message.role === "assistant" || message.role === "tool");
  for (const message of prompt) {
    if (message.role === "system") continue;
    const role = isToolMedia(message) ? "tool" : message.role;
    if (history) blocks.push({ type: "text", text: `<${role}>` });
    for (const part of message.content) {
      if (part.type === "text") {
        blocks.push({ type: "text", text: part.text });
        continue;
      }
      if (part.type === "file") {
        const block = history ? past(file(part)) : file(part);
        if (block.type === "image" && part.filename)
          blocks.push({ type: "text", text: `Attached image: ${part.filename}` });
        blocks.push(block.type === "document" && part.filename ? { ...block, title: part.filename } : block);
        continue;
      }
      if (part.type === "tool-call") {
        const call = JSON.stringify({ id: part.toolCallId, name: part.toolName, input: part.input });
        blocks.push({ type: "text", text: `<tool-call>
${call}
</tool-call>` });
        continue;
      }
      if (part.type === "tool-result") {
        const result = JSON.stringify({ id: part.toolCallId, name: part.toolName, output: part.output });
        blocks.push({ type: "text", text: `<tool-result>
${result}
</tool-result>` });
      }
    }
    if (history) blocks.push({ type: "text", text: `</${role}>` });
  }
  return blocks;
}
function file(part) {
  const type = part.mediaType;
  if (type === "application/pdf") {
    if (part.data instanceof URL) return { type: "document", source: { type: "url", url: part.data.href } };
    return { type: "document", source: { type: "base64", media_type: type, data: base64(part.data) } };
  }
  if (type === "image/png" || type === "image/jpeg" || type === "image/gif" || type === "image/webp") {
    if (part.data instanceof URL) return { type: "image", source: { type: "url", url: part.data.href } };
    return { type: "image", source: { type: "base64", media_type: type, data: base64(part.data) } };
  }
  const name = part.filename ? `${part.filename} (${type})` : type;
  return { type: "text", text: `[${name} was left out: Claude Code cannot read this file type.]` };
}
function past(block) {
  if (block.type !== "image") return block;
  return { type: "document", source: { type: "content", content: [block] } };
}
function base64(data) {
  if (typeof data === "string") return data;
  return Buffer.from(data).toString("base64");
}

export { content };
