import * as ClaudeAgentError from "./claude-agent-error.mjs";
class Failure extends Error {
  constructor(message, limited) {
    super(message);
    this.limited = limited;
  }
}
function make() {
  let code;
  let rejected;
  return (message) => {
    if (message.type === "rate_limit_event") {
      rejected = message.rate_limit_info.status === "rejected" ? message.rate_limit_info : void 0;
    }
    if (message.type === "assistant" && message.parent_tool_use_id === null && message.error) code = message.error;
    if (message.type !== "result") return;
    const status = message.subtype === "success" ? message.api_error_status ?? void 0 : void 0;
    const httpError = status !== void 0 && status >= 400;
    if (message.subtype === "success" && !message.is_error && !httpError) return;
    const result = (message.subtype === "success" ? message.result : message.errors.join("\n")).replaceAll(
      "Please run /login",
      "Run `claude auth login` in a terminal"
    );
    const failure = status !== void 0 && status >= 500 ? (status === 529 ? "Anthropic is overloaded (529)." : `Anthropic returned HTTP ${status}.`) + " Claude Code exhausted its retries. Try again shortly." : result;
    const limited = code === "rate_limit" || rejected !== void 0 && status === 429;
    const window = rejected?.rateLimitType?.replaceAll("_", " ");
    const limit = limited && !failure ? `Claude Code subscription limit reached${window ? ` (${window})` : ""}.` : failure;
    const reset = limited && rejected?.resetsAt ? ` Resets at ${new Date(rejected.resetsAt * 1e3).toISOString()}.` : "";
    const text = limit + reset;
    if (text) return new Failure(text, limited);
    if (status) return new Failure(`Claude Code could not finish its reply (HTTP ${status})`, limited);
    return new Failure("Claude Code could not finish its reply", limited);
  };
}

export { Failure, make };
