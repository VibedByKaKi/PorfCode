import stringWidth from '../../../../node_modules/.bun/string-width@7.2.0/node_modules/string-width/index.mjs';
import { splitDiagramLines } from './text-lines.mjs';
export { parseDiagramTextLines } from './text-lines.mjs';

function diagramTextWidth(value) {
  return stringWidth(value);
}
const DIAGRAM_LABEL_PADDING_X = 1;
function padDiagramLabelLine(value) {
  const padding = " ".repeat(DIAGRAM_LABEL_PADDING_X);
  return `${padding}${value}${padding}`;
}
function measureDiagramLabelWidth(value, measure = diagramTextWidth) {
  return Math.max(...splitDiagramLines(value).map((line) => measure(line) + DIAGRAM_LABEL_PADDING_X * 2));
}
const graphemeSegmenter = new Intl.Segmenter(void 0, { granularity: "grapheme" });
function* diagramTextGraphemes(value) {
  for (const { segment } of graphemeSegmenter.segment(value)) yield segment;
}
function measureDiagramTextBox(value, options = {}) {
  const lines = splitDiagramLines(value);
  const innerWidth = Math.max(...lines.map(diagramTextWidth), options.minInnerWidth ?? 1);
  return {
    width: innerWidth + (options.paddingX ?? 0) * 2,
    height: lines.length + (options.paddingY ?? 0) * 2,
    lines
  };
}

export { DIAGRAM_LABEL_PADDING_X, diagramTextGraphemes, diagramTextWidth, measureDiagramLabelWidth, measureDiagramTextBox, padDiagramLabelLine, splitDiagramLines };
