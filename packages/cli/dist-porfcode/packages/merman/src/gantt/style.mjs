import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { rgba, blendColor } from '../core/color/style.mjs';

const DEFAULT_THEME_RGB = {
  title: [228, 239, 232],
  axis: [111, 138, 126],
  section: [154, 184, 169],
  task: [134, 225, 200],
  active: [134, 225, 200],
  critical: [230, 177, 126],
  done: [111, 138, 126],
  milestone: [198, 160, 246]
};
function resolveGanttStyleColors(colors = {}) {
  const axis = colors.axis ?? rgba(DEFAULT_THEME_RGB.axis);
  const background = colors.background ?? rgba([13, 17, 23]);
  return {
    title: colors.title ?? rgba(DEFAULT_THEME_RGB.title),
    axis,
    section: colors.section ?? rgba(DEFAULT_THEME_RGB.section),
    task: colors.task ?? rgba(DEFAULT_THEME_RGB.task),
    active: colors.active ?? rgba(DEFAULT_THEME_RGB.active),
    critical: colors.critical ?? rgba(DEFAULT_THEME_RGB.critical),
    done: colors.done ?? rgba(DEFAULT_THEME_RGB.done),
    milestone: colors.milestone ?? rgba(DEFAULT_THEME_RGB.milestone),
    trackMedium: blendColor(axis, background, 0.35),
    trackDim: blendColor(axis, background, 0.55),
    trackFaint: blendColor(axis, background, 0.72)
  };
}

export { resolveGanttStyleColors };
