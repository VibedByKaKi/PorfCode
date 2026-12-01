import { renderDiagramGridStyledText } from '../core/render-grid.mjs';
import { sequenceStyleBackgroundColor, sequenceStyleColor } from './style.mjs';

function renderSequenceGridStyledText(grid, colors) {
  return renderDiagramGridStyledText(
    grid,
    (run) => sequenceStyleColor(run.style, colors),
    (run) => sequenceStyleBackgroundColor(run.style, colors)
  );
}

export { renderSequenceGridStyledText };
