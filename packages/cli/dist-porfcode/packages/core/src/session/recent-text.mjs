import * as SessionRecentText from "./recent-text.mjs";
const TOOL_OUTPUT_MAX_CHARS = 1250;
const kept = (message) => typeof message.metadata?.recent === "string" ? message.metadata.recent : "";
const messageToText = (message) => {
  switch (message.type) {
    // Earlier summaries and instruction updates are handled outside the recent part.
    case "compaction":
    case "system":
      return "";
    case "user": {
      const skills = message.skills?.flatMap(
        (skill) => skill.text === void 0 ? [] : [`[Skill activated: ${skill.name}]
${skill.text}`]
      ) ?? [];
      const files = message.files?.map((file) => {
        const name = file.name ?? (file.source.type === "uri" ? file.source.uri : "inline attachment");
        return `[Attached ${file.mime}: ${name}]`;
      }) ?? [];
      return [...skills, `[User]: ${message.text}`, ...files].join("\n");
    }
    case "location-switched":
      return `[User]: The working directory has been changed to ${message.location.directory}.`;
    case "assistant":
      return message.content.flatMap((part) => {
        if (part.type === "text") return [`[Assistant]: ${part.text}`];
        if (part.type === "reasoning") return [];
        const input = typeof part.state.input === "string" ? part.state.input : JSON.stringify(part.state.input);
        const call = `[Assistant tool call]: ${part.name}(${input})`;
        if (part.state.status === "completed") {
          return [call, `[Tool result]: ${truncateToolOutput(serializeToolContent(part.state.content))}`];
        }
        if (part.state.status === "error") return [call, `[Tool error]: ${part.state.error.message}`];
        return [call];
      }).join("\n");
    case "synthetic":
      return `[Synthetic context]: ${message.text}`;
    case "skill":
      return `[Skill activated: ${message.name}]
${message.text}`;
    case "shell":
      if (message.metadata?.background === true) return "";
      return `[Shell]: ${message.command}
${truncateToolOutput(message.output?.output ?? "")}`;
    default:
      return "";
  }
};
const truncateToolOutput = (value) => {
  if (value.length <= TOOL_OUTPUT_MAX_CHARS) return value;
  let end = 0;
  let kept2 = 0;
  for (const char of value) {
    if (kept2 === TOOL_OUTPUT_MAX_CHARS) break;
    end += char.length;
    kept2++;
  }
  if (end === value.length) return value;
  return `${value.slice(0, end)}
[truncated]`;
};
const serializeToolContent = (content) => content.map((item) => {
  if (item.type === "text") return item.text;
  return `[Attached ${item.mime}${item.name === void 0 ? "" : `: ${item.name}`}]`;
}).join("\n");

export { kept, messageToText, serializeToolContent, truncateToolOutput };
