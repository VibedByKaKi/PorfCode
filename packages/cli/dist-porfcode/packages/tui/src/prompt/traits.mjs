function computePromptTraits(input) {
  const capture = input.mode === "normal" ? input.autocompleteVisible ? ["escape", "navigate", "submit", "tab"] : ["tab"] : void 0;
  return {
    capture,
    status: input.mode === "shell" ? "SHELL" : void 0,
    owner: "opencode",
    role: "prompt"
  };
}

export { computePromptTraits };
