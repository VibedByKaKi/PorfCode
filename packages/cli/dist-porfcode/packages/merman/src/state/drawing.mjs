import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { DiagramCanvasSizeError, DiagramCanvas } from '../core/canvas.mjs';
import { orthogonalPathPoints, directionBetween } from '../core/geometry.mjs';
import { mergeDiagramLineGlyph, drawDiagramFrame, fillDiagramFrameInterior, diagramArrowHead, diagramLineGlyph } from '../core/drawing.mjs';
import { DIAGRAM_LABEL_PADDING_X, diagramTextWidth } from '../core/text.mjs';
import { createStateDiagramLayout, expandCompositeBoundsForFeedback, expandCompositeBoundsForInternalTransitions, separateExternalBoundsFromComposites, translateStateDiagramLayout } from './layout.mjs';
import { stateDiagramNoteConnector } from './note.mjs';
import { DEFAULT_STATE_BORDER_STYLE, DEFAULT_STATE_ARROW_HEAD_STYLE, normalizeStateMinStateGap } from './options.mjs';
import { createStateTransitionRenderPlans, measureStateTransitionLabel, createStateTransitionJunctionPlans } from './routing.mjs';
import { createStateSearchBudget } from './search.mjs';
import { STATE_DEPARTURE_RAMP_STYLES, NOTE_CONNECTOR_RAMP_STYLES } from './style.mjs';
import { prepareVisibleStateDiagram, isHiddenCompositeMarker } from './visible-model.mjs';
import { BorderChars2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-3npdqdk0.mjs';

function translateTransitionPlans(plans, dx, dy) {
  return plans.map((plan) => ({
    ...plan,
    cells: plan.cells.map((cell) => ({ ...cell, x: cell.x + dx, y: cell.y + dy })),
    path: plan.path.map(([x, y]) => [x + dx, y + dy]),
    label: plan.label ? { ...plan.label, x: plan.label.x + dx, y: plan.label.y + dy } : void 0
  }));
}
function makeGrid(width, height) {
  return new DiagramCanvas(width, height, {
    mergeCell: (existing, incoming) => {
      const existingIsTransition = existing.style === "transition" || existing.style?.startsWith("stateDepartureRamp");
      const incomingIsTransition = incoming.style === "transition" || incoming.style?.startsWith("stateDepartureRamp");
      const shouldMerge = incomingIsTransition && existingIsTransition;
      return {
        ...incoming,
        char: shouldMerge ? mergeDiagramLineGlyph(existing.char, incoming.char, "rounded") ?? incoming.char : incoming.char
      };
    }
  });
}
function setCell(grid, x, y, char, style) {
  grid.setCell(x, y, char, style);
}
function setText(grid, x, y, text, style) {
  grid.setText(x, y, text, style);
}
function drawBox(grid, state, bounds, lines, borderStyle) {
  if (isHiddenCompositeMarker(state)) return;
  if (state.kind !== "state") {
    setCell(grid, bounds.left, bounds.top, state.label, state.kind);
    return;
  }
  fillDiagramFrameInterior(bounds, (x, y) => setCell(grid, x, y, " ", "state"));
  drawStateFrame(grid, bounds, BorderChars2[borderStyle], "stateBorder");
  lines.forEach((line, index) => {
    setText(grid, bounds.left + 2, bounds.top + 1 + index, line, "state");
  });
}
function drawStateFrame(grid, bounds, chars, style) {
  drawDiagramFrame(bounds, chars, (x, y, char) => setCell(grid, x, y, char, style));
}
function drawContainerFrame(grid, bounds, label, chars, style) {
  drawDiagramFrame(bounds, chars, (x, y, char) => setCell(grid, x, y, char, style));
  drawContainerLabel(grid, bounds, label, style);
}
function drawContainerLabel(grid, bounds, label, style) {
  if (label) setText(grid, bounds.left + 2, bounds.top, ` ${label} `, style);
}
function noteConnectorGlyph(directions) {
  const chars = BorderChars2.double;
  const up = directions.has("up");
  const down = directions.has("down");
  const left = directions.has("left");
  const right = directions.has("right");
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
function drawNote(grid, bounds, target) {
  const chars = BorderChars2.double;
  const connector = stateDiagramNoteConnector(bounds, target);
  const points = orthogonalPathPoints(connector.points);
  for (const [index, point] of points.entries()) {
    const directions = /* @__PURE__ */ new Set();
    const previous = points[index - 1];
    const next = points[index + 1];
    if (previous) directions.add(directionBetween(point, previous));
    if (next) directions.add(directionBetween(point, next));
    const distanceFromNote = points.length - index - 1;
    const style = distanceFromNote < 3 ? NOTE_CONNECTOR_RAMP_STYLES[2 - distanceFromNote] : "noteConnector";
    setCell(grid, point.x, point.y, noteConnectorGlyph(directions), style);
  }
  drawContainerFrame(grid, bounds, "", chars, "noteBorder");
  setCell(
    grid,
    bounds.note.position === "right" ? bounds.left : bounds.left + bounds.width - 1,
    connector.connectorY,
    bounds.note.position === "right" ? chars.rightT : chars.leftT,
    "noteBorder"
  );
  bounds.lines.forEach((line, index) => setText(grid, bounds.left + 2, bounds.top + 1 + index, line, "noteText"));
}
function drawTransitionRenderPlan(grid, plan, arrowHeadStyle, rampDeparture) {
  const departure = new Map(
    rampDeparture ? plan.path.slice(0, 3).map(([x, y], index) => [`${x}:${y}`, STATE_DEPARTURE_RAMP_STYLES[index]]) : []
  );
  for (const cell of plan.cells) {
    const char = cell.arrowDirection ? diagramArrowHead(cell.arrowDirection, arrowHeadStyle) : cell.char;
    setCell(grid, cell.x, cell.y, char, departure.get(`${cell.x}:${cell.y}`) ?? "transition");
  }
  if (plan.label) {
    plan.label.lines.forEach((line, index) => {
      const y = plan.label.y + index;
      const leftX = plan.label.x - DIAGRAM_LABEL_PADDING_X;
      if (grid.getCell(leftX, y)?.char === " ") setCell(grid, leftX, y, " ", "label");
      setText(grid, plan.label.x, y, line, "label");
      const rightX = plan.label.x + diagramTextWidth(line) + DIAGRAM_LABEL_PADDING_X - 1;
      if (grid.getCell(rightX, y)?.char === " ") setCell(grid, rightX, y, " ", "label");
    });
  }
}
function drawTransitionJunctionPlans(grid, diagram, bounds, renderPlans) {
  for (const plan of createStateTransitionJunctionPlans(diagram, bounds, renderPlans)) {
    const style = plan.kind === "choice" ? "choice" : "transition";
    const char = plan.kind === "choice" ? "◆" : diagramLineGlyph(plan.connections, "rounded");
    setCell(grid, plan.bounds.left, plan.bounds.top, char, style);
  }
}
function drawStateDiagramGrid(sourceDiagram, options = {}) {
  return createStateDiagramDrawing(sourceDiagram, options).grid;
}
function createStateDiagramDrawing(sourceDiagram, options = {}) {
  const direction = options.direction ?? sourceDiagram.direction;
  if (direction !== "LR" && direction !== "RL") {
    return createStateDiagramDrawingWithDirection(sourceDiagram, options, direction);
  }
  if (options.layoutMaxWidth === void 0 || !Number.isFinite(options.layoutMaxWidth)) {
    return createStateDiagramDrawingWithDirection(sourceDiagram, options, direction);
  }
  const fallbackDirection = direction === "RL" ? "BT" : "TB";
  const maxWidth = Math.max(1, Math.trunc(options.layoutMaxWidth));
  const drawing = (() => {
    try {
      return createStateDiagramDrawingWithDirection(sourceDiagram, options, direction);
    } catch (error) {
      if (error instanceof DiagramCanvasSizeError) return void 0;
      throw error;
    }
  })();
  if (!drawing) return createStateDiagramDrawingWithDirection(sourceDiagram, options, fallbackDirection);
  if (drawing.grid.getTextSize({ trimTop: true, trimBottom: true }).width <= maxWidth) {
    return drawing;
  }
  const fallback = createStateDiagramDrawingWithDirection(sourceDiagram, options, fallbackDirection);
  if (fallback.grid.getTextSize({ trimTop: true, trimBottom: true }).width >= drawing.grid.getTextSize({ trimTop: true, trimBottom: true }).width) {
    return drawing;
  }
  return fallback;
}
function createStateDiagramDrawingWithDirection(sourceDiagram, options, direction) {
  const diagram = prepareVisibleStateDiagram(
    direction === sourceDiagram.direction ? sourceDiagram : { ...sourceDiagram, direction }
  );
  const borderStyle = options.borderStyle ?? DEFAULT_STATE_BORDER_STYLE;
  const arrowHeadStyle = options.arrowHeadStyle ?? DEFAULT_STATE_ARROW_HEAD_STYLE;
  const minStateGap = normalizeStateMinStateGap(options.minStateGap);
  const searchBudget = createStateSearchBudget();
  const layout = createStateDiagramLayout(diagram, {
    minStateGap,
    searchBudget
  });
  const { bounds, sizes, compositeBounds, noteBounds } = layout;
  let allBounds = [...bounds.values(), ...noteBounds];
  let maxY = Math.max(0, ...allBounds.map((bound) => bound.top + bound.height));
  const feedbackLaneY = maxY + 3;
  const feedbackTopY = Math.min(0, ...allBounds.map((bound) => bound.top)) - 3;
  expandCompositeBoundsForFeedback(diagram, bounds, compositeBounds, feedbackLaneY);
  let transitionPlans = [];
  const separationAttempts = diagram.states.length + diagram.composites.length + 1;
  for (let attempt = 0; attempt < separationAttempts; attempt++) {
    transitionPlans = createStateTransitionRenderPlans(diagram, bounds, feedbackLaneY, {
      feedbackTopY,
      noteBounds,
      searchBudget
    });
    expandCompositeBoundsForInternalTransitions(diagram, compositeBounds, transitionPlans);
    if (!separateExternalBoundsFromComposites(diagram, layout)) break;
    if (attempt === separationAttempts - 1) throw new Error("State composite separation did not converge");
  }
  const connectorPoints = noteBounds.flatMap((bound) => bound.connector?.points ?? []);
  const contentLeft = Math.min(
    0,
    ...[...bounds.values(), ...noteBounds].map((bound) => bound.left),
    ...connectorPoints.map((point) => point.x),
    ...transitionPlans.flatMap((plan) => [
      ...plan.cells.map((cell) => cell.x),
      ...plan.label ? [plan.label.x - DIAGRAM_LABEL_PADDING_X] : []
    ])
  );
  const contentTop = Math.min(
    0,
    ...[...bounds.values(), ...noteBounds].map((bound) => bound.top),
    ...connectorPoints.map((point) => point.y),
    ...transitionPlans.flatMap((plan) => [...plan.cells.map((cell) => cell.y), ...plan.label ? [plan.label.y] : []])
  );
  if (contentLeft < 0 || contentTop < 0) {
    translateStateDiagramLayout(layout, -contentLeft, -contentTop);
    transitionPlans = translateTransitionPlans(transitionPlans, -contentLeft, -contentTop);
  }
  allBounds = [...bounds.values(), ...noteBounds];
  const translatedConnectorPoints = noteBounds.flatMap((bound) => bound.connector?.points ?? []);
  const maxX = Math.max(
    0,
    ...allBounds.map((bound) => bound.left + bound.width),
    ...translatedConnectorPoints.map((point) => point.x + 1)
  );
  maxY = Math.max(
    0,
    ...allBounds.map((bound) => bound.top + bound.height),
    ...translatedConnectorPoints.map((point) => point.y + 1)
  );
  const transitionLabelSizes = diagram.transitions.map((transition) => measureStateTransitionLabel(transition.label));
  const maxTransitionLabelWidth = Math.max(0, ...transitionLabelSizes.map((size) => size.width));
  const maxTransitionLabelLines = Math.max(0, ...transitionLabelSizes.map((size) => size.height));
  const transitionRight = Math.max(
    maxX,
    ...transitionPlans.flatMap((plan) => [
      ...plan.cells.map((cell) => cell.x + 1),
      ...plan.label ? [plan.label.x + measureStateTransitionLabel(plan.route.transition.label).width + DIAGRAM_LABEL_PADDING_X] : []
    ])
  );
  const transitionBottom = Math.max(
    maxY,
    ...transitionPlans.flatMap((plan) => [
      ...plan.cells.map((cell) => cell.y + 1),
      ...plan.label ? [plan.label.y + plan.label.lines.length] : []
    ])
  );
  const grid = makeGrid(
    Math.max(maxX + Math.max(24, maxTransitionLabelWidth + 4), transitionRight + 2),
    Math.max(maxY + 8 + maxTransitionLabelLines, transitionBottom + 2)
  );
  for (const composite of diagram.composites) {
    const bound = compositeBounds.get(composite.id);
    if (!bound) continue;
    drawContainerFrame(grid, bound, composite.label, BorderChars2[borderStyle], "composite");
  }
  for (const state of diagram.states) {
    const bound = bounds.get(state.id);
    const size = sizes.get(state.id);
    if (!bound || !size) continue;
    drawBox(grid, state, bound, size.lines, borderStyle);
  }
  for (const plan of transitionPlans) {
    const source = diagram.states.find((state) => state.id === plan.route.transition.from);
    drawTransitionRenderPlan(grid, plan, arrowHeadStyle, source?.kind === "state");
  }
  drawTransitionJunctionPlans(grid, diagram, bounds, transitionPlans);
  for (const composite of diagram.composites) {
    const bound = compositeBounds.get(composite.id);
    if (bound) drawContainerLabel(grid, bound, composite.label, "compositeLabel");
  }
  for (const noteBound of noteBounds) {
    const target = bounds.get(noteBound.note.target);
    if (target) drawNote(grid, noteBound, target);
  }
  return { grid, diagram, layout, transitionPlans };
}

export { createStateDiagramDrawing, drawStateDiagramGrid };
