import * as ToolResult from "./result.mjs";
import { ID } from '../../../../../../schema/src/provider.mjs';
import { content } from '../language-model/convert-to-claude-message.mjs';
import { groups } from '../sync/fingerprint.mjs';

function convert(output, files = [], failed = false) {
  const parts = [];
  switch (output.type) {
    case "text":
    case "error-text":
      parts.push({ type: "text", text: output.value });
      break;
    case "json":
    case "error-json":
      parts.push({ type: "text", text: JSON.stringify(output.value) });
      break;
    case "execution-denied":
      parts.push({ type: "text", text: output.reason ?? "Tool execution was denied by the user." });
      break;
    case "content":
      for (const part of output.value) {
        if (part.type === "text") {
          parts.push({ type: "text", text: part.text });
          continue;
        }
        if (part.type === "image-data" || part.type === "file-data") {
          parts.push({ ...part, type: "file" });
          continue;
        }
        if (part.type === "image-url") {
          parts.push({ type: "file", mediaType: "image/png", data: new URL(part.url) });
          continue;
        }
        throw new Error(`Claude Code does not support ${part.type} tool output`);
      }
      break;
  }
  parts.push(...files);
  const content$1 = content([{ role: "user", content: parts }]);
  const isError = failed || output.type === "error-text" || output.type === "error-json" || output.type === "execution-denied";
  const mcp = { content: [], isError };
  let replace = false;
  for (const block of content$1) {
    if (block.type === "text") {
      mcp.content.push({ type: "text", text: block.text });
      continue;
    }
    if (block.type === "image" && block.source.type === "base64") {
      mcp.content.push({ type: "image", mimeType: block.source.media_type, data: block.source.data });
      continue;
    }
    replace = true;
    mcp.content.push({ type: "text", text: "Attached document or image follows." });
  }
  return { mcp, replacement: replace ? content$1 : void 0 };
}
function collect(prompt, start) {
  const results = /* @__PURE__ */ new Map();
  let end = start;
  let aborted = false;
  for (const group of groups(prompt.slice(start))) {
    if (group.role !== "tool") break;
    const messages = prompt.slice(start + group.start, start + group.end);
    const tools = [];
    const files = [];
    for (const message of messages) {
      if (message.role === "tool") {
        for (const part of message.content) {
          if (part.type === "tool-result") tools.push(part);
        }
      }
      if (message.role === "user") {
        for (const part of message.content) {
          if (part.type === "file") files.push(part);
        }
      }
    }
    for (let i = 0; i < tools.length; i++) {
      const tool = tools[i];
      const flags = tool.providerOptions?.[ID.claudeAgent];
      if (flags?.toolAborted === true) aborted = true;
      const isLast = i === tools.length - 1;
      results.set(tool.toolCallId, convert(tool.output, isLast ? files : [], flags?.toolError === true));
    }
    end = start + group.end;
  }
  return { results, end, aborted };
}

export { collect, convert };
