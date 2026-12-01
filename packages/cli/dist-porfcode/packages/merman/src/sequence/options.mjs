const DEFAULT_MIN_PARTICIPANT_GAP = 18;
const DEFAULT_FRAGMENT_BORDER_STYLE = "rounded";
function normalizeSequenceMinParticipantGap(value) {
  return value === void 0 || !Number.isFinite(value) ? DEFAULT_MIN_PARTICIPANT_GAP : Math.max(1, Math.floor(value));
}

export { DEFAULT_FRAGMENT_BORDER_STYLE, DEFAULT_MIN_PARTICIPANT_GAP, normalizeSequenceMinParticipantGap };
