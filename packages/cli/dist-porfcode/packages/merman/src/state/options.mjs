const DEFAULT_STATE_DIAGRAM_MIN_STATE_GAP = 5;
const DEFAULT_STATE_BORDER_STYLE = "rounded";
const DEFAULT_STATE_ARROW_HEAD_STYLE = "filled";
function normalizeStateMinStateGap(value) {
  if (value === void 0 || !Number.isFinite(value)) return DEFAULT_STATE_DIAGRAM_MIN_STATE_GAP;
  return Math.max(1, Math.trunc(value));
}

export { DEFAULT_STATE_ARROW_HEAD_STYLE, DEFAULT_STATE_BORDER_STYLE, DEFAULT_STATE_DIAGRAM_MIN_STATE_GAP, normalizeStateMinStateGap };
