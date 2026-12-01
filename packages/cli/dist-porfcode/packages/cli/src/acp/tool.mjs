import { isAbsolute, resolve } from 'node:path';
import { readDisplayText } from '../../../tui/src/mini/tool.mjs';
import { parse } from '../../../util/src/patch.mjs';
import { isSuccess } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Result.mjs';

function toToolKind(toolName) {
  switch (canonicalName(toolName)) {
    case "shell":
      return "execute";
    case "webfetch":
      return "fetch";
    case "edit":
    case "patch":
    case "write":
      return "edit";
    case "grep":
    case "glob":
    case "context":
    case "context7_resolve_library_id":
    case "context7_get_library_docs":
      return "search";
    case "read":
      return "read";
    case "subagent":
      return "think";
    default:
      return "other";
  }
}
function toLocations(toolName, input, cwd) {
  switch (canonicalName(toolName)) {
    case "shell":
      return locationFrom(cwd, stringValue(input.workdir) ?? stringValue(input.cwd) ?? cwd);
    case "read":
    case "edit":
    case "write":
      return locationFrom(cwd, filePath(input));
    case "patch":
      return locationFrom(
        cwd,
        ...patchHunks(input).flatMap((hunk) => [hunk.path, hunk.type === "update" ? hunk.movePath : void 0])
      );
    case "external_directory":
      return locationFrom(cwd, input.filepath);
    case "grep":
    case "glob":
    case "context":
    case "context7_resolve_library_id":
    case "context7_get_library_docs":
      return locationFrom(cwd, input.path);
    default:
      return [];
  }
}
function pendingToolCall(input) {
  return {
    toolCallId: input.toolCallId,
    name: input.toolName,
    title: toolTitle(input.toolName, input.state.input, input.state.title),
    kind: toToolKind(input.toolName),
    status: "pending",
    locations: toLocations(input.toolName, input.state.input, input.cwd),
    rawInput: rawInput(input.toolName, input.state.input, input.cwd)
  };
}
function runningToolUpdate(input) {
  return {
    toolCallId: input.toolCallId,
    status: "in_progress",
    kind: toToolKind(input.toolName),
    title: toolTitle(input.toolName, input.state.input),
    locations: toLocations(input.toolName, input.state.input, input.cwd),
    rawInput: rawInput(input.toolName, input.state.input, input.cwd)
  };
}
function completedToolUpdate(input) {
  const normalized = toolContent(input.content);
  const firstText = input.content.find((part) => part.type === "text");
  const read = canonicalName(input.toolName) === "read" && firstText ? readDisplayText(firstText.text) : void 0;
  const images = normalized.filter((part) => part.type === "content" && part.content.type === "image");
  const primary = read === void 0 ? normalized.filter((part) => !images.includes(part)) : [{ type: "content", content: { type: "text", text: read } }];
  return {
    toolCallId: input.toolCallId,
    status: "completed",
    locations: toLocations(input.toolName, input.input, input.cwd),
    content: [...primary, ...images],
    rawOutput: {
      ...input.metadata === void 0 ? {} : { metadata: input.metadata }
    }
  };
}
function errorToolUpdate(input) {
  return {
    toolCallId: input.toolCallId,
    status: "failed",
    kind: toToolKind(input.toolName),
    title: toolTitle(input.toolName, input.input),
    locations: toLocations(input.toolName, input.input, input.cwd),
    rawInput: rawInput(input.toolName, input.input, input.cwd),
    content: [...toolContent(input.content ?? []), { type: "content", content: { type: "text", text: input.error } }],
    rawOutput: {
      ...input.metadata === void 0 ? {} : { metadata: input.metadata },
      error: input.error
    }
  };
}
function toolContent(content) {
  return content.flatMap((part) => {
    if (part.type === "text") return [{ type: "content", content: { type: "text", text: part.text } }];
    const match = /^data:([^;,]+)(?:;[^,]*)*;base64,(.*)$/.exec(part.uri);
    if (!match?.[1]?.startsWith("image/") || match[2] === void 0) return [];
    return [{ type: "content", content: { type: "image", mimeType: match[1], data: match[2] } }];
  });
}
function toolTitle(toolName, input, fallback) {
  if (isShell(toolName)) return stringValue(input.command) ?? stringValue(input.cmd) ?? fallback ?? toolName;
  return fallback || toolName;
}
function rawInput(toolName, input, cwd) {
  if (!isShell(toolName) || input.cwd || input.workdir) return input;
  return { ...input, cwd };
}
function isShell(toolName) {
  return canonicalName(toolName) === "shell";
}
function locationFrom(cwd, ...values) {
  return Array.from(
    new Set(values.flatMap((value) => typeof value === "string" && value ? [absolutePath(value, cwd)] : [])),
    (path) => ({ path })
  );
}
const V1Aliases = /* @__PURE__ */ new Map([
  ["bash", "shell"],
  ["task", "subagent"],
  ["apply_patch", "patch"]
]);
function canonicalName(toolName) {
  const name = toolName.toLocaleLowerCase();
  return V1Aliases.get(name) ?? name;
}
function filePath(input) {
  return stringValue(input.path) ?? stringValue(input.filePath);
}
function patchHunks(input) {
  const patchText = stringValue(input.patchText);
  if (!patchText) return [];
  const parsed = parse(patchText);
  return isSuccess(parsed) ? parsed.success : [];
}
function absolutePath(path, cwd) {
  return isAbsolute(path) ? path : resolve(cwd, path);
}
function stringValue(value) {
  return typeof value === "string" ? value : void 0;
}

export { absolutePath, canonicalName, completedToolUpdate, errorToolUpdate, filePath, patchHunks, pendingToolCall, runningToolUpdate, stringValue, toLocations };
