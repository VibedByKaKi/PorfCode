import * as ClaudeUsage from "./usage.mjs";
function make() {
  const messages = /* @__PURE__ */ new Map();
  let last;
  function update(id, usage) {
    const saved = messages.get(id);
    const counts = saved ?? { input: 0, read: 0, write: 0, output: 0, reasoning: 0 };
    if (!saved) {
      messages.set(id, counts);
      last = id;
    }
    counts.input = Math.max(counts.input, usage.input_tokens ?? 0);
    counts.read = Math.max(counts.read, usage.cache_read_input_tokens ?? 0);
    counts.write = Math.max(counts.write, usage.cache_creation_input_tokens ?? 0);
    counts.output = Math.max(counts.output, usage.output_tokens ?? 0);
    counts.reasoning = Math.max(counts.reasoning, usage.output_tokens_details?.thinking_tokens ?? 0);
  }
  return {
    update,
    result(usage) {
      if (messages.size <= 1) update(last ?? "result", usage);
    },
    snapshot() {
      let output = 0;
      let reasoning = 0;
      for (const counts of messages.values()) {
        output += counts.output;
        reasoning += counts.reasoning;
      }
      const lastCall = last === void 0 ? void 0 : messages.get(last);
      const inputTotal = lastCall ? lastCall.input + lastCall.read + lastCall.write : void 0;
      return {
        inputTokens: {
          total: inputTotal,
          noCache: lastCall?.input,
          cacheRead: lastCall?.read,
          cacheWrite: lastCall?.write
        },
        outputTokens: { total: output, reasoning, text: output - reasoning }
      };
    }
  };
}

export { make };
