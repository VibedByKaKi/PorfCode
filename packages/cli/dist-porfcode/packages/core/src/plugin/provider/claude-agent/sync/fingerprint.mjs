import * as Fingerprint from "./fingerprint.mjs";
import { createHash } from 'node:crypto';

function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const object = value;
    const fields = [];
    for (const key of Object.keys(object).sort()) {
      if (object[key] !== void 0) fields.push(`${JSON.stringify(key)}:${canonical(object[key])}`);
    }
    return `{${fields.join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}
function hash(value) {
  return createHash("sha256").update(canonical(value)).digest("hex");
}
function visible(message) {
  const parts = [];
  let text = "";
  for (const part of message.content) {
    if (part.type === "reasoning") continue;
    if (part.type === "text") {
      text += part.text;
      continue;
    }
    if (text) parts.push({ type: "text", text });
    text = "";
    if (part.type === "file") {
      const data = part.data instanceof URL ? part.data.href : typeof part.data === "string" ? part.data : Buffer.from(part.data).toString("base64");
      parts.push({ type: part.type, mediaType: part.mediaType, data });
      continue;
    }
    if (part.type === "tool-call") {
      parts.push({ type: part.type, id: part.toolCallId, name: part.toolName, input: part.input });
      continue;
    }
    if (part.type === "tool-result") {
      const output = { ...part.output };
      if ("providerOptions" in output) delete output.providerOptions;
      if (output.type === "content") {
        output.value = output.value.map((part2) => {
          const item = { ...part2 };
          delete item.providerOptions;
          return item;
        });
      }
      parts.push({ type: part.type, id: part.toolCallId, name: part.toolName, output });
    }
  }
  if (text) parts.push({ type: "text", text });
  return parts;
}
function isToolMedia(message) {
  return message.role === "user" && message.content.length > 1 && message.content[0]?.type === "text" && message.content[0].text === "Attached media from tool result:" && message.content.slice(1).every((part) => part.type === "file");
}
function groups(prompt, prefix = []) {
  const groups2 = [];
  let i = 0;
  while (i < prompt.length) {
    const message = prompt[i];
    const start = i;
    i++;
    if (message.role === "system") continue;
    const parts = visible(message);
    if (parts.length === 0) continue;
    const members = [hash(parts)];
    if (message.role === "user") {
      while (i < prompt.length) {
        const checkpoint = prefix[groups2.length];
        if (checkpoint && hash({ role: message.role, members: members.toSorted() }) === checkpoint.hash) break;
        const next = prompt[i];
        if (next.role !== "user") break;
        members.push(hash(visible(next)));
        i++;
      }
      members.sort();
    }
    if (message.role === "tool") {
      const next = prompt[i];
      if (next && next.role === "user" && isToolMedia(next)) {
        members.push(hash(visible(next)));
        i++;
      }
    }
    groups2.push({ hash: hash({ role: message.role, members }), role: message.role, start, end: i });
  }
  return groups2;
}

export { groups, isToolMedia };
