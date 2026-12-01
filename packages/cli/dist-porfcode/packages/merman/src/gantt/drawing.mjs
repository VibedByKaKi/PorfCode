import { DiagramCanvas } from '../core/canvas.mjs';
import { diagramTextWidth } from '../core/text.mjs';

const LABEL_GAP = 2;
const MIN_CHART_WIDTH = 24;
const MAX_CHART_WIDTH = 64;
function drawGanttDiagramGrid(diagram, options = {}) {
  if (diagram.entries.length === 0) return new DiagramCanvas(0, 0);
  const labels = diagram.entries.map((_, index) => entryLabel(diagram, index, options.labels ?? "left"));
  const labelWidth = Math.max(...labels.map(diagramTextWidth));
  const entryRows = [];
  let bodyHeight = 0;
  diagram.entries.forEach((entry, index) => {
    if ((options.sections ?? "spaced") === "spaced" && entry.type === "section" && index > 0) bodyHeight += 1;
    entryRows.push(bodyHeight);
    bodyHeight += 1;
  });
  if (diagram.tasks.length === 0) {
    const grid2 = new DiagramCanvas(labelWidth, bodyHeight);
    diagram.entries.forEach((entry, index) => {
      if (entry.type === "section") grid2.setText(0, entryRows[index], entry.section.label, "section");
    });
    return grid2;
  }
  const available = (options.layoutMaxWidth ?? 120) - labelWidth - LABEL_GAP;
  const chartWidth = Math.max(MIN_CHART_WIDTH, Math.min(MAX_CHART_WIDTH, available));
  const starts = diagram.tasks.map((task) => task.start);
  const ends = diagram.tasks.map((task) => task.end);
  const minimum = Math.min(...starts);
  const maximum = Math.max(...ends);
  const span = Math.max(1, maximum - minimum);
  const titleHeight = diagram.title ? 2 : 0;
  const axisHeight = 2;
  const grid = new DiagramCanvas(labelWidth + LABEL_GAP + chartWidth, titleHeight + axisHeight + bodyHeight);
  const chartX = labelWidth + LABEL_GAP;
  if (diagram.title)
    grid.setText(
      Math.max(0, chartX + Math.floor((chartWidth - diagramTextWidth(diagram.title)) / 2)),
      0,
      diagram.title,
      "title"
    );
  drawAxis(grid, chartX, titleHeight, chartWidth, minimum, span, diagram.axisFormat);
  diagram.entries.forEach((entry, index) => {
    const y = titleHeight + axisHeight + entryRows[index];
    if (entry.type === "section") {
      grid.setText(0, y, labels[index], "section");
      return;
    }
    const label = labels[index];
    const labelX = options.labels === "right" ? labelWidth - diagramTextWidth(label) : 0;
    grid.setText(labelX, y, label, entry.task.state);
    drawTask(grid, entry.task, chartX, y, chartWidth, minimum, span, options);
  });
  return grid;
}
function drawAxis(grid, x, y, width, minimum, span, format) {
  for (let offset = 0; offset < width; offset++) grid.setCell(x + offset, y + 1, "─", "axis");
  const step = tickStep(span);
  const ticks = [];
  for (let value = Math.ceil(minimum / step) * step; value <= minimum + span; value += step) ticks.push(value);
  if (ticks.length === 0) ticks.push(minimum, minimum + span);
  for (const value of ticks) {
    const offset = Math.round((value - minimum) / span * (width - 1));
    const label = formatTime(value, format);
    const labelX = Math.max(
      x,
      Math.min(x + width - diagramTextWidth(label), x + offset - Math.floor(diagramTextWidth(label) / 2))
    );
    grid.setText(labelX, y, label, "axis");
    grid.setCell(x + offset, y + 1, "┬", "axis");
  }
}
function tickStep(span) {
  const steps = [
    1e3,
    5e3,
    1e4,
    3e4,
    6e4,
    3e5,
    9e5,
    36e5,
    216e5,
    432e5,
    864e5,
    1728e5,
    6048e5,
    2592e6,
    31536e6
  ];
  return steps.find((step) => step >= span / 4) ?? steps.at(-1);
}
function drawTask(grid, task, x, y, width, minimum, span, options) {
  const style = options.style ?? "track";
  const line = lineGlyph(options.line ?? "thin");
  const start = Math.round((task.start - minimum) / span * (width - 1));
  const end = Math.round((task.end - minimum) / span * (width - 1));
  if (task.state === "milestone" || start === end) {
    grid.setCell(x + start, y, "◆", task.state);
    return;
  }
  if (style === "track") {
    for (let offset = 0; offset < width; offset++) {
      grid.setCell(x + offset, y, (options.track ?? "line") === "line" ? line : "·", trackCellStyle(options));
    }
  }
  const glyph = style === "block" ? "█" : line;
  for (let offset = start; offset <= end; offset++) grid.setCell(x + offset, y, glyph, task.state);
  if (style === "block") return;
  if (style === "capsule" || style === "track") {
    if (style === "track") {
      if (options.endpoints === "points") {
        grid.setCell(x + start, y, "●", trackCellStyle(options));
        grid.setCell(x + end, y, "●", trackCellStyle(options));
      }
      return;
    }
    const caps = capGlyphs(options.line ?? "thin");
    grid.setCell(x + start, y, caps.start, task.state);
    grid.setCell(x + end, y, caps.end, task.state);
    return;
  }
  if (style === "points") {
    grid.setCell(x + start, y, "●", task.state);
    grid.setCell(x + end, y, "●", task.state);
    return;
  }
  grid.setCell(x + start, y, "┣", task.state);
  grid.setCell(x + end, y, "┫", task.state);
}
function entryLabel(diagram, index, layout) {
  const entry = diagram.entries[index];
  if (entry.type === "section" || layout !== "tree") {
    return entry.type === "section" ? entry.section.label : entry.task.label;
  }
  const last = diagram.entries[index + 1]?.type !== "task";
  return `  ${last ? "└" : "├"}─ ${entry.task.label}`;
}
function lineGlyph(line) {
  if (line === "thin") return "─";
  if (line === "double") return "═";
  if (line === "dashed") return "╌";
  return "━";
}
function capGlyphs(line) {
  if (line === "thin" || line === "dashed") return { start: "╶", end: "╴" };
  if (line === "double") return { start: "╞", end: "╡" };
  return { start: "╺", end: "╸" };
}
function trackCellStyle(options) {
  if (options.trackTone === "medium") return "trackMedium";
  if (options.trackTone === "dim") return "trackDim";
  return "trackFaint";
}
function formatTime(value, format) {
  const date = new Date(value);
  const parts = {
    "%Y": String(date.getUTCFullYear()),
    "%m": String(date.getUTCMonth() + 1).padStart(2, "0"),
    "%d": String(date.getUTCDate()).padStart(2, "0"),
    "%H": String(date.getUTCHours()).padStart(2, "0"),
    "%M": String(date.getUTCMinutes()).padStart(2, "0"),
    "%S": String(date.getUTCSeconds()).padStart(2, "0")
  };
  return Object.entries(parts).reduce((result, [token, replacement]) => result.replaceAll(token, replacement), format);
}

export { drawGanttDiagramGrid };
