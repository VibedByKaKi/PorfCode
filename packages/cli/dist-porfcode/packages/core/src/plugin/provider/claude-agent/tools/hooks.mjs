import * as ToolHooks from "./hooks.mjs";
function make(pending) {
  const before = async (input) => {
    if (input.hook_event_name === "PreToolUse") pending.before(input.tool_use_id, input.tool_name);
    return {};
  };
  const after = async (input) => {
    if (input.hook_event_name !== "PostToolUse") return {};
    const replacement = pending.after(input.tool_use_id);
    if (!replacement) return {};
    return { hookSpecificOutput: { hookEventName: "PostToolUse", updatedMCPToolOutput: replacement } };
  };
  return {
    PreToolUse: [{ hooks: [before] }],
    PostToolUse: [{ hooks: [after] }]
  };
}

export { make };
