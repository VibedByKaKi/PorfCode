import * as SessionTurn from "./session-turn.mjs";
function duration(messages, message, options = {}) {
  if (message.time.completed === void 0) return 0;
  const index = options.index ?? messages.findIndex((item) => item.id === message.id);
  const input = messages[inputIndex(messages, index === -1 ? messages.length : index, options.legacy ?? legacy(messages))];
  return Math.max(0, message.time.completed - (input?.time.created ?? message.time.created));
}
function tokensPerSecond(messages, message, options = {}) {
  const steps = turnSteps(messages, message, options);
  const durations = steps.flatMap(
    (step) => step.time.streamed === void 0 ? [] : [Math.max(0, step.time.streamed - (step.time.firstToken ?? step.time.created))]
  );
  if (steps.length === 0 || durations.length !== steps.length) return;
  const output = steps.reduce((total2, step) => total2 + (step.tokens?.output ?? 0) + (step.tokens?.reasoning ?? 0), 0);
  const total = durations.reduce((sum, value) => sum + value, 0);
  if (output <= 0 || total <= 0) return;
  return output / (total / 1e3);
}
function legacy(messages) {
  return !messages.some((message) => message.type === "idle");
}
function turnSteps(messages, message, options) {
  const index = options.index ?? messages.findIndex((item) => item.id === message.id);
  const end = index === -1 ? messages.length : index + 1;
  const start = inputIndex(messages, end, options.legacy ?? legacy(messages));
  return messages.slice(start + 1, end).filter((item) => item.type === "assistant");
}
function inputIndex(messages, end, legacy2) {
  let input = -1;
  for (let index = end - 1; index >= 0; index--) {
    const message = messages[index];
    if (message.type === "idle") return input;
    if (message.type !== "user" && message.type !== "synthetic") continue;
    if (legacy2) return index;
    input = index;
  }
  return input;
}

export { duration, legacy, tokensPerSecond };
