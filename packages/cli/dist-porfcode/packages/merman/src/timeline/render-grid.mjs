import { renderDiagramGridStyledText } from '../core/render-grid.mjs';

function renderTimelineGridStyledText(grid, colors) {
  return renderDiagramGridStyledText(grid, (run) => run.style ? colors[run.style] : void 0, void 0, {
    trimBottom: true
  });
}

export { renderTimelineGridStyledText };
