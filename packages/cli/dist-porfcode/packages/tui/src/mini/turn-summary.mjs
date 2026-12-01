function turnSummaryCommit(input) {
  return {
    kind: "system",
    text: `${input.agent} · ${input.model} · ${input.duration}`,
    phase: "final",
    source: "system",
    summary: {
      agent: input.agent,
      model: input.model,
      duration: input.duration
    },
    messageID: input.messageID
  };
}

export { turnSummaryCommit };
