import { renderDiagramGridStyledTextByStyle } from '../core/render-grid.mjs';

function renderStateGridStyledText(grid, colors, backgrounds) {
  return renderDiagramGridStyledTextByStyle(grid, colors, backgrounds, {
    trimTop: true,
    trimBottom: true
  });
}

export { renderStateGridStyledText };
