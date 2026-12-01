import * as SubagentCompletion from "./subagent-completion.mjs";
import { render } from './background-result.mjs';
import { fnUntraced } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const NO_TEXT = "Subagent completed without a text response.";
function text(message) {
  if (message?.type !== "assistant") return NO_TEXT;
  return message.content.filter((part) => part.type === "text").map((part) => part.text).filter((text2) => text2.length > 0).join("\n\n") || NO_TEXT;
}
const clean = (value) => value.replace(/\s+/g, " ").trim();
const truncate = (value, max) => {
  const chars = Array.from(value);
  return chars.length <= max ? value : `${chars.slice(0, max - 1).join("")}…`;
};
const STILL_RUNNING = "\n\nBackground work still running:\n";
function formatBody(body, childSessionID, background) {
  if (!background || background.length === 0) return body;
  return `${body}${STILL_RUNNING}${background.map((item) => line(item, childSessionID)).join("\n")}`;
}
function line(item, owner) {
  const location = item.sessionID !== owner ? `, in ${item.sessionID}` : "";
  if (item.kind === "codemode") return `- Code Mode script (${item.jobID}${location})`;
  if (item.kind === "shell") return `- shell (${item.shellID}${location}): ${clean(item.command)}`;
  if (item.kind === "image") return `- image (${item.model}${location}): ${item.path}`;
  if (item.kind === "video") return `- video (${item.path}${location})`;
  return `- subagent (${item.agent}, sessionID: ${item.childSessionID}): ${clean(item.description)}`;
}
const deliver = fnUntraced(function* (sessions, jobs, input) {
  if (input.status === "running") return;
  const recovery = input.recovery;
  const body = input.status === "completed" ? input.output ?? NO_TEXT : input.status === "error" ? input.error ?? "Subagent failed" : input.output ?? input.error ?? "Subagent cancelled";
  const state = input.status === "completed" && recovery.outstanding?.length ? "running" : input.status;
  const formatted = formatBody(body, recovery.childSessionID, recovery.outstanding);
  yield* sessions.synthetic({
    ...input.notificationID ? { id: input.notificationID } : {},
    sessionID: recovery.parentSessionID,
    description: recovery.description,
    text: render(
      `kind="subagent" sessionID="${recovery.childSessionID}" state="${state}" description="${recovery.description}"`,
      formatted
    ),
    metadata: { source: "subagent", childID: recovery.childSessionID, agent: recovery.agent, state: input.status }
  });
  if (input.notificationID) yield* jobs.completeBackground(input.notificationID);
});

export { NO_TEXT, clean, deliver, formatBody, line, text, truncate };
