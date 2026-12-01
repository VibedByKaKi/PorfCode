import { isRecord } from './record.mjs';

function canonicalToolName(name) {
  if (name === "bash") return "shell";
  if (name === "task") return "subagent";
  if (name === "apply_patch") return "patch";
  return name;
}
function finiteNumber(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return;
  return value;
}
function primitiveInputSummary(input, omit = []) {
  const entries = Object.entries(input).filter(([key, value]) => {
    if (omit.includes(key)) return false;
    return typeof value === "string" || typeof value === "number" || typeof value === "boolean";
  });
  if (entries.length === 0) return "";
  return `[${entries.map(([key, value]) => `${key}=${String(value)}`).join(", ")}]`;
}
function executeCalls(value) {
  if (!Array.isArray(value)) return [];
  return value.flatMap((call) => {
    if (!isRecord(call)) return [];
    const tool = call.tool;
    const status = call.status;
    if (typeof tool !== "string" || status !== "running" && status !== "completed" && status !== "error") return [];
    return [{ tool, status, input: isRecord(call.input) ? call.input : void 0 }];
  });
}
function executeCallSummary(call) {
  const args = primitiveInputSummary(call.input ?? {}).replace(/\s+/g, " ");
  return `${call.tool}${args ? ` ${args}` : ""}`;
}
function webSearchProviderName(provider) {
  if (typeof provider !== "string" || !provider) return "";
  if (provider === "opencode") return "OpenCode";
  return `${provider[0].toUpperCase()}${provider.slice(1)}`;
}
function webSearchProviderLabel(provider) {
  const name = webSearchProviderName(provider);
  return name ? `Web Search via ${name}` : "Web Search";
}
function toolDisplayMetadata(state) {
  if (!state || typeof state !== "object" || Array.isArray(state)) return {};
  if (!("status" in state) || state.status === "streaming") return {};
  if (!("metadata" in state) || !state.metadata || typeof state.metadata !== "object") return {};
  if (Array.isArray(state.metadata)) return {};
  return state.metadata;
}
function toolDisplayContent(state) {
  if (state.status === "streaming" || state.status === "running") return [];
  return state.content ?? [];
}

export { canonicalToolName, executeCallSummary, executeCalls, finiteNumber, primitiveInputSummary, toolDisplayContent, toolDisplayMetadata, webSearchProviderLabel, webSearchProviderName };
