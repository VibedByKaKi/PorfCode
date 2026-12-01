import '../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { blendColor } from './core/color/style.mjs';
import { RGBA2 } from '../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

function createOpenCodeDiagramPalette(input) {
  const secondary = blendColor(input.text, input.subdued, 0.5);
  const muted = blendColor(input.text, input.subdued, 0.7);
  return {
    text: input.text,
    primary: input.text,
    secondary,
    muted,
    warning: input.info,
    background: input.background,
    request: input.success,
    response: input.warning,
    note: input.text,
    noteBackground: blendColor(input.background, input.subdued, 0.25),
    boxText: input.text,
    boxBorder: muted,
    line: input.subdued,
    labelBackground: RGBA2.fromValues(input.text.r, input.text.g, input.text.b, 0.08),
    group: input.accent.soft,
    groupText: input.accent.soft,
    marker: secondary,
    noteBorder: input.accent.soft,
    noteText: input.accent.clear,
    noteConnector: input.accent.soft
  };
}
function resolveOpenCodeDiagramPalette(theme, mode) {
  const accent = theme.categorical[3] ?? theme.categorical[0];
  return createOpenCodeDiagramPalette({
    text: theme.text.base,
    subdued: theme.text.muted,
    info: theme.text.feedback.info.base,
    success: theme.text.feedback.success.base,
    warning: theme.text.feedback.warning.base,
    background: theme.background.base,
    accent: {
      soft: accent[mode === "dark" ? 300 : 700],
      clear: accent[mode === "dark" ? 200 : 800]
    }
  });
}

export { createOpenCodeDiagramPalette, resolveOpenCodeDiagramPalette };
