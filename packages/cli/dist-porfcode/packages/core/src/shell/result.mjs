import * as ShellResult from "./result.mjs";
import os__default from 'os';
import { render } from '../session/background-result.mjs';

const missing = "Shell command output is no longer available.";
const unavailable = {
  output: missing,
  cursor: Buffer.byteLength(missing),
  size: Buffer.byteLength(missing),
  truncated: false
};
function output(result) {
  return {
    output: result.capture?.output ?? unavailable.output,
    truncated: result.capture?.truncated ?? false,
    ...result.info.exit !== void 0 ? { exit: result.info.exit } : {},
    ...result.info.signal !== void 0 ? { signal: result.info.signal } : {},
    ...result.info.status === "timeout" ? { timeout: true } : {},
    ...result.capture?.killed !== void 0 ? { killed: result.capture.killed } : {}
  };
}
function interrupted(result) {
  const capture = result.capture;
  const stopping = result.info.status === "running" ? "; it is still being stopped" : "";
  const stopped = `Command interrupted by the user (shell ID: ${result.info.id})${stopping}.`;
  const [output2, notice2] = !capture ? [unavailable.output, stopped] : capture.truncated ? [capture.output, stopped] : capture.output === "(no output)" ? ["", `[no output; output file: ${result.info.file}]

${stopped}`] : [capture.output.replace(/\n$/, ""), `[full output saved to ${result.info.file}]

${stopped}`];
  return { output: output2, notice: notice2, message: output2 ? `${output2}

${notice2}` : notice2 };
}
function notice(output2, timeout) {
  if (output2.killed !== void 0) return output2.killed;
  if (output2.timeout)
    return `Command timed out${timeout ? ` after ${timeout / 1e3} seconds` : ""}. If it needs longer and isn't waiting for input, rerun with a larger timeout.
Exit code: ${exitCode(output2)}`;
  if (output2.signal !== void 0 || output2.exit !== void 0 && output2.exit !== 0)
    return `Exit code: ${exitCode(output2)}`;
}
function exitCode(output2) {
  if (output2.exit !== void 0) return output2.exit;
  const signal = output2.signal === void 0 ? void 0 : os__default.constants.signals[output2.signal];
  return signal === void 0 ? "unknown" : `${128 + signal} (${output2.signal})`;
}
function metadata(output2) {
  return {
    truncated: output2.truncated,
    ...output2.exit !== void 0 ? { exit: output2.exit } : {},
    ...output2.signal !== void 0 ? { signal: output2.signal } : {},
    ...output2.timeout !== void 0 ? { timeout: output2.timeout } : {},
    ...output2.killed !== void 0 ? { killed: true } : {}
  };
}
function notification(input) {
  return {
    text: render(
      `kind="shell" id="${input.jobID ?? input.shellID}" state="${input.state}" command="${input.command}"`,
      input.text
    ),
    metadata: {
      source: "shell",
      shellID: input.shellID,
      ...input.jobID !== void 0 ? { jobID: input.jobID } : {},
      state: input.state,
      ...input.output ? metadata(input.output) : {}
    }
  };
}
function userNotification(result) {
  const captured = output(result);
  const status = result.info.status === "killed" ? "Cancelled" : captured.exit === 0 ? void 0 : notice(captured) ?? "Exit code: unknown";
  const message = notification({
    shellID: result.info.id,
    command: result.info.command,
    state: result.info.status === "killed" ? "cancelled" : "completed",
    text: [captured.output, status].filter((item) => item !== void 0 && item !== "").join("\n\n"),
    output: captured
  });
  return { ...message, text: `The following shell command was executed by the user:
${message.text}` };
}

export { interrupted, metadata, notice, notification, output, unavailable, userNotification };
