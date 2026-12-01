import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { StyledText2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

function renderDiagramGridStyledText(grid, fg, bg, options) {
  const chunks = [];
  grid.forEachRun(
    (run) => {
      chunks.push({
        __isChunk: true,
        text: run.text,
        fg: fg(run),
        bg: bg?.(run),
        attributes: options?.attributes?.(run)
      });
    },
    () => {
      chunks.push({ __isChunk: true, text: "\n" });
    },
    options
  );
  return new StyledText2(chunks);
}
function renderDiagramGridStyledTextByStyle(grid, foregrounds, backgrounds, options) {
  const background = backgrounds && Object.values(backgrounds).some((value) => value !== void 0) ? (run) => run.style ? backgrounds[run.style] : void 0 : void 0;
  return renderDiagramGridStyledText(
    grid,
    (run) => run.style ? foregrounds[run.style] : void 0,
    background,
    options
  );
}

export { renderDiagramGridStyledText, renderDiagramGridStyledTextByStyle };
