import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { rgba, createColorRampTheme, numberedStyleKeys, DIAGRAM_FADE_STEPS } from '../core/color/style.mjs';

const SEQUENCE_FADE_STEPS = DIAGRAM_FADE_STEPS;
const LIFELINE_RAMP_STYLES = [
  "lifelineRamp1",
  "lifelineRamp2",
  "lifelineRamp3"
];
const DEFAULT_THEME_RGB = {
  participant: [228, 239, 232],
  lifeline: [111, 138, 126],
  group: [76, 99, 89],
  request: [134, 225, 200],
  response: [230, 177, 126],
  fragment: [154, 184, 169],
  fragmentLabelBg: [28, 43, 36],
  noteFg: [215, 229, 221],
  noteBg: [36, 56, 47]
};
function resolveSequenceStyleColors(colors = {}) {
  const participant = colors.participant ?? rgba(DEFAULT_THEME_RGB.participant);
  const lifeline = colors.lifeline ?? rgba(DEFAULT_THEME_RGB.lifeline);
  const request = colors.request ?? rgba(DEFAULT_THEME_RGB.request);
  const response = colors.response ?? rgba(DEFAULT_THEME_RGB.response);
  return {
    participant,
    lifeline,
    group: colors.group ?? rgba(DEFAULT_THEME_RGB.group),
    request,
    response,
    fragment: colors.fragment ?? rgba(DEFAULT_THEME_RGB.fragment),
    fragmentLabelBg: colors.fragmentLabelBg ?? rgba(DEFAULT_THEME_RGB.fragmentLabelBg),
    note: colors.note ?? rgba(DEFAULT_THEME_RGB.noteFg),
    noteBg: colors.noteBg ?? rgba(DEFAULT_THEME_RGB.noteBg),
    ...createColorRampTheme(numberedStyleKeys("requestFade", SEQUENCE_FADE_STEPS), lifeline, request),
    ...createColorRampTheme(numberedStyleKeys("responseFade", SEQUENCE_FADE_STEPS), lifeline, response),
    ...createColorRampTheme(LIFELINE_RAMP_STYLES, participant, lifeline)
  };
}
function sequenceStyleColor(style, colors) {
  if (style === "noteBadge") return colors.note;
  if (style === "fragmentLabel") return colors.fragment;
  return style ? colors[style] : void 0;
}
function sequenceStyleBackgroundColor(style, colors) {
  if (style === "note" || style === "noteBadge") return colors.noteBg;
  if (style === "fragmentLabel") return colors.fragmentLabelBg;
  return void 0;
}

export { SEQUENCE_FADE_STEPS, resolveSequenceStyleColors, sequenceStyleBackgroundColor, sequenceStyleColor };
