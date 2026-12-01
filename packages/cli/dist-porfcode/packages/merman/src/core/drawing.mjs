import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { directionBetween, walkOrthogonalSegment } from './geometry.mjs';
import { BorderChars2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-3npdqdk0.mjs';

const DIAGRAM_ARROW_HEADS = /* @__PURE__ */ new Set(["▶", "◀", "▼", "▲", "→", "←", "↓", "↑"]);
const HEAVY_LINE_GLYPHS = new Set(Object.values(BorderChars2.heavy));
const DIAGRAM_DIAMOND_CHARS = {
  topLeft: "╭",
  topRight: "╮",
  upperLeft: "╭",
  upperLeftJoin: "╯",
  upperRightJoin: "╰",
  upperRight: "╮",
  vertical: "│",
  lowerLeft: "╰",
  lowerLeftJoin: "╮",
  lowerRightJoin: "╭",
  lowerRight: "╯",
  bottomLeft: "╰",
  bottomRight: "╯",
  horizontal: "─"
};
function diagramDiamondCharactersFromBorder(chars) {
  return {
    topLeft: chars.topLeft,
    topRight: chars.topRight,
    upperLeft: chars.topLeft,
    upperLeftJoin: chars.bottomRight,
    upperRightJoin: chars.bottomLeft,
    upperRight: chars.topRight,
    vertical: chars.vertical,
    lowerLeft: chars.bottomLeft,
    lowerLeftJoin: chars.topRight,
    lowerRightJoin: chars.topLeft,
    lowerRight: chars.bottomRight,
    bottomLeft: chars.bottomLeft,
    bottomRight: chars.bottomRight,
    horizontal: chars.horizontal
  };
}
function lineDirections(char) {
  switch (char) {
    case "─":
      return ["left", "right"];
    case "│":
      return ["up", "down"];
    case "━":
      return ["left", "right"];
    case "┃":
      return ["up", "down"];
    case "┌":
    case "╭":
    case "┏":
      return ["right", "down"];
    case "┐":
    case "╮":
    case "┓":
      return ["left", "down"];
    case "└":
    case "╰":
    case "┗":
      return ["up", "right"];
    case "┘":
    case "╯":
    case "┛":
      return ["up", "left"];
    case "├":
    case "┣":
      return ["up", "down", "right"];
    case "┤":
    case "┫":
      return ["up", "down", "left"];
    case "┬":
    case "┳":
      return ["left", "right", "down"];
    case "┴":
    case "┻":
      return ["left", "right", "up"];
    case "┼":
    case "╋":
      return ["up", "down", "left", "right"];
    default:
      return void 0;
  }
}
function diagramLineGlyph(directions, cornerStyle = "square", lineStyle = "single") {
  const up = directions.has("up");
  const down = directions.has("down");
  const left = directions.has("left");
  const right = directions.has("right");
  if (lineStyle === "heavy") {
    const chars = BorderChars2.heavy;
    if (up && down && left && right) return chars.cross;
    if (up && down && right) return chars.leftT;
    if (up && down && left) return chars.rightT;
    if (left && right && down) return chars.topT;
    if (left && right && up) return chars.bottomT;
    if (up && right) return chars.bottomLeft;
    if (up && left) return chars.bottomRight;
    if (down && right) return chars.topLeft;
    if (down && left) return chars.topRight;
    if (up || down) return chars.vertical;
    return chars.horizontal;
  }
  if (up && down && left && right) return "┼";
  if (up && down && right) return "├";
  if (up && down && left) return "┤";
  if (left && right && down) return "┬";
  if (left && right && up) return "┴";
  if (up && right) return cornerStyle === "rounded" ? "╰" : "└";
  if (up && left) return cornerStyle === "rounded" ? "╯" : "┘";
  if (down && right) return cornerStyle === "rounded" ? "╭" : "┌";
  if (down && left) return cornerStyle === "rounded" ? "╮" : "┐";
  if (up || down) return "│";
  return "─";
}
function isHeavyLineGlyph(char) {
  return HEAVY_LINE_GLYPHS.has(char);
}
function segmentGlyph(direction, lineStyle) {
  const directions = new Set(
    direction === "left" || direction === "right" ? ["left", "right"] : ["up", "down"]
  );
  return diagramLineGlyph(directions, "square", lineStyle === "heavy" ? "heavy" : "single");
}
function mergeDiagramLineGlyph(existing, incoming, cornerStyle = "square") {
  const existingDirections = lineDirections(existing);
  const incomingDirections = lineDirections(incoming);
  if (!existingDirections || !incomingDirections) return void 0;
  return diagramLineGlyph(
    /* @__PURE__ */ new Set([...existingDirections, ...incomingDirections]),
    cornerStyle,
    isHeavyLineGlyph(existing) && isHeavyLineGlyph(incoming) ? "heavy" : "single"
  );
}
function diagramArrowHead(direction, style = "filled") {
  if (style === "line") {
    if (direction === "right") return "→";
    if (direction === "left") return "←";
    if (direction === "up") return "↑";
    return "↓";
  }
  if (direction === "right") return "▶";
  if (direction === "left") return "◀";
  if (direction === "up") return "▲";
  return "▼";
}
function diagramArrowHeadBetween(from, to, style = "filled") {
  const direction = directionBetween(from, to);
  return direction ? diagramArrowHead(direction, style) : diagramArrowHead("right", style);
}
function drawDiagramFrame(bounds, chars, setCell) {
  setCell(bounds.left, bounds.top, chars.topLeft);
  setCell(bounds.left + bounds.width - 1, bounds.top, chars.topRight);
  setCell(bounds.left, bounds.top + bounds.height - 1, chars.bottomLeft);
  setCell(bounds.left + bounds.width - 1, bounds.top + bounds.height - 1, chars.bottomRight);
  for (let x = bounds.left + 1; x < bounds.left + bounds.width - 1; x++) {
    setCell(x, bounds.top, chars.horizontal);
    setCell(x, bounds.top + bounds.height - 1, chars.horizontal);
  }
  for (let y = bounds.top + 1; y < bounds.top + bounds.height - 1; y++) {
    setCell(bounds.left, y, chars.vertical);
    setCell(bounds.left + bounds.width - 1, y, chars.vertical);
  }
}
function fillDiagramFrameInterior(bounds, setCell) {
  for (let y = bounds.top + 1; y < bounds.top + bounds.height - 1; y++) {
    for (let x = bounds.left + 1; x < bounds.left + bounds.width - 1; x++) setCell(x, y);
  }
}
function drawDiagramDiamond(bounds, setCell, chars = DIAGRAM_DIAMOND_CHARS) {
  const left = bounds.left;
  const right = bounds.left + bounds.width - 1;
  const top = bounds.top;
  const bottom = bounds.top + bounds.height - 1;
  const capInset = Math.min(2, Math.max(1, Math.floor((bounds.width - 1) / 2)));
  const capLeft = left + capInset;
  const capRight = right - capInset;
  setCell(capLeft, top, chars.topLeft);
  for (let x = capLeft + 1; x < capRight; x++) setCell(x, top, chars.horizontal);
  setCell(capRight, top, chars.topRight);
  setCell(left, top + 1, chars.upperLeft);
  for (let x = left + 1; x < capLeft; x++) setCell(x, top + 1, chars.horizontal);
  setCell(capLeft, top + 1, chars.upperLeftJoin);
  setCell(capRight, top + 1, chars.upperRightJoin);
  for (let x = capRight + 1; x < right; x++) setCell(x, top + 1, chars.horizontal);
  setCell(right, top + 1, chars.upperRight);
  for (let y = top + 2; y < bottom - 1; y++) {
    setCell(left, y, chars.vertical);
    setCell(right, y, chars.vertical);
  }
  setCell(left, bottom - 1, chars.lowerLeft);
  for (let x = left + 1; x < capLeft; x++) setCell(x, bottom - 1, chars.horizontal);
  setCell(capLeft, bottom - 1, chars.lowerLeftJoin);
  setCell(capRight, bottom - 1, chars.lowerRightJoin);
  for (let x = capRight + 1; x < right; x++) setCell(x, bottom - 1, chars.horizontal);
  setCell(right, bottom - 1, chars.lowerRight);
  setCell(capLeft, bottom, chars.bottomLeft);
  for (let x = capLeft + 1; x < capRight; x++) setCell(x, bottom, chars.horizontal);
  setCell(capRight, bottom, chars.bottomRight);
}
function drawOrthogonalPath(points, setCell, options = {}) {
  for (let index = 1; index < points.length; index++) {
    const from = points[index - 1];
    const to = points[index];
    const direction = directionBetween(from, to);
    if (!direction) continue;
    const glyph = segmentGlyph(direction, options.lineStyle);
    let step = index === 1 ? 0 : 1;
    walkOrthogonalSegment(from, to, index === 1, (point) => {
      if (options.lineStyle !== "dashed" || step % 2 === 0) setCell(point.x, point.y, glyph);
      step += 1;
    });
  }
  for (let index = 1; index < points.length - 1; index++) {
    const previous = points[index - 1];
    const current = points[index];
    const next = points[index + 1];
    const fromDirection = directionBetween(current, previous);
    const toDirection = directionBetween(current, next);
    const directions = /* @__PURE__ */ new Set();
    if (fromDirection) directions.add(fromDirection);
    if (toDirection) directions.add(toDirection);
    setCell(
      current.x,
      current.y,
      diagramLineGlyph(directions, options.cornerStyle, options.lineStyle === "heavy" ? "heavy" : "single")
    );
  }
}

export { DIAGRAM_ARROW_HEADS, DIAGRAM_DIAMOND_CHARS, diagramArrowHead, diagramArrowHeadBetween, diagramDiamondCharactersFromBorder, diagramLineGlyph, drawDiagramDiamond, drawDiagramFrame, drawOrthogonalPath, fillDiagramFrameInterior, mergeDiagramLineGlyph };
