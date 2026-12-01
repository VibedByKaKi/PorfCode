const DIRECTION_AXIS = {
  left: "x",
  right: "x",
  up: "y",
  down: "y"
};
const DIRECTION_SIGN = {
  left: -1,
  right: 1,
  up: -1,
  down: 1
};
const DIRECTION_SIDE = {
  left: "left",
  right: "right",
  up: "top",
  down: "bottom"
};
const OPPOSITE_SIDE = {
  left: "right",
  right: "left",
  top: "bottom",
  bottom: "top"
};
function point(x, y) {
  return { x, y };
}
function diagramBoundsFromRect(left, top, width, height) {
  return {
    left,
    top,
    width,
    height,
    centerX: left + Math.floor(width / 2),
    centerY: top + Math.floor(height / 2)
  };
}
function translateDiagramBounds(bounds, dx, dy) {
  bounds.left += dx;
  bounds.top += dy;
  bounds.centerX += dx;
  bounds.centerY += dy;
}
function diagramBoundsFromBounds(bounds) {
  if (bounds.length === 0) return void 0;
  const left = Math.min(...bounds.map((bound) => bound.left));
  const top = Math.min(...bounds.map((bound) => bound.top));
  const right = Math.max(...bounds.map((bound) => bound.left + bound.width));
  const bottom = Math.max(...bounds.map((bound) => bound.top + bound.height));
  return diagramBoundsFromRect(left, top, right - left, bottom - top);
}
function diagramBoundsFromPoints(points) {
  if (points.length === 0) return void 0;
  const left = Math.min(...points.map((point2) => point2.x));
  const top = Math.min(...points.map((point2) => point2.y));
  const right = Math.max(...points.map((point2) => point2.x));
  const bottom = Math.max(...points.map((point2) => point2.y));
  return diagramBoundsFromRect(left, top, right - left + 1, bottom - top + 1);
}
function coordinate(point2, axis) {
  return point2[axis];
}
function withCoordinate(point2, axis, value) {
  return axis === "x" ? { x: value, y: point2.y } : { x: point2.x, y: value };
}
function shiftPoint(point2, direction, distance = 1) {
  switch (direction) {
    case "left":
      return { x: point2.x - distance, y: point2.y };
    case "right":
      return { x: point2.x + distance, y: point2.y };
    case "up":
      return { x: point2.x, y: point2.y - distance };
    case "down":
      return { x: point2.x, y: point2.y + distance };
  }
}
function clampPoint(point2, min = { x: 0, y: 0 }) {
  return { x: Math.max(min.x, point2.x), y: Math.max(min.y, point2.y) };
}
function samePoint(left, right) {
  return left.x === right.x && left.y === right.y;
}
function directionAxis(direction) {
  return DIRECTION_AXIS[direction];
}
function directionSign(direction) {
  return DIRECTION_SIGN[direction];
}
function sideForDirection(direction) {
  return DIRECTION_SIDE[direction];
}
function oppositeSide(side) {
  return OPPOSITE_SIDE[side];
}
function directionBetween(from, to) {
  if (from.y === to.y) {
    if (to.x > from.x) return "right";
    if (to.x < from.x) return "left";
  }
  if (from.x === to.x) {
    if (to.y > from.y) return "down";
    if (to.y < from.y) return "up";
  }
  return void 0;
}
function boundsCenter(bounds) {
  return point(bounds.centerX, bounds.centerY);
}
function boundsSidePoint(bounds, side, surface = "outside") {
  switch (side) {
    case "left":
      return point(bounds.left - (surface === "outside" ? 1 : 0), bounds.centerY);
    case "right":
      return point(bounds.left + bounds.width - (surface === "outside" ? 0 : 1), bounds.centerY);
    case "top":
      return point(bounds.centerX, bounds.top - (surface === "outside" ? 1 : 0));
    case "bottom":
      return point(bounds.centerX, bounds.top + bounds.height - (surface === "outside" ? 0 : 1));
  }
}
function centerCoordinate(bounds, axis) {
  return axis === "x" ? bounds.centerX : bounds.centerY;
}
function snapCoordinate(source, target, tolerance) {
  return Math.abs(source - target) <= tolerance ? target : source;
}
function pathThrough(points) {
  const path = [];
  for (const next of points) {
    if (!path.length || !samePoint(path[path.length - 1], next)) path.push(point(next.x, next.y));
  }
  return path;
}
function lane(axis, coordinate2) {
  return { axis, coordinate: coordinate2 };
}
function pathViaLane(start, routeLane, end) {
  return pathThrough([
    start,
    withCoordinate(start, routeLane.axis, routeLane.coordinate),
    withCoordinate(end, routeLane.axis, routeLane.coordinate),
    end
  ]);
}
function dominantAxis(start, end) {
  return Math.abs(end.x - start.x) >= Math.abs(end.y - start.y) ? "x" : "y";
}
function terminalLane(start, end, axis, terminalClearance) {
  const startCoordinate = coordinate(start, axis);
  const endCoordinate = coordinate(end, axis);
  const delta = endCoordinate - startCoordinate;
  const sign = Math.sign(delta);
  if (sign === 0) return endCoordinate;
  return endCoordinate - sign * Math.min(terminalClearance, Math.max(1, Math.abs(delta) - 1));
}
function orthogonalPath(start, end, options = {}) {
  if (start.x === end.x || start.y === end.y) return pathThrough([start, end]);
  const laneAxis = options.preferredAxis ?? dominantAxis(start, end);
  return pathViaLane(start, lane(laneAxis, terminalLane(start, end, laneAxis, options.terminalClearance ?? 4)), end);
}
function segmentBetween(from, to) {
  const direction = directionBetween(from, to);
  if (!direction) return void 0;
  return {
    from,
    to,
    axis: directionAxis(direction),
    direction,
    length: Math.abs(coordinate(to, directionAxis(direction)) - coordinate(from, directionAxis(direction)))
  };
}
function walkOrthogonalSegment(from, to, includeStart, visit) {
  const direction = directionBetween(from, to);
  if (!direction) return;
  const dx = direction === "right" ? 1 : direction === "left" ? -1 : 0;
  const dy = direction === "down" ? 1 : direction === "up" ? -1 : 0;
  let cursor = includeStart ? from : point(from.x + dx, from.y + dy);
  while (!samePoint(cursor, to)) {
    if (visit(cursor) === false) return;
    cursor = point(cursor.x + dx, cursor.y + dy);
  }
}
function orthogonalPathPoints(points) {
  const path = [];
  for (let index = 1; index < points.length; index++) {
    const from = points[index - 1];
    const to = points[index];
    const direction = directionBetween(from, to);
    if (!direction) continue;
    const dx = direction === "right" ? 1 : direction === "left" ? -1 : 0;
    const dy = direction === "down" ? 1 : direction === "up" ? -1 : 0;
    let cursor = path.length === 0 ? point(from.x, from.y) : point(from.x + dx, from.y + dy);
    while (true) {
      path.push(cursor);
      if (samePoint(cursor, to)) break;
      cursor = point(cursor.x + dx, cursor.y + dy);
    }
  }
  return path;
}
function orderedSpan(left, right) {
  return left <= right ? { start: left, end: right } : { start: right, end: left };
}
function segmentSpan(segment) {
  return orderedSpan(coordinate(segment.from, segment.axis), coordinate(segment.to, segment.axis));
}
function pointOnSegment(segment, coordinateValue) {
  return withCoordinate(segment.from, segment.axis, coordinateValue);
}
function insetSpan(span, amount) {
  return { start: span.start + amount, end: span.end - amount };
}
function spanCapacity(span) {
  return Math.max(0, span.end - span.start + 1);
}
function centeredSpanStart(span, width) {
  return span.start + Math.floor((spanCapacity(span) - width) / 2);
}
function midpoint(span) {
  return Math.round((span.start + span.end) / 2);
}
function advanceCoordinate(origin, direction, distance) {
  return origin + directionSign(direction) * distance;
}
function beforeNearestCoordinate(points, axis, direction, clearance) {
  const coordinates = points.map((point2) => coordinate(point2, axis));
  const nearest = directionSign(direction) > 0 ? Math.min(...coordinates) : Math.max(...coordinates);
  return advanceCoordinate(nearest, direction, -2);
}
function afterFarthestCoordinate(points, axis, direction, clearance) {
  const coordinates = points.map((point2) => coordinate(point2, axis));
  const farthest = directionSign(direction) > 0 ? Math.max(...coordinates) : Math.min(...coordinates);
  return advanceCoordinate(farthest, direction, clearance);
}
function keepBefore(preferred, boundary, direction) {
  return directionSign(direction) > 0 ? Math.min(preferred, boundary) : Math.max(preferred, boundary);
}
function keepAfter(preferred, boundary, direction) {
  return directionSign(direction) > 0 ? Math.max(preferred, boundary) : Math.min(preferred, boundary);
}

export { advanceCoordinate, afterFarthestCoordinate, beforeNearestCoordinate, boundsCenter, boundsSidePoint, centerCoordinate, centeredSpanStart, clampPoint, coordinate, diagramBoundsFromBounds, diagramBoundsFromPoints, diagramBoundsFromRect, directionAxis, directionBetween, directionSign, insetSpan, keepAfter, keepBefore, lane, midpoint, oppositeSide, orderedSpan, orthogonalPath, orthogonalPathPoints, pathThrough, pathViaLane, point, pointOnSegment, samePoint, segmentBetween, segmentSpan, shiftPoint, sideForDirection, snapCoordinate, spanCapacity, translateDiagramBounds, walkOrthogonalSegment, withCoordinate };
