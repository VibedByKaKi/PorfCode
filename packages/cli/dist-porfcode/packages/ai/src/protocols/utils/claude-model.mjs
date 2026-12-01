const THINKING_BINDING_BETA = "thinking-binding-controls-2026-08-01";
const claudeVersion = (id) => {
  const match = /(?:^|[./])claude-(?<family>[a-z]+)-(?<major>\d+)(?:[.-](?<minor>\d{1,2}))?(?:$|[-:@])/.exec(
    id.toLowerCase()
  )?.groups;
  if (!match) return void 0;
  return { family: match.family, major: Number(match.major), minor: Number(match.minor ?? 0) };
};
const supportsThinkingBlockBinding = (model) => {
  const override = model.compatibility?.supportsThinkingBlockBinding;
  if (override !== void 0) return override;
  const version = claudeVersion(model.id);
  return version !== void 0 && (version.major > 5 || version.major === 5 && version.minor >= 1);
};

export { THINKING_BINDING_BETA, claudeVersion, supportsThinkingBlockBinding };
