import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { diagramLineGlyph } from '../core/drawing.mjs';
import { orthogonalPathPoints } from '../core/geometry.mjs';
import { spatialPathClaim, SpatialIndex, spatialRectClaim } from '../core/spatial.mjs';
import { diagramTextWidth } from '../core/text.mjs';
import { stateDiagramNoteConnector } from './note.mjs';
import { createStateSearchBudget, createStateSearchSpace, findStateManhattanPath } from './search.mjs';
import { isHiddenCompositeMarker } from './visible-model.mjs';
import { splitDiagramLines } from '../core/text-lines.mjs';
import { BorderChars2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-3npdqdk0.mjs';

function measureStateTransitionLabel(label) {
  if (!label) return { lines: [], width: 0, height: 0 };
  const lines = splitDiagramLines(label);
  return { lines, width: Math.max(...lines.map(diagramTextWidth)), height: lines.length };
}
function hasReverseTransition(diagram, transition) {
  return diagram.transitions.some((other) => other.from === transition.to && other.to === transition.from);
}
function isStateHorizontalFeedback(diagram, from, to) {
  if (diagram.direction === "RL") return to.centerX > from.centerX;
  return to.centerX < from.centerX;
}
function feedbackIntervalsOverlap(left, right) {
  return left.left <= right.right && right.left <= left.right;
}
function feedbackIntervalsCross(left, right) {
  return left.left < right.left && right.left < left.right && left.right < right.right || right.left < left.left && left.left < right.right && right.right < left.right;
}
function createFeedbackAllocations(diagram, bounds, feedbackLaneY, laneGap, feedbackTopY) {
  if (diagram.direction !== "LR" && diagram.direction !== "RL") return /* @__PURE__ */ new Map();
  const allocations = /* @__PURE__ */ new Map();
  const sidedIntervals = { bottom: [], top: [] };
  const canonicalSides = /* @__PURE__ */ new Map();
  const topLaneY = feedbackTopY ?? Math.min(...[...bounds.values()].map((bound) => bound.top)) - 3;
  const intervals = [];
  for (const transition of diagram.transitions) {
    const from = bounds.get(transition.from);
    const to = bounds.get(transition.to);
    if (!from || !to || transition.from === transition.to || !isStateHorizontalFeedback(diagram, from, to)) continue;
    if (from.centerY !== to.centerY && !(from.centerY > to.centerY)) continue;
    intervals.push({ transition, left: Math.min(from.centerX, to.centerX), right: Math.max(from.centerX, to.centerX) });
  }
  for (const interval of intervals) {
    const endpointKey = `${interval.transition.from}\0${interval.transition.to}`;
    const side = canonicalSides.get(endpointKey) ?? ["bottom", "top"].find(
      (candidate) => !sidedIntervals[candidate].some((existing) => feedbackIntervalsCross(existing, interval))
    );
    if (!side) continue;
    canonicalSides.set(endpointKey, side);
    interval.side = side;
    sidedIntervals[side].push(interval);
  }
  for (const side of ["bottom", "top"]) {
    const occupied = [];
    const intervalsByWidth = [...sidedIntervals[side]].sort(
      (left, right) => left.right - left.left - (right.right - right.left)
    );
    for (const interval of intervalsByWidth) {
      let lane = 0;
      while (occupied.some((existing) => existing.lane === lane && feedbackIntervalsOverlap(existing, interval))) lane++;
      const railY = side === "bottom" ? feedbackLaneY + lane * laneGap : topLaneY - lane * laneGap;
      occupied.push({ ...interval, side, lane, railY });
      allocations.set(interval.transition, { side, railY });
    }
  }
  return allocations;
}
function hasOpposingTopConnector(diagram, transition, bounds) {
  const from = bounds.get(transition.from);
  const to = bounds.get(transition.to);
  if (!from || !to || from.centerY === to.centerY) return false;
  const lowerId = from.centerY > to.centerY ? transition.from : transition.to;
  const lower = bounds.get(lowerId);
  const leavesLower = transition.from === lowerId;
  return diagram.transitions.some((other) => {
    if (other === transition || (leavesLower ? other.to !== lowerId : other.from !== lowerId)) return false;
    const otherFrom = bounds.get(other.from);
    const otherTo = bounds.get(other.to);
    if (!otherFrom || !otherTo || Math.max(otherFrom.centerY, otherTo.centerY) !== lower.centerY) return false;
    if (other.from !== lowerId) return true;
    return !((diagram.direction === "LR" || diagram.direction === "RL") && isStateHorizontalFeedback(diagram, otherFrom, otherTo));
  });
}
function verticalCorridorCrossesUnrelatedState(diagram, transition, from, to, bounds) {
  const top = Math.min(from.top + from.height, to.top + to.height);
  const bottom = Math.max(from.top - 1, to.top - 1);
  return diagram.states.some((state) => {
    if (state.id === transition.from || state.id === transition.to || isHiddenCompositeMarker(state)) return false;
    const bound = bounds.get(state.id);
    return Boolean(
      bound && from.centerX >= bound.left && from.centerX < bound.left + bound.width && top < bound.top + bound.height && bottom >= bound.top
    );
  });
}
function hasVerticalCorridor(from, to) {
  if (from.centerY < to.centerY) return from.top + from.height <= to.top - 1;
  return from.top - 1 >= to.top + to.height;
}
function horizontalCorridorCrossesUnrelatedState(diagram, transition, from, to, bounds) {
  const leftToRight = from.centerX <= to.centerX;
  const startX = leftToRight ? from.left + from.width : from.left - 1;
  const endX = leftToRight ? to.left - 1 : to.left + to.width;
  const space = SpatialIndex.empty().add(
    ...diagram.states.flatMap((state) => {
      if (state.id === transition.from || state.id === transition.to || isHiddenCompositeMarker(state)) return [];
      const bound = bounds.get(state.id);
      return bound ? [spatialRectClaim(`state:${state.id}`, `state:${state.id}`, "body", bound)] : [];
    })
  );
  const corridor = spatialPathClaim(
    `corridor:${transition.from}:${transition.to}`,
    `transition:${transition.from}:${transition.to}`,
    "route",
    [
      { x: startX, y: from.centerY },
      { x: endX, y: from.centerY }
    ]
  );
  return !space.isFree(corridor);
}
function bottomApproachX(diagram, transition, from, to, bounds, railY) {
  const targetX = to.width > 1 ? from.centerX > to.centerX ? to.left + 1 : to.left + to.width - 2 : to.centerX;
  const targetBottomY = to.top + to.height;
  const top = Math.min(targetBottomY, railY);
  const bottom = Math.max(targetBottomY, railY);
  const isClear = (x) => !diagram.states.some((state) => {
    if (state.id === transition.from || state.id === transition.to || isHiddenCompositeMarker(state)) return false;
    const bound = bounds.get(state.id);
    return Boolean(
      bound && x >= bound.left && x < bound.left + bound.width && top < bound.top + bound.height && bottom >= bound.top
    );
  });
  if (isClear(targetX)) return targetX;
  const maxX = Math.max(targetX, ...[...bounds.values()].map((bound) => bound.left + bound.width)) + 1;
  for (let distance = 1; distance <= maxX; distance++) {
    const right = targetX + distance;
    if (isClear(right)) return right;
    const left = targetX - distance;
    if (left >= 0 && isClear(left)) return left;
  }
  return targetX;
}
function sideParallelTargetApproach(diagram, transition, from, to, bounds, railX) {
  const space = SpatialIndex.empty().add(
    ...diagram.states.flatMap((state) => {
      if (state.id === transition.from || state.id === transition.to || isHiddenCompositeMarker(state)) return [];
      const bound = bounds.get(state.id);
      return bound ? [spatialRectClaim(`state:${state.id}`, `state:${state.id}`, "body", bound)] : [];
    })
  );
  const targetSideX = to.left + to.width;
  const claim = (points) => spatialPathClaim(`side-target:${transition.from}:${transition.to}`, "side-target", "route", points);
  if (space.isFree(
    claim([
      { x: railX, y: to.centerY },
      { x: targetSideX, y: to.centerY }
    ])
  ))
    return void 0;
  const targetX = innerConnectorX(to, from.centerX);
  const preferred = from.centerY > to.centerY ? "top" : "bottom";
  return [preferred, preferred === "top" ? "bottom" : "top"].find((side) => {
    const railY = side === "top" ? to.top - 2 : to.top + to.height + 1;
    const targetY = side === "top" ? to.top - 1 : to.top + to.height;
    return space.isFree(
      claim([
        { x: railX, y: railY },
        { x: targetX, y: railY },
        { x: targetX, y: targetY }
      ])
    );
  });
}
function containingCompositeIds(diagram, id) {
  const statesById = new Map(diagram.states.map((state) => [state.id, state]));
  const compositesById = new Map(diagram.composites.map((composite) => [composite.id, composite]));
  const ids = [];
  let parentId = statesById.get(id)?.parentId ?? compositesById.get(id)?.parentId;
  while (parentId) {
    ids.push(parentId);
    parentId = compositesById.get(parentId)?.parentId;
  }
  return ids;
}
function innermostCommonComposite(diagram, transition) {
  const target = new Set(containingCompositeIds(diagram, transition.to));
  return containingCompositeIds(diagram, transition.from).find((id) => target.has(id));
}
function createStateTransitionRoutePlans(diagram, bounds, feedbackLaneY, feedbackTopY) {
  const statesById = new Map(diagram.states.map((state) => [state.id, state]));
  const endpointOccurrences = /* @__PURE__ */ new Map();
  const selfOccurrences = /* @__PURE__ */ new Map();
  const parallelLaneGap = Math.max(
    3,
    ...diagram.transitions.map((transition) => measureStateTransitionLabel(transition.label).height + 2)
  );
  let nextSideRailX = Math.max(0, ...[...bounds.values()].map((bound) => bound.left + bound.width)) + 3;
  const sideRailLanes = /* @__PURE__ */ new Map();
  const feedbackAllocations = createFeedbackAllocations(diagram, bounds, feedbackLaneY, parallelLaneGap, feedbackTopY);
  let nextBottomRailY = Math.max(
    feedbackLaneY - parallelLaneGap,
    ...[...feedbackAllocations.values()].filter((allocation) => allocation.side === "bottom").map((allocation) => allocation.railY)
  ) + parallelLaneGap;
  const allocateSideRail = (transition) => {
    const compositeId = innermostCommonComposite(diagram, transition);
    const composite = compositeId ? bounds.get(compositeId) : void 0;
    if (compositeId && composite) {
      const lane = sideRailLanes.get(compositeId) ?? 0;
      sideRailLanes.set(compositeId, lane + 1);
      const descendantRight = Math.max(
        composite.left + 1,
        ...diagram.states.flatMap((state) => {
          if (!containingCompositeIds(diagram, state.id).includes(compositeId)) return [];
          const bound = bounds.get(state.id);
          return bound ? [bound.left + bound.width] : [];
        })
      );
      return Math.min(descendantRight + 2 + lane * 3, composite.left + composite.width - 2);
    }
    const railX = nextSideRailX;
    nextSideRailX += 3;
    return railX;
  };
  const allocateBottomRail = () => {
    const railY = nextBottomRailY;
    nextBottomRailY += parallelLaneGap;
    return railY;
  };
  return diagram.transitions.flatMap((transition) => {
    const from = bounds.get(transition.from);
    const to = bounds.get(transition.to);
    if (!from || !to) return [];
    const targetState = statesById.get(transition.to);
    const targetIsChoice = targetState?.kind === "choice";
    const targetIsHiddenMarker = isHiddenCompositeMarker(targetState);
    const base = { transition, from, to, targetIsChoice, targetIsHiddenMarker };
    const sideParallel = () => {
      const railX = allocateSideRail(transition);
      return {
        ...base,
        kind: "side-parallel",
        railX,
        targetApproach: sideParallelTargetApproach(diagram, transition, from, to, bounds, railX)
      };
    };
    if (transition.from === transition.to) {
      const lane = selfOccurrences.get(transition.from) ?? 0;
      selfOccurrences.set(transition.from, lane + 1);
      return [{ ...base, kind: "self", lane }];
    }
    const endpointKey = `${transition.from}\0${transition.to}`;
    const parallelIndex = endpointOccurrences.get(endpointKey) ?? 0;
    endpointOccurrences.set(endpointKey, parallelIndex + 1);
    const feedback = (diagram.direction === "LR" || diagram.direction === "RL") && isStateHorizontalFeedback(diagram, from, to);
    const feedbackAllocation = feedbackAllocations.get(transition);
    if (feedbackAllocation) {
      if (feedbackAllocation.side === "bottom") {
        return [
          {
            ...base,
            kind: "bottom-feedback",
            railY: feedbackAllocation.railY,
            approachX: bottomApproachX(diagram, transition, from, to, bounds, feedbackAllocation.railY)
          }
        ];
      }
      return [
        {
          ...base,
          kind: "top-feedback",
          railY: feedbackAllocation.railY
        }
      ];
    }
    if (parallelIndex > 0) {
      if (from.centerY === to.centerY) {
        const railY = allocateBottomRail();
        return [
          {
            ...base,
            kind: "bottom-parallel",
            railY,
            approachX: bottomApproachX(diagram, transition, from, to, bounds, railY)
          }
        ];
      }
      return [sideParallel()];
    }
    if (diagram.direction !== "LR" && diagram.direction !== "RL") {
      const fromParent = statesById.get(transition.from)?.parentId;
      const toParent = statesById.get(transition.to)?.parentId;
      if (fromParent && toParent && fromParent !== toParent) {
        return [sideParallel()];
      }
      if (verticalCorridorCrossesUnrelatedState(diagram, transition, from, to, bounds)) {
        return [sideParallel()];
      }
      const verticalFeedback = diagram.direction === "BT" ? from.centerY < to.centerY : from.centerY > to.centerY;
      if (verticalFeedback) {
        return [sideParallel()];
      }
      if (from.centerY === to.centerY) {
        if (hasReverseTransition(diagram, transition) && from.centerX > to.centerX) {
          const railY = allocateBottomRail();
          return [
            {
              ...base,
              kind: "bottom-parallel",
              railY,
              approachX: bottomApproachX(diagram, transition, from, to, bounds, railY)
            }
          ];
        }
        return [{ ...base, kind: "horizontal-forward", leftToRight: from.centerX <= to.centerX }];
      }
      if (!hasVerticalCorridor(from, to)) {
        return [sideParallel()];
      }
      if (from.centerX !== to.centerX) {
        return [{ ...base, kind: "vertical-elbow", hasReverse: false, offsetConnector: false }];
      }
      return [{ ...base, kind: "vertical" }];
    }
    if (from.centerY !== to.centerY) {
      if (!hasVerticalCorridor(from, to)) {
        return [sideParallel()];
      }
      if (from.centerY > to.centerY && feedback)
        return [
          {
            ...base,
            kind: "bottom-feedback",
            railY: feedbackLaneY,
            approachX: bottomApproachX(diagram, transition, from, to, bounds, feedbackLaneY)
          }
        ];
      const hasReverse = hasReverseTransition(diagram, transition);
      return [
        {
          ...base,
          kind: "vertical-elbow",
          hasReverse,
          offsetConnector: hasReverse || hasOpposingTopConnector(diagram, transition, bounds)
        }
      ];
    }
    if (feedback)
      return [
        {
          ...base,
          kind: "bottom-feedback",
          railY: feedbackLaneY,
          approachX: bottomApproachX(diagram, transition, from, to, bounds, feedbackLaneY)
        }
      ];
    if (horizontalCorridorCrossesUnrelatedState(diagram, transition, from, to, bounds)) {
      const railY = allocateBottomRail();
      return [
        {
          ...base,
          kind: "bottom-parallel",
          railY,
          approachX: bottomApproachX(diagram, transition, from, to, bounds, railY)
        }
      ];
    }
    return [{ ...base, kind: "horizontal-forward", leftToRight: from.centerX <= to.centerX }];
  });
}
function addCell(builder, cell) {
  builder.cells.push(cell);
  builder.path.push([cell.x, cell.y]);
}
function addPathPoint(builder, x, y) {
  builder.path.push([x, y]);
}
function addLabel(builder, x, y, label) {
  const metrics = measureStateTransitionLabel(label);
  if (metrics.lines.length > 0) builder.label = { x, y, lines: metrics.lines };
}
function addHorizontalLine(builder, fromX, toX, y, direction) {
  for (let x = fromX; direction === 1 ? x <= toX : x >= toX; x += direction) {
    addCell(builder, { x, y, char: "─" });
  }
}
function addVerticalLine(builder, x, fromY, toY, direction) {
  for (let y = fromY; direction === 1 ? y <= toY : y >= toY; y += direction) {
    addCell(builder, { x, y, char: "│" });
  }
}
function addRightDeparture(builder, bounds) {
  if (bounds.width <= 1 || bounds.height <= 1) return;
  addCell(builder, {
    x: bounds.left + bounds.width - 1,
    y: bounds.centerY,
    char: BorderChars2.rounded.leftT
  });
}
function addLeftDeparture(builder, bounds) {
  if (bounds.width <= 1 || bounds.height <= 1) return;
  addCell(builder, { x: bounds.left, y: bounds.centerY, char: BorderChars2.rounded.rightT });
}
function addBottomDeparture(builder, bounds, x) {
  if (bounds.width <= 1 || bounds.height <= 1) return;
  addCell(builder, {
    x,
    y: bounds.top + bounds.height - 1,
    char: BorderChars2.rounded.topT
  });
}
function addTopDeparture(builder, bounds, x) {
  if (bounds.width <= 1 || bounds.height <= 1) return;
  addCell(builder, { x, y: bounds.top, char: BorderChars2.rounded.bottomT });
}
function addHorizontalForward(builder) {
  const { from, to, targetIsChoice, targetIsHiddenMarker, leftToRight, transition } = builder.route;
  const y = from.centerY;
  if (leftToRight) addRightDeparture(builder, from);
  else addLeftDeparture(builder, from);
  const step = leftToRight ? 1 : -1;
  const startX = leftToRight ? from.left + from.width : from.left - 1;
  const endX = leftToRight ? to.left - 1 : to.left + to.width;
  addHorizontalLine(builder, startX, endX - step, y, step);
  addCell(
    builder,
    targetIsHiddenMarker ? { x: endX, y, char: "─" } : { x: endX, y, arrowDirection: leftToRight ? "right" : "left" }
  );
  if (targetIsChoice || targetIsHiddenMarker) addPathPoint(builder, to.left, y);
  if (!transition.label) return;
  const metrics = measureStateTransitionLabel(transition.label);
  const labelX = Math.min(startX, endX) + Math.max(1, Math.floor((Math.abs(endX - startX) - metrics.width) / 2));
  addLabel(builder, labelX, Math.max(0, y - metrics.height), transition.label);
}
function addSelfTransition(builder) {
  const { from: bounds, transition, lane } = builder.route;
  if (bounds.width <= 1 || bounds.height <= 1) {
    const railX = bounds.left + 4 + lane * 4;
    const railY2 = bounds.top + 2 + lane * 2;
    addHorizontalLine(builder, bounds.left + 1, railX - 1, bounds.top, 1);
    addCell(builder, { x: railX, y: bounds.top, char: "╮" });
    addVerticalLine(builder, railX, bounds.top + 1, railY2 - 1, 1);
    addCell(builder, { x: railX, y: railY2, char: "╯" });
    addHorizontalLine(builder, railX - 1, bounds.left + 1, railY2, -1);
    addCell(builder, { x: bounds.left, y: railY2, char: "╰" });
    for (let y = railY2 - 1; y > bounds.top + 1; y--) addCell(builder, { x: bounds.left, y, char: "│" });
    addCell(builder, { x: bounds.left, y: bounds.top + 1, arrowDirection: "up" });
    addPathPoint(builder, bounds.left, bounds.top);
    if (transition.label) addLabel(builder, railX + 2, lane === 0 ? bounds.top + 1 : railY2 - 1, transition.label);
    return;
  }
  const sourceX = bounds.left + Math.max(2, Math.floor(bounds.width / 3));
  const bottomY = bounds.top + bounds.height - 1;
  const railY = bottomY + 2 + lane * 3;
  const targetX = Math.max(sourceX + 3, bounds.left + Math.min(bounds.width - 3, Math.ceil(bounds.width * 2 / 3))) + lane * 4;
  addBottomDeparture(builder, bounds, sourceX);
  addVerticalLine(builder, sourceX, bottomY + 1, railY - 1, 1);
  addCell(builder, { x: sourceX, y: railY, char: "╰" });
  for (let x = sourceX + 1; x < targetX; x++) addCell(builder, { x, y: railY, char: "─" });
  addCell(builder, { x: targetX, y: railY, char: "╯" });
  for (let y = railY - 1; y > bottomY + 1; y--) addCell(builder, { x: targetX, y, char: "│" });
  addCell(builder, { x: targetX, y: bottomY + 1, arrowDirection: "up" });
  if (transition.label) addLabel(builder, targetX + 2, lane === 0 ? bottomY + 1 : railY - 1, transition.label);
}
function outsideBottomY(bounds) {
  return bounds.top + bounds.height;
}
function outsideTopY(bounds) {
  return bounds.top - 1;
}
function addBottomLaneTransition(builder) {
  const { from, to, targetIsChoice, targetIsHiddenMarker, transition, railY, approachX } = builder.route;
  const sourceX = from.centerX;
  const targetX = to.width > 1 ? sourceX > to.centerX ? to.left + 1 : to.left + to.width - 2 : to.centerX;
  const targetRailCutsSource = targetX >= from.left && targetX <= from.left + from.width - 1;
  const railTargetX = targetRailCutsSource ? Math.max(from.left + from.width, to.left + to.width) + 2 : approachX;
  const sourceBottomY = outsideBottomY(from);
  const targetBottomY = outsideBottomY(to);
  addBottomDeparture(builder, from, sourceX);
  addVerticalLine(builder, sourceX, sourceBottomY, railY - 1, 1);
  addCell(builder, { x: sourceX, y: railY, char: sourceX > railTargetX ? "╯" : "╰" });
  if (sourceX !== railTargetX) {
    const horizontalStep = sourceX < railTargetX ? 1 : -1;
    for (let x = sourceX + horizontalStep; x !== railTargetX; x += horizontalStep) {
      addCell(builder, { x, y: railY, char: "─" });
    }
  }
  addCell(builder, { x: railTargetX, y: railY, char: sourceX > railTargetX ? "╰" : "╯" });
  for (let y = railY - 1; y > targetBottomY; y--) addCell(builder, { x: railTargetX, y, char: "│" });
  if (railTargetX !== targetX) {
    addCell(builder, { x: railTargetX, y: targetBottomY, char: railTargetX < targetX ? "╭" : "╮" });
    const horizontalStep = railTargetX < targetX ? 1 : -1;
    for (let x = railTargetX + horizontalStep; x !== targetX; x += horizontalStep) {
      addCell(builder, { x, y: targetBottomY, char: "─" });
    }
  }
  addCell(
    builder,
    targetIsHiddenMarker ? { x: targetX, y: targetBottomY, char: "│" } : { x: targetX, y: targetBottomY, arrowDirection: "up" }
  );
  if (targetIsChoice || targetIsHiddenMarker) addPathPoint(builder, to.left, to.top);
  if (!transition.label) return;
  const metrics = measureStateTransitionLabel(transition.label);
  const horizontalRoom = Math.abs(sourceX - railTargetX) - 2;
  const labelX = metrics.width <= horizontalRoom ? Math.min(sourceX, railTargetX) + Math.max(1, Math.floor((Math.abs(sourceX - railTargetX) - metrics.width) / 2)) : railTargetX + 2;
  addLabel(builder, labelX, Math.max(0, railY - metrics.height), transition.label);
}
function addTopFeedbackTransition(builder) {
  const { from, to, targetIsChoice, targetIsHiddenMarker, transition, railY } = builder.route;
  const sourceX = from.centerX;
  const targetX = to.width > 1 ? sourceX > to.centerX ? to.left + to.width - 2 : to.left + 1 : to.centerX;
  const sourceTopY = outsideTopY(from);
  const targetTopY = outsideTopY(to);
  addTopDeparture(builder, from, sourceX);
  addVerticalLine(builder, sourceX, sourceTopY, railY + 1, -1);
  addCell(builder, { x: sourceX, y: railY, char: sourceX > targetX ? "╮" : "╭" });
  if (sourceX !== targetX) {
    const horizontalStep = sourceX < targetX ? 1 : -1;
    for (let x = sourceX + horizontalStep; x !== targetX; x += horizontalStep)
      addCell(builder, { x, y: railY, char: "─" });
  }
  addCell(builder, { x: targetX, y: railY, char: sourceX > targetX ? "╭" : "╮" });
  for (let y = railY + 1; y < targetTopY; y++) addCell(builder, { x: targetX, y, char: "│" });
  addCell(
    builder,
    targetIsHiddenMarker ? { x: targetX, y: targetTopY, char: "│" } : { x: targetX, y: targetTopY, arrowDirection: "down" }
  );
  if (targetIsChoice || targetIsHiddenMarker) addPathPoint(builder, to.left, to.top);
  if (!transition.label) return;
  const metrics = measureStateTransitionLabel(transition.label);
  const horizontalRoom = Math.abs(sourceX - targetX) - 2;
  const labelX = metrics.width <= horizontalRoom ? Math.min(sourceX, targetX) + Math.max(1, Math.floor((Math.abs(sourceX - targetX) - metrics.width) / 2)) : targetX + 2;
  addLabel(builder, labelX, railY - metrics.height, transition.label);
}
function addSideParallelTransition(builder) {
  const { from, to, targetIsChoice, targetIsHiddenMarker, transition, railX, targetApproach } = builder.route;
  const startX = from.left + from.width;
  const startY = from.centerY;
  const endY = targetApproach === "top" ? to.top - 2 : targetApproach === "bottom" ? to.top + to.height + 1 : to.centerY;
  const verticalStep = startY <= endY ? 1 : -1;
  addRightDeparture(builder, from);
  addHorizontalLine(builder, startX, railX - 1, startY, 1);
  addCell(builder, { x: railX, y: startY, char: verticalStep === 1 ? "╮" : "╯" });
  for (let y = startY + verticalStep; y !== endY; y += verticalStep) addCell(builder, { x: railX, y, char: "│" });
  addCell(builder, { x: railX, y: endY, char: verticalStep === 1 ? "╯" : "╮" });
  if (targetApproach) {
    const targetX = innerConnectorX(to, from.centerX);
    for (let x = railX - 1; x > targetX; x--) addCell(builder, { x, y: endY, char: "─" });
    addCell(builder, { x: targetX, y: endY, char: targetApproach === "top" ? "╭" : "╰" });
    addCell(builder, {
      x: targetX,
      y: targetApproach === "top" ? endY + 1 : endY - 1,
      arrowDirection: targetApproach === "top" ? "down" : "up"
    });
    if (targetIsChoice || targetIsHiddenMarker) addPathPoint(builder, to.left, to.top);
    if (transition.label) {
      const metrics = measureStateTransitionLabel(transition.label);
      addLabel(
        builder,
        railX + 2,
        Math.max(0, Math.floor((startY + to.centerY - metrics.height + 1) / 2)),
        transition.label
      );
    }
    return;
  }
  const endX = to.left + to.width;
  for (let x = railX - 1; x > endX; x--) addCell(builder, { x, y: endY, char: "─" });
  addCell(
    builder,
    targetIsHiddenMarker ? { x: endX, y: endY, char: "─" } : { x: endX, y: endY, arrowDirection: "left" }
  );
  if (targetIsChoice || targetIsHiddenMarker) addPathPoint(builder, to.left, to.top);
  if (transition.label) {
    const metrics = measureStateTransitionLabel(transition.label);
    const labelY = Math.max(0, Math.floor((startY + endY - metrics.height + 1) / 2));
    addLabel(builder, railX + 2, labelY, transition.label);
  }
}
function innerConnectorX(bounds, preferredX) {
  if (bounds.width <= 2) return bounds.centerX;
  return Math.max(bounds.left + 1, Math.min(bounds.left + bounds.width - 2, preferredX));
}
function addVerticalElbowTransition(builder) {
  const { from, to, transition, targetIsChoice, targetIsHiddenMarker, hasReverse, offsetConnector } = builder.route;
  const topToBottom = from.centerY < to.centerY;
  const offset = offsetConnector ? topToBottom ? -2 : 2 : 0;
  const startX = innerConnectorX(from, from.centerX + offset);
  const endX = innerConnectorX(to, to.centerX + offset);
  const startY = topToBottom ? from.top + from.height : from.top - 1;
  const endY = topToBottom ? to.top - 1 : to.top + to.height;
  const verticalStep = topToBottom ? 1 : -1;
  if (topToBottom) addBottomDeparture(builder, from, startX);
  else addTopDeparture(builder, from, startX);
  const availableApproach = Math.max(0, Math.abs(endY - startY) - 1);
  const bendY = startX === endX ? endY : topToBottom ? endY - verticalStep * Math.min(2, availableApproach) : startY;
  const targetApproachLength = Math.abs(endY - bendY);
  const hasTargetApproach = targetApproachLength > 0;
  if (startY !== bendY) addVerticalLine(builder, startX, startY, bendY - verticalStep, verticalStep);
  if (startX !== endX) {
    const horizontalStep = startX < endX ? 1 : -1;
    addCell(builder, {
      x: startX,
      y: bendY,
      char: topToBottom ? startX < endX ? "╰" : "╯" : startX < endX ? "╭" : "╮"
    });
    for (let x = startX + horizontalStep; x !== endX; x += horizontalStep) addCell(builder, { x, y: bendY, char: "─" });
    if (hasTargetApproach) {
      addCell(builder, {
        x: endX,
        y: bendY,
        char: topToBottom ? startX < endX ? "╮" : "╭" : startX < endX ? "╯" : "╰"
      });
      for (let distance = 1; distance < targetApproachLength; distance++) {
        addCell(builder, { x: endX, y: bendY + verticalStep * distance, char: "│" });
      }
    }
  }
  const targetChar = targetIsHiddenMarker ? hasTargetApproach || startX === endX ? "│" : topToBottom ? "┬" : "┴" : void 0;
  addCell(builder, {
    x: endX,
    y: endY,
    ...targetChar ? { char: targetChar } : { arrowDirection: topToBottom ? "down" : "up" }
  });
  if (targetIsChoice || targetIsHiddenMarker) addPathPoint(builder, to.left, to.top);
  if (!transition.label) return;
  const metrics = measureStateTransitionLabel(transition.label);
  if (topToBottom) {
    const leftLabelX = startX - metrics.width - 2;
    const labelX = from.width === 1 && Math.abs(endX - startX) >= metrics.width + 2 ? Math.min(startX, endX) + Math.floor((Math.abs(endX - startX) - metrics.width) / 2) : hasReverse || endX < startX ? leftLabelX >= 0 ? leftLabelX : startX + 4 : startX + 2;
    addLabel(
      builder,
      labelX,
      hasTargetApproach ? Math.max(0, bendY - metrics.height) : Math.min(startY + 1, endY),
      transition.label
    );
  } else {
    const labelX = Math.min(startX, endX) + Math.max(1, Math.floor((Math.abs(endX - startX) - metrics.width) / 2));
    addLabel(
      builder,
      startX === endX ? startX + 3 : labelX,
      hasTargetApproach ? Math.max(0, bendY - metrics.height) : Math.max(0, startY),
      transition.label
    );
  }
}
function addVerticalTransition(builder) {
  const { from, to, transition, targetIsChoice, targetIsHiddenMarker } = builder.route;
  const topToBottom = from.centerY <= to.centerY;
  const x = from.centerX;
  const startY = topToBottom ? from.top + from.height : from.top - 1;
  const endY = topToBottom ? to.top - 1 : to.top + to.height;
  const step = topToBottom ? 1 : -1;
  if (topToBottom) addBottomDeparture(builder, from, x);
  else addTopDeparture(builder, from, x);
  if (startY !== endY) addVerticalLine(builder, x, startY, endY - step, step);
  addCell(builder, {
    x,
    y: endY,
    ...targetIsHiddenMarker ? { char: "│" } : { arrowDirection: topToBottom ? "down" : "up" }
  });
  if (targetIsChoice || targetIsHiddenMarker) addPathPoint(builder, to.left, to.top);
  if (transition.label) addLabel(builder, x + 2, Math.min(startY, endY) + 1, transition.label);
}
function createStateTransitionRenderPlan(route) {
  const builder = { route, cells: [], path: [] };
  switch (route.kind) {
    case "self":
      addSelfTransition(builder);
      break;
    case "horizontal-forward":
      addHorizontalForward(builder);
      break;
    case "bottom-feedback":
    case "bottom-parallel":
      addBottomLaneTransition(builder);
      break;
    case "top-feedback":
      addTopFeedbackTransition(builder);
      break;
    case "vertical-elbow":
      addVerticalElbowTransition(builder);
      break;
    case "vertical":
      addVerticalTransition(builder);
      break;
    case "side-parallel":
      addSideParallelTransition(builder);
      break;
  }
  return builder;
}
function pointIsInsideBounds(point, bounds) {
  return point[0] >= bounds.left && point[0] < bounds.left + bounds.width && point[1] >= bounds.top && point[1] < bounds.top + bounds.height;
}
function routeIntersectsUnrelatedState(plan, diagram, bounds, noteBounds) {
  if (diagram.states.some((state) => {
    if (state.id === plan.route.transition.from || state.id === plan.route.transition.to || isHiddenCompositeMarker(state))
      return false;
    const bound = bounds.get(state.id);
    return Boolean(bound && plan.path.some((point) => pointIsInsideBounds(point, bound)));
  }))
    return true;
  return noteBounds.some((noteBound) => {
    if (plan.path.some((point) => pointIsInsideBounds(point, noteBound))) return true;
    const target = bounds.get(noteBound.note.target);
    if (!target) return false;
    const connector = spatialPathClaim(
      `note-connector:${noteBound.id}`,
      `note-connector:${noteBound.id}`,
      "boundary",
      stateDiagramNoteConnector(noteBound, target).points
    );
    return plan.path.some(([x, y]) => connector.spans.some((span) => span.y === y && x >= span.fromX && x <= span.toX));
  });
}
function findBodySafePath(start, end, diagram, bounds, plan, search, budget) {
  const margin = Math.max(8, bounds.size * 2);
  const compositeId = innermostCommonComposite(diagram, plan.route.transition);
  const composite = compositeId ? bounds.get(compositeId) : void 0;
  const searchBounds = {
    minX: composite ? composite.left + 1 : search.minX - margin,
    minY: composite ? composite.top + 1 : Math.min(search.minY, ...plan.path.map((point) => point[1])) - margin,
    maxX: composite ? composite.left + composite.width - 2 : Math.max(search.maxX, ...plan.path.map((point) => point[0])) + margin,
    maxY: composite ? composite.top + composite.height - 2 : Math.max(search.maxY, ...plan.path.map((point) => point[1])) + margin
  };
  const isFree = ([x, y]) => x >= searchBounds.minX && x <= searchBounds.maxX && y >= searchBounds.minY && y <= searchBounds.maxY && !search.blocked.has(`${x}:${y}`);
  const pathMinX = Math.min(...plan.path.map((point) => point[0]));
  const pathMinY = Math.min(...plan.path.map((point) => point[1]));
  const pathMaxX = Math.max(...plan.path.map((point) => point[0]));
  const pathMaxY = Math.max(...plan.path.map((point) => point[1]));
  const directCandidates = [
    [start, [start[0], end[1]], end],
    [start, [end[0], start[1]], end],
    ...Array.from({ length: 4 }, (_, index) => index + 1).flatMap((offset) => [
      [start, [start[0], pathMinY - offset], [end[0], pathMinY - offset], end],
      [start, [start[0], pathMaxY + offset], [end[0], pathMaxY + offset], end],
      [start, [pathMinX - offset, start[1]], [pathMinX - offset, end[1]], end],
      [start, [pathMaxX + offset, start[1]], [pathMaxX + offset, end[1]], end]
    ])
  ];
  const direct = directCandidates.map((points) => orthogonalPathPoints(points.map(([x, y]) => ({ x, y }))).map(({ x, y }) => [x, y])).filter((points) => points.every(isFree)).sort((left, right) => left.length - right.length)[0];
  if (direct) return direct;
  const path = findStateManhattanPath(
    [{ x: start[0], y: start[1] }],
    { x: end[0], y: end[1] },
    search,
    searchBounds,
    budget
  );
  return path?.map((point) => [point.x, point.y]);
}
function bodySafeTransitionPlan(plan, diagram, bounds, noteBounds, search, budget, forceRepair = false) {
  if (!forceRepair && !routeIntersectsUnrelatedState(plan, diagram, bounds, noteBounds)) return plan;
  const sourceOutsideIndex = plan.path.findIndex((point) => !pointIsInsideBounds(point, plan.route.from));
  const targetOutsideIndex = plan.path.findLastIndex((point) => !pointIsInsideBounds(point, plan.route.to));
  if (sourceOutsideIndex < 0 || targetOutsideIndex < sourceOutsideIndex) return plan;
  const safePath = findBodySafePath(
    plan.path[sourceOutsideIndex],
    plan.path[targetOutsideIndex],
    diagram,
    bounds,
    plan,
    search,
    budget
  );
  if (!safePath) return alternateBodySafeTransitionPlan(plan, diagram, bounds, noteBounds, search, budget);
  const prefix = plan.path.slice(0, sourceOutsideIndex);
  const suffix = plan.path.slice(targetOutsideIndex + 1);
  const repaired = renderBodySafeTransitionPlan(plan, safePath, prefix, suffix);
  if (safePath.length <= plan.path.length + 4) return repaired;
  const alternate = alternateBodySafeTransitionPlan(plan, diagram, bounds, noteBounds, search, budget);
  return alternate !== plan && alternate.path.length < repaired.path.length ? alternate : repaired;
}
function alternateBodySafeTransitionPlan(plan, diagram, bounds, noteBounds, search, budget) {
  const candidates = [];
  for (const source of stateRoutePorts(plan.route.from)) {
    for (const target of stateRoutePorts(plan.route.to)) {
      const safePath = findBodySafePath(source.outside, target.outside, diagram, bounds, plan, search, budget);
      if (!safePath) continue;
      const prefix = plan.route.from.width > 1 && plan.route.from.height > 1 ? [source.border] : [];
      const suffix = plan.route.targetIsChoice || plan.route.targetIsHiddenMarker ? [[plan.route.to.left, plan.route.to.top]] : [];
      const repaired = renderBodySafeTransitionPlan(plan, safePath, prefix, suffix, source.char);
      if (!routeIntersectsUnrelatedState(repaired, diagram, bounds, noteBounds)) candidates.push(repaired);
    }
  }
  return candidates.sort((left, right) => left.path.length - right.path.length)[0] ?? plan;
}
function stateRoutePorts(bounds) {
  return [
    {
      outside: [bounds.centerX, bounds.top - 1],
      border: [bounds.centerX, bounds.top],
      char: BorderChars2.rounded.bottomT
    },
    {
      outside: [bounds.centerX, bounds.top + bounds.height],
      border: [bounds.centerX, bounds.top + bounds.height - 1],
      char: BorderChars2.rounded.topT
    },
    {
      outside: [bounds.left - 1, bounds.centerY],
      border: [bounds.left, bounds.centerY],
      char: BorderChars2.rounded.rightT
    },
    {
      outside: [bounds.left + bounds.width, bounds.centerY],
      border: [bounds.left + bounds.width - 1, bounds.centerY],
      char: BorderChars2.rounded.leftT
    }
  ].filter((port) => port.outside[0] >= 0);
}
function renderBodySafeTransitionPlan(plan, safePath, prefix, suffix, sourceChar) {
  const prefixKeys = new Set(prefix.map(([x, y]) => `${x}:${y}`));
  const cells = sourceChar ? prefix.map(([x, y]) => ({ x, y, char: sourceChar })) : plan.cells.filter((cell) => prefixKeys.has(`${cell.x}:${cell.y}`));
  const fullPath = [...prefix, ...safePath, ...suffix];
  const previous = prefix.at(-1);
  for (const [index, point] of safePath.entries()) {
    if (index === safePath.length - 1) {
      const targetDirection = connectionDirection(point, [plan.route.to.centerX, plan.route.to.centerY]);
      cells.push(
        plan.route.targetIsHiddenMarker ? { x: point[0], y: point[1], char: targetDirection === "left" || targetDirection === "right" ? "─" : "│" } : { x: point[0], y: point[1], arrowDirection: targetDirection }
      );
      continue;
    }
    const before = index === 0 ? previous : safePath[index - 1];
    const after = safePath[index + 1];
    const connections = /* @__PURE__ */ new Set();
    if (before) connections.add(connectionDirection(point, before));
    connections.add(connectionDirection(point, after));
    cells.push({ x: point[0], y: point[1], char: diagramLineGlyph(connections, "rounded") });
  }
  return { ...plan, cells, path: fullPath, pathRepaired: true };
}
function labelDistanceToPath(x, y, width, height, path) {
  return Math.min(
    ...path.map(([pathX, pathY]) => {
      const dx = pathX < x ? x - pathX : pathX >= x + width ? pathX - (x + width - 1) : 0;
      const dy = pathY < y ? y - pathY : pathY >= y + height ? pathY - (y + height - 1) : 0;
      return dx + dy;
    })
  );
}
function stateTransitionLabelCandidates(plan, width, height) {
  const candidates = /* @__PURE__ */ new Map();
  const add = (x, y) => candidates.set(`${x}:${y}`, { x, y });
  if (plan.label && (!plan.pathRepaired || labelDistanceToPath(plan.label.x, plan.label.y, width, height, plan.path) <= 4)) {
    add(plan.label.x, plan.label.y);
  }
  for (const [x, y] of plan.path) {
    add(x + 2, y - Math.floor(height / 2));
    add(x - width - 2, y - Math.floor(height / 2));
    add(x - Math.floor(width / 2), y - height - 1);
    add(x - Math.floor(width / 2), y + 2);
  }
  const preferred = plan.label ?? { x: plan.path[0]?.[0] ?? 0, y: plan.path[0]?.[1] ?? 0 };
  return [...candidates.values()].sort((left, right) => {
    const leftDistance = Math.abs(left.x - preferred.x) + Math.abs(left.y - preferred.y);
    const rightDistance = Math.abs(right.x - preferred.x) + Math.abs(right.y - preferred.y);
    return leftDistance - rightDistance;
  });
}
function placeStateTransitionLabels(plans, diagram, bounds, noteBounds) {
  let space = SpatialIndex.empty().add(
    ...diagram.states.flatMap((state) => {
      const bound = bounds.get(state.id);
      return bound && !isHiddenCompositeMarker(state) ? [spatialRectClaim(`state:${state.id}`, `state:${state.id}`, "body", bound)] : [];
    }),
    ...plans.map(
      (plan, index) => spatialPathClaim(
        `route:${index}`,
        `route:${index}`,
        "route",
        plan.path.map(([x, y]) => ({ x, y }))
      )
    ),
    ...diagram.composites.flatMap((composite) => {
      const bound = bounds.get(composite.id);
      if (!bound) return [];
      return [
        spatialPathClaim(`composite:${composite.id}`, `composite:${composite.id}`, "boundary", [
          { x: bound.left, y: bound.top },
          { x: bound.left + bound.width - 1, y: bound.top },
          { x: bound.left + bound.width - 1, y: bound.top + bound.height - 1 },
          { x: bound.left, y: bound.top + bound.height - 1 },
          { x: bound.left, y: bound.top }
        ])
      ];
    }),
    ...noteBounds.flatMap((noteBound) => {
      const target = bounds.get(noteBound.note.target);
      return [
        spatialRectClaim(`note:${noteBound.id}`, `note:${noteBound.id}`, "body", noteBound),
        ...target ? [
          spatialPathClaim(
            `note-connector:${noteBound.id}`,
            `note-connector:${noteBound.id}`,
            "boundary",
            stateDiagramNoteConnector(noteBound, target).points
          )
        ] : []
      ];
    })
  );
  const placed = /* @__PURE__ */ new Map();
  const endpointCounts = /* @__PURE__ */ new Map();
  for (const plan of plans) {
    const key = `${plan.route.transition.from}\0${plan.route.transition.to}`;
    endpointCounts.set(key, (endpointCounts.get(key) ?? 0) + 1);
  }
  const placementOrder = [...plans.keys()].sort(
    (left, right) => Number(Boolean(plans[left].pathRepaired)) - Number(Boolean(plans[right].pathRepaired))
  );
  for (const planIndex of placementOrder) {
    const plan = plans[planIndex];
    if (!plan.label) {
      placed.set(planIndex, plan);
      continue;
    }
    const width = Math.max(...plan.label.lines.map(diagramTextWidth));
    const endpointKey = `${plan.route.transition.from}\0${plan.route.transition.to}`;
    const needsLaneClearance = (endpointCounts.get(endpointKey) ?? 0) > 1;
    const statePadding = needsLaneClearance || plan.label.lines.length > 1 ? 1 : 0;
    const labelClaim = (x2, y2) => spatialRectClaim(`label:${planIndex}`, `label:${planIndex}`, "label", {
      left: x2,
      top: y2,
      width,
      height: plan.label.lines.length
    });
    const sharesLoopCorridor = plans.some(
      (candidate) => candidate.route.transition.from === plan.route.transition.from && candidate.route.kind === (plan.route.kind === "self" ? "vertical" : "self")
    );
    const corridorTop = plan.route.kind === "side-parallel" && plans.some((candidate) => candidate !== plan && candidate.route.transition.to === plan.route.transition.to) ? Math.min(...plan.path.map(([, y2]) => y2)) : sharesLoopCorridor && (plan.route.kind === "self" || plan.route.kind === "vertical" && plan.route.from.centerY < plan.route.to.centerY) ? plan.route.from.top + plan.route.from.height : void 0;
    const corridorBottom = corridorTop === void 0 ? void 0 : Math.max(...plan.path.map(([, y2]) => y2));
    const isClear = (x2, y2) => {
      if (x2 < 0 || y2 < 0 || corridorTop !== void 0 && (y2 < corridorTop || y2 > corridorBottom)) return false;
      return space.isFree(labelClaim(x2, y2), {
        clearance: {
          body: statePadding,
          label: { x: 1, y: 1 },
          route: plan.pathRepaired || plan.route.kind === "side-parallel" || needsLaneClearance || corridorTop !== void 0 ? {
            x: 1,
            y: 0
          } : 0
        }
      });
    };
    const candidates = stateTransitionLabelCandidates(plan, width, plan.label.lines.length);
    const nearby = candidates.find(
      (candidate) => (!(plan.pathRepaired || plan.route.kind === "side-parallel" || needsLaneClearance || corridorTop !== void 0) || labelDistanceToPath(candidate.x, candidate.y, width, plan.label.lines.length, plan.path) >= 2) && isClear(candidate.x, candidate.y)
    );
    let x = nearby?.x ?? candidates[0]?.x ?? plan.label.x;
    let y = nearby?.y ?? candidates[0]?.y ?? plan.label.y;
    if (!nearby) {
      search: for (let distance = 1; distance < 500; distance++) {
        for (let dx = -distance; dx <= distance; dx++) {
          const dy = distance - Math.abs(dx);
          for (const candidateY of dy === 0 ? [y] : [y - dy, y + dy]) {
            const candidateX = x + dx;
            const pathDistance = labelDistanceToPath(candidateX, candidateY, width, plan.label.lines.length, plan.path);
            if (pathDistance < 2 || pathDistance > 8) continue;
            if (!isClear(candidateX, candidateY)) continue;
            x = candidateX;
            y = candidateY;
            break search;
          }
        }
      }
    }
    if (!isClear(x, y)) {
      fallback: for (let distance = 1; distance < 500; distance++) {
        for (let dx = -distance; dx <= distance; dx++) {
          const dy = distance - Math.abs(dx);
          for (const candidateY of dy === 0 ? [y] : [y - dy, y + dy]) {
            const candidateX = x + dx;
            if (!isClear(candidateX, candidateY)) continue;
            x = candidateX;
            y = candidateY;
            break fallback;
          }
        }
      }
    }
    if (!isClear(x, y)) throw new Error(`Transition ${endpointKey} has no clear label position`);
    space = space.add(labelClaim(x, y));
    placed.set(planIndex, { ...plan, label: { ...plan.label, x, y } });
  }
  return plans.map((plan, index) => placed.get(index) ?? plan);
}
function createStateTransitionRenderPlans(diagram, bounds, feedbackLaneY, options = {}) {
  const noteBounds = options.noteBounds ?? [];
  const budget = options.searchBudget ?? createStateSearchBudget();
  const plans = createStateTransitionRoutePlans(diagram, bounds, feedbackLaneY, options.feedbackTopY).map(
    createStateTransitionRenderPlan
  );
  if (options.repairRoutes === false) return placeStateTransitionLabels(plans, diagram, bounds, noteBounds);
  const baseObstacles = transitionObstacles(diagram, bounds, noteBounds);
  const repaired = [];
  for (const [index, plan] of plans.entries()) {
    const disjoint = repaired.filter((previous) => transitionsHaveDisjointEndpoints(previous, plan));
    const routeObstacles = repaired.filter(
      (previous) => disjoint.includes(previous) || transitionsAreReciprocal(previous, plan)
    );
    const routeSpace = createStateSearchSpace(
      baseObstacles.add(
        ...routeObstacles.map(
          (previous, previousIndex) => spatialPathClaim(
            `transition:${index}:obstacle:${previousIndex}`,
            `transition:${index}:obstacle:${previousIndex}`,
            "route",
            previous.path.map(([x, y]) => ({ x, y }))
          )
        )
      )
    );
    repaired.push(
      bodySafeTransitionPlan(
        plan,
        diagram,
        bounds,
        noteBounds,
        routeSpace,
        budget,
        disjoint.some((previous) => pathsIntersect(previous.path, plan.path))
      )
    );
  }
  return placeStateTransitionLabels(repaired, diagram, bounds, noteBounds);
}
function transitionsHaveDisjointEndpoints(left, right) {
  const leftEndpoints = /* @__PURE__ */ new Set([left.route.transition.from, left.route.transition.to]);
  return !leftEndpoints.has(right.route.transition.from) && !leftEndpoints.has(right.route.transition.to);
}
function transitionsAreReciprocal(left, right) {
  return left.route.transition.from === right.route.transition.to && left.route.transition.to === right.route.transition.from;
}
function pathsIntersect(left, right) {
  const occupied = new Set(left.map(([x, y]) => `${x}:${y}`));
  return right.some(([x, y]) => occupied.has(`${x}:${y}`));
}
function transitionObstacles(diagram, bounds, noteBounds) {
  return SpatialIndex.empty().add(
    ...diagram.states.flatMap((state) => {
      const bound = bounds.get(state.id);
      return bound && !isHiddenCompositeMarker(state) ? [spatialRectClaim(`state:${state.id}`, `state:${state.id}`, "body", bound)] : [];
    }),
    ...noteBounds.flatMap((noteBound) => {
      const target = bounds.get(noteBound.note.target);
      return [
        spatialRectClaim(`note:${noteBound.id}`, `note:${noteBound.id}`, "body", noteBound),
        ...target ? [
          spatialPathClaim(
            `note-connector:${noteBound.id}`,
            `note-connector:${noteBound.id}`,
            "boundary",
            stateDiagramNoteConnector(noteBound, target).points
          )
        ] : []
      ];
    })
  );
}
function connectionDirection(from, to) {
  const deltaX = to[0] - from[0];
  const deltaY = to[1] - from[1];
  if (Math.abs(deltaX) >= Math.abs(deltaY) && deltaX !== 0) return deltaX > 0 ? "right" : "left";
  if (deltaY !== 0) return deltaY > 0 ? "down" : "up";
  return "right";
}
function createStateTransitionJunctionPlans(diagram, bounds, renderPlans) {
  const renderPlanByTransition = new Map(renderPlans.map((plan) => [plan.route.transition, plan]));
  return diagram.states.flatMap((state) => {
    const kind = state.kind === "choice" ? "choice" : isHiddenCompositeMarker(state) ? "hidden-composite-marker" : void 0;
    if (!kind) return [];
    const stateBounds = bounds.get(state.id);
    if (!stateBounds) return [];
    const connections = /* @__PURE__ */ new Set();
    const transitions = [];
    for (const transition of diagram.transitions) {
      const renderPlan = renderPlanByTransition.get(transition);
      let connected = false;
      if (transition.to === state.id) {
        const junction = renderPlan?.path.at(-1);
        const neighbor = renderPlan?.path.at(-2);
        if (junction && neighbor) connections.add(connectionDirection(junction, neighbor));
        connected = true;
      }
      if (transition.from === state.id) {
        const neighbor = renderPlan?.path[0];
        if (neighbor) connections.add(connectionDirection([stateBounds.left, stateBounds.top], neighbor));
        connected = true;
      }
      if (connected) transitions.push(transition);
    }
    return [{ state, bounds: stateBounds, connections, transitions, kind }];
  });
}

export { createStateTransitionJunctionPlans, createStateTransitionRenderPlans, createStateTransitionRoutePlans, hasReverseTransition, isStateHorizontalFeedback, measureStateTransitionLabel };
