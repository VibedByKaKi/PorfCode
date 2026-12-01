import * as ClaudeSystemPrompt from "./system-prompt.mjs";
const AGENT_OPTION = "claudeCodeAgent";
const INSTRUCTIONS_OPTION = "claudeCodeInstructions";
const primary = {
  type: "preset",
  preset: "claude_code",
  // Agent changes must take effect when a process resumes the same native session.
  snapshot: false,
  append: "<runtime_info>You are running in OpenCode through the Claude Code harness. Mention this only when asked.</runtime_info>"
};
function make(role, instructions) {
  const blocks = [primary.append];
  if (role) blocks.push("# Agent role (from OpenCode)\n" + role);
  if (instructions) blocks.push(instructions);
  return { ...primary, append: blocks.join("\n\n") };
}
function utility(prompt) {
  const blocks = prompt.filter((message) => message.role === "system").map((message) => message.content);
  return blocks.join("\n\n") || "You are a text generation helper. Return only the requested output.";
}

export { AGENT_OPTION, INSTRUCTIONS_OPTION, make, utility };
