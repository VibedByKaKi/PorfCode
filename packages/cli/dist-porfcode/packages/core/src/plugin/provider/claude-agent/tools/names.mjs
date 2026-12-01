import * as ToolNames from "./names.mjs";
import { createHash } from 'node:crypto';

const PREFIX = "mcp__opencode__";
function short(name) {
  const limit = 64 - PREFIX.length;
  if (name.length <= limit && /^[a-zA-Z0-9_-]+$/.test(name)) return name;
  const hash = createHash("sha256").update(name).digest("hex").slice(0, 10);
  return name.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, limit - 11) + "_" + hash;
}
function original(name, tools) {
  return tools.find((tool) => PREFIX + short(tool.name) === name)?.name;
}
const DESCRIPTION_LIMIT = 2048;
function description(tool) {
  const text = tool.description ?? "";
  if (tool.name !== "subagent" || text.length <= DESCRIPTION_LIMIT) return text.slice(0, DESCRIPTION_LIMIT);
  const agents = text.indexOf("Available subagents:");
  if (agents === -1) return text.slice(0, DESCRIPTION_LIMIT);
  return (text.slice(agents) + "\n\n" + text.slice(0, agents)).slice(0, DESCRIPTION_LIMIT);
}

export { PREFIX, description, original, short };
