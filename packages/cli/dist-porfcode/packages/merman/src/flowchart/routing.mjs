import { boundsSidePoint, segmentBetween, segmentSpan, pathThrough, centerCoordinate, shiftPoint, orthogonalPath, pathViaLane, lane, beforeNearestCoordinate, coordinate, keepBefore, keepAfter, afterFarthestCoordinate, advanceCoordinate, oppositeSide, boundsCenter, withCoordinate, snapCoordinate, sideForDirection, orthogonalPathPoints } from '../core/geometry.mjs';
export { directionBetween as flowchartDirectionBetween } from '../core/geometry.mjs';
import { diagramTextWidth } from '../core/text.mjs';
import { flowchartRouteLabelLayout, flowchartEdgeLabelLayout } from './labels.mjs';
import { splitDiagramLines } from '../core/text-lines.mjs';

const BUS_CLEARANCE = 3;
const NODE_CLEARANCE = 2;
const ROUTING_CANDIDATE_BUDGET = 1024;
function isVerticalDirection(direction) {
  return direction === "TB" || direction === "TD" || direction === "BT";
}
function verticalTravel(from, to) {
  return centerCoordinate(to, "y") >= centerCoordinate(from, "y") ? "down" : "up";
}
function isVerticalBackEdge(from, to, direction) {
  return direction === "BT" ? centerCoordinate(to, "y") > centerCoordinate(from, "y") : centerCoordinate(to, "y") < centerCoordinate(from, "y");
}
function isHorizontalBackEdge(from, to, direction) {
  return direction === "RL" ? centerCoordinate(to, "x") > centerCoordinate(from, "x") : centerCoordinate(to, "x") < centerCoordinate(from, "x");
}
function horizontalTravel(from, to, direction) {
  const targetIsRight = centerCoordinate(to, "x") > centerCoordinate(from, "x");
  const targetIsSameOrRight = centerCoordinate(to, "x") >= centerCoordinate(from, "x");
  return direction === "RL" ? targetIsRight ? "right" : "left" : targetIsSameOrRight ? "right" : "left";
}
function isSubgraphBounds(bounds) {
  return "labelSide" in bounds;
}
function clearSubgraphTitlePort(bounds, port, role) {
  if (role !== "source" || !isSubgraphBounds(bounds) || bounds.label.length === 0) return port;
  const connector = flowchartSourceConnector(bounds, port);
  const title = subgraphTitleBounds(bounds);
  const overlapsTitle = connector.y >= title.top && connector.y < title.top + title.height && connector.x >= title.left && connector.x < title.left + title.width;
  if (!overlapsTitle) return port;
  const afterTitleX = title.left + title.width;
  if (afterTitleX <= bounds.left + bounds.width - 2) return { x: afterTitleX, y: port.y };
  if (title.left - 1 >= bounds.left + 1) return { x: title.left - 1, y: port.y };
  return port;
}
function endpointSidePoint(bounds, side, role) {
  return clearSubgraphTitlePort(bounds, boundsSidePoint(bounds, side), role);
}
function verticalBackEdgePath(from, to, leftBoundary) {
  const start = endpointSidePoint(from, "left", "source");
  const end = endpointSidePoint(to, "left", "target");
  const busX = Math.min(
    afterFarthestCoordinate([start, end], "x", "left", BUS_CLEARANCE),
    leftBoundary === void 0 ? Number.POSITIVE_INFINITY : leftBoundary - BUS_CLEARANCE * 2
  );
  return pathViaLane(start, lane("x", busX), end);
}
function verticalForwardEdgePath(from, to) {
  const travel = verticalTravel(from, to);
  const startSide = sideForDirection(travel);
  const endSide = oppositeSide(startSide);
  const sourceCenter = boundsCenter(from);
  const targetCenter = boundsCenter(to);
  const snapped = withCoordinate(
    boundsSidePoint(from, startSide),
    "x",
    snapCoordinate(sourceCenter.x, targetCenter.x, 1)
  );
  const start = clearSubgraphTitlePort(from, snapped, "source");
  const end = endpointSidePoint(to, endSide, "target");
  return orthogonalPath(start, end, { preferredAxis: "y" });
}
function horizontalBackEdgePath(from, to) {
  const start = endpointSidePoint(from, "top", "source");
  const end = endpointSidePoint(to, "top", "target");
  const busY = afterFarthestCoordinate([start, end], "y", "up", BUS_CLEARANCE);
  return pathViaLane(start, lane("y", busY), end);
}
function horizontalEdgePath(from, to, direction) {
  const overlapsHorizontally = from.left < to.left + to.width && to.left < from.left + from.width;
  if (overlapsHorizontally) return verticalForwardEdgePath(from, to);
  if (isHorizontalBackEdge(from, to, direction)) return horizontalBackEdgePath(from, to);
  const travel = horizontalTravel(from, to, direction);
  const startSide = sideForDirection(travel);
  return orthogonalPath(
    endpointSidePoint(from, startSide, "source"),
    endpointSidePoint(to, oppositeSide(startSide), "target"),
    {
      preferredAxis: "x"
    }
  );
}
function selfEdgePath(bounds, laneOffset = 0) {
  const start = endpointSidePoint(bounds, "right", "source");
  const end = endpointSidePoint(bounds, "bottom", "target");
  const rightLaneX = bounds.left + bounds.width + BUS_CLEARANCE + laneOffset;
  const bottomLaneY = bounds.top + bounds.height + 1 + laneOffset;
  return [start, { x: rightLaneX, y: start.y }, { x: rightLaneX, y: bottomLaneY }, { x: end.x, y: bottomLaneY }, end];
}
function parallelEdgePath(from, to, axis, laneCoordinate) {
  if (axis === "y") {
    const start2 = endpointSidePoint(from, "bottom", "source");
    const end2 = endpointSidePoint(to, "bottom", "target");
    return pathViaLane(start2, lane("y", laneCoordinate), end2);
  }
  const start = endpointSidePoint(from, "right", "source");
  const end = endpointSidePoint(to, "right", "target");
  return pathViaLane(start, lane("x", laneCoordinate), end);
}
function labelHeight(edge) {
  return edge.label ? splitDiagramLines(edge.label).length : 0;
}
function rightRenderExtent(route) {
  let right = Math.max(...route.points.map((point) => point.x));
  if (route.edge.label) {
    const label = flowchartRouteLabelLayout(route, diagramTextWidth);
    right = Math.max(right, label.point.x + label.width - 1);
  }
  return right;
}
function parallelLaneAxis(from, to) {
  return Math.abs(to.centerX - from.centerX) >= Math.abs(to.centerY - from.centerY) ? "y" : "x";
}
function edgePath(from, to, direction, leftBoundary) {
  if (from.id === to.id) return selfEdgePath(from);
  if (!isVerticalDirection(direction)) return horizontalEdgePath(from, to, direction);
  const overlapsVertically = from.top < to.top + to.height && to.top < from.top + from.height;
  if (overlapsVertically) {
    const travel = centerCoordinate(to, "x") >= centerCoordinate(from, "x") ? "right" : "left";
    return orthogonalPath(
      endpointSidePoint(from, sideForDirection(travel), "source"),
      endpointSidePoint(to, oppositeSide(sideForDirection(travel)), "target")
    );
  }
  return isVerticalBackEdge(from, to, direction) ? verticalBackEdgePath(from, to, leftBoundary) : verticalForwardEdgePath(from, to);
}
function sourceFanOutLane(sourcePort, targetPorts, axis, travel) {
  const sourceCoordinate = coordinate(sourcePort, axis);
  const unclamped = keepBefore(
    advanceCoordinate(coordinate(sourcePort, axis), travel, BUS_CLEARANCE),
    beforeNearestCoordinate(targetPorts, axis, travel),
    travel
  );
  return keepAfter(unclamped, sourceCoordinate, travel);
}
function reserveFanOutLane(sourcePort, targetPorts, axis, travel, reserved) {
  const preferred = sourceFanOutLane(sourcePort, targetPorts, axis, travel);
  const boundary = beforeNearestCoordinate(targetPorts, axis, travel);
  const source = coordinate(sourcePort, axis);
  const available = (() => {
    let checked = 0;
    for (let offset = 0; offset <= Math.abs(boundary - preferred) && checked < ROUTING_CANDIDATE_BUDGET; offset++) {
      checked++;
      const candidate = advanceCoordinate(preferred, travel, offset);
      if (keepBefore(candidate, boundary, travel) === candidate && keepAfter(candidate, source, travel) === candidate && !reserved.has(candidate)) {
        return candidate;
      }
    }
    for (let offset = 1; offset <= Math.abs(preferred - source) && checked < ROUTING_CANDIDATE_BUDGET; offset++) {
      checked++;
      const candidate = advanceCoordinate(preferred, travel, -offset);
      if (keepBefore(candidate, boundary, travel) === candidate && keepAfter(candidate, source, travel) === candidate && !reserved.has(candidate)) {
        return candidate;
      }
    }
  })();
  const routeLane = available ?? preferred;
  reserved.add(routeLane);
  return routeLane;
}
function targetFanInLane(sourcePorts, targetPort, axis, travel) {
  const targetCoordinate = coordinate(targetPort, axis);
  const unclamped = keepAfter(
    advanceCoordinate(coordinate(targetPort, axis), travel, -BUS_CLEARANCE),
    afterFarthestCoordinate(sourcePorts, axis, travel, NODE_CLEARANCE),
    travel
  );
  return keepBefore(unclamped, advanceCoordinate(targetCoordinate, travel, -1), travel);
}
function portForTravel(bounds, travel, role) {
  const side = role === "source" ? sideForDirection(travel) : oppositeSide(sideForDirection(travel));
  return endpointSidePoint(bounds, side, role);
}
function subgraphContainsMember(subgraphs, subgraph, endpointId) {
  return subgraph.nodeIds.includes(endpointId) || subgraphs.some(
    (child) => child.parentId === subgraph.id && (child.id === endpointId || subgraphContainsMember(subgraphs, child, endpointId))
  );
}
function horizontalForwardRecords(edges, endpoints, direction) {
  const travel = direction === "RL" ? "left" : "right";
  const records = [];
  for (const edge of edges) {
    const source = endpoints.get(edge.from);
    const target = endpoints.get(edge.to);
    if (!source || !target) continue;
    const forward = direction === "RL" ? centerCoordinate(target, "x") < centerCoordinate(source, "x") : centerCoordinate(target, "x") > centerCoordinate(source, "x");
    if (!forward) continue;
    records.push({
      edge,
      sourcePort: portForTravel(source, travel, "source"),
      targetPort: portForTravel(target, travel, "target")
    });
  }
  return records;
}
function verticalForwardRecords(edges, endpoints, direction) {
  const travel = direction === "BT" ? "up" : "down";
  const records = [];
  for (const edge of edges) {
    const source = endpoints.get(edge.from);
    const target = endpoints.get(edge.to);
    if (!source || !target) continue;
    const forward = direction === "BT" ? centerCoordinate(target, "y") < centerCoordinate(source, "y") : centerCoordinate(target, "y") > centerCoordinate(source, "y");
    if (!forward) continue;
    records.push({
      edge,
      sourcePort: portForTravel(source, travel, "source"),
      targetPort: portForTravel(target, travel, "target")
    });
  }
  return records;
}
function horizontalExitSubgraph(diagram, edge) {
  const subgraphs = diagram.subgraphs ?? [];
  for (const subgraph of [...subgraphs].reverse()) {
    if (subgraph.direction !== "LR" && subgraph.direction !== "RL") continue;
    if (subgraph.id === edge.from || subgraph.id === edge.to) continue;
    if (subgraphContainsMember(subgraphs, subgraph, edge.from) && !subgraphContainsMember(subgraphs, subgraph, edge.to))
      return subgraph;
  }
  return void 0;
}
function horizontalEntrySubgraph(diagram, edge) {
  const subgraphs = diagram.subgraphs ?? [];
  for (const subgraph of [...subgraphs].reverse()) {
    if (subgraph.direction !== "LR" && subgraph.direction !== "RL") continue;
    if (subgraph.id === edge.from || subgraph.id === edge.to) continue;
    if (subgraphContainsMember(subgraphs, subgraph, edge.to) && !subgraphContainsMember(subgraphs, subgraph, edge.from))
      return subgraph;
  }
  return void 0;
}
function horizontalSubgraphEntryTravel(subgraph) {
  return subgraph.direction === "RL" ? "left" : "right";
}
function horizontalSubgraphEntryLane(subgraph, subgraphBound) {
  return subgraph.direction === "RL" ? subgraphBound.left + subgraphBound.width + BUS_CLEARANCE : subgraphBound.left - BUS_CLEARANCE;
}
function horizontalSubgraphJoinY(from, targetSubgraphBound) {
  if (from.centerY <= targetSubgraphBound.centerY) {
    const start2 = from.top + from.height;
    const end2 = targetSubgraphBound.top - 1;
    return start2 <= end2 ? Math.floor((start2 + end2) / 2) : start2;
  }
  const start = targetSubgraphBound.top + targetSubgraphBound.height;
  const end = from.top - 1;
  return start <= end ? Math.floor((start + end) / 2) : end;
}
function horizontalSubgraphExitJoinY(from, targetPort, targetBelow) {
  if (targetBelow) {
    const outside2 = from.top + from.height;
    const beforeTarget = targetPort.y - 1;
    const preferred2 = targetPort.y - BUS_CLEARANCE;
    return outside2 <= beforeTarget ? Math.min(Math.max(outside2, preferred2), beforeTarget) : beforeTarget;
  }
  const outside = from.top - 1;
  const afterTarget = targetPort.y + 1;
  const preferred = targetPort.y + BUS_CLEARANCE;
  return afterTarget <= outside ? Math.max(Math.min(outside, preferred), afterTarget) : afterTarget;
}
function groupRecords(records, key) {
  const groups = /* @__PURE__ */ new Map();
  for (const record of records) {
    const groupKey = key(record);
    const group = groups.get(groupKey) ?? [];
    group.push(record);
    groups.set(groupKey, group);
  }
  return groups;
}
function fanRoute(edge, sourcePort, targetPort, routeLane) {
  return { edge, points: pathViaLane(sourcePort, routeLane, targetPort) };
}
function alignClusteredVerticalSources(records) {
  const xs = records.map((record) => record.sourcePort.x);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  if (maxX - minX > 1) return [...records];
  const x = Math.round(xs.reduce((total, value) => total + value, 0) / xs.length);
  return records.map((record) => ({ ...record, sourcePort: { ...record.sourcePort, x } }));
}
function routeHorizontalFanOut(records, endpoints, direction, handled, routes) {
  const reservedBusLanes = /* @__PURE__ */ new Set();
  const targetOwners = /* @__PURE__ */ new Map();
  for (const [sourceId, sourceRecords] of groupRecords(records, (record) => record.edge.from)) {
    if (sourceRecords.length < 2) continue;
    const travel = direction === "RL" ? "left" : "right";
    const sourcePort = sourceRecords[0].sourcePort;
    const targetPorts = sourceRecords.map((record) => record.targetPort);
    const busX = reserveFanOutLane(sourcePort, targetPorts, "x", travel, reservedBusLanes);
    for (const record of sourceRecords) {
      const targetOwner = targetOwners.get(record.edge.to);
      targetOwners.set(record.edge.to, targetOwner ?? sourceId);
      const target = endpoints.get(record.edge.to);
      if (!targetOwner || targetOwner === sourceId || !target) {
        routes.push(fanRoute(record.edge, sourcePort, record.targetPort, lane("x", busX)));
        handled.add(record.edge);
        continue;
      }
      const targetSide = sourcePort.y < record.targetPort.y ? "top" : "bottom";
      const targetPoint = endpointSidePoint(target, targetSide, "target");
      const approach = shiftPoint(targetPoint, targetSide === "top" ? "up" : "down");
      routes.push({
        edge: record.edge,
        points: pathThrough([
          sourcePort,
          { x: busX, y: sourcePort.y },
          { x: busX, y: approach.y },
          approach,
          targetPoint
        ])
      });
      handled.add(record.edge);
    }
  }
}
function routeHorizontalFanIn(records, direction, handled, routes) {
  const unhandledRecords = records.filter((record) => !handled.has(record.edge));
  for (const targetRecords of groupRecords(unhandledRecords, (record) => record.edge.to).values()) {
    if (targetRecords.length < 2) continue;
    const travel = direction === "RL" ? "left" : "right";
    const targetPort = targetRecords[0].targetPort;
    const sourcePorts = targetRecords.map((record) => record.sourcePort);
    const busX = targetFanInLane(sourcePorts, targetPort, "x", travel);
    for (const record of targetRecords) {
      routes.push(fanRoute(record.edge, record.sourcePort, targetPort, lane("x", busX)));
      handled.add(record.edge);
    }
  }
}
function routeVerticalFanOut(records, direction, handled, routes) {
  for (const sourceRecords of groupRecords(records, (record) => record.edge.from).values()) {
    if (sourceRecords.length < 2) continue;
    const travel = direction === "BT" ? "up" : "down";
    const sourcePort = sourceRecords[0].sourcePort;
    const targetPorts = sourceRecords.map((record) => record.targetPort);
    const busY = sourceFanOutLane(sourcePort, targetPorts, "y", travel);
    for (const record of sourceRecords) {
      routes.push(fanRoute(record.edge, sourcePort, record.targetPort, lane("y", busY)));
      handled.add(record.edge);
    }
  }
}
function routeVerticalFanIn(records, direction, handled, routes) {
  const unhandledRecords = records.filter((record) => !handled.has(record.edge));
  for (const unalignedTargetRecords of groupRecords(unhandledRecords, (record) => record.edge.to).values()) {
    const targetRecords = alignClusteredVerticalSources(unalignedTargetRecords);
    if (targetRecords.length < 2) continue;
    const travel = direction === "BT" ? "up" : "down";
    const targetPort = targetRecords[0].targetPort;
    const sourcePorts = targetRecords.map((record) => record.sourcePort);
    const busY = targetFanInLane(sourcePorts, targetPort, "y", travel);
    for (const record of targetRecords) {
      routes.push(fanRoute(record.edge, record.sourcePort, targetPort, lane("y", busY)));
      handled.add(record.edge);
    }
  }
}
function routeParallelEdges(diagram, endpoints, directionForEdge, directionAligned, handled, routes) {
  const groups = groupRecords(diagram.edges, (edge) => `${edge.from}:${edge.to}`);
  for (const edges of groups.values()) {
    if (edges.length < 2) continue;
    const from = endpoints.get(edges[0].from);
    const to = endpoints.get(edges[0].to);
    if (!from || !to) continue;
    if (from.id === to.id) {
      let laneOffset = 0;
      for (const edge of edges) {
        routes.push({ edge, points: selfEdgePath(from, laneOffset) });
        handled.add(edge);
        laneOffset++;
      }
      continue;
    }
    const parallelAxis = directionAligned && isVerticalDirection(directionForEdge(edges[0])) ? "x" : parallelLaneAxis(from, to);
    let previousRoute;
    for (const edge of edges) {
      const height = labelHeight(edge);
      const laneCoordinate = parallelAxis === "x" ? previousRoute ? rightRenderExtent(previousRoute) + NODE_CLEARANCE : Math.max(boundsSidePoint(from, "right").x, boundsSidePoint(to, "right").x) + (directionAligned ? 1 : 0) : previousRoute ? Math.max(...previousRoute.points.map((point) => point.y)) + (height > 1 ? height + 1 : 1) : Math.max(boundsSidePoint(from, "bottom").y, boundsSidePoint(to, "bottom").y) + (height > 1 ? height : 0);
      const route = {
        edge,
        points: parallelEdgePath(from, to, parallelAxis, laneCoordinate),
        labelAxis: parallelAxis === "x" ? "y" : "x"
      };
      routes.push(route);
      handled.add(edge);
      previousRoute = route;
    }
  }
}
function routeHorizontalSubgraphExitFanIn(diagram, endpoints, subgraphBounds, handled, routes) {
  if (!subgraphBounds) return;
  const groups = /* @__PURE__ */ new Map();
  for (const edge of diagram.edges) {
    if (handled.has(edge)) continue;
    const subgraph = horizontalExitSubgraph(diagram, edge);
    const source = endpoints.get(edge.from);
    const target = endpoints.get(edge.to);
    if (!subgraph || !source || !target) continue;
    const key = `${subgraph.id}:${edge.to}`;
    const group = groups.get(key) ?? [];
    group.push({ edge, subgraph, source });
    groups.set(key, group);
  }
  for (const group of groups.values()) {
    const subgraph = group[0].subgraph;
    const subgraphBound = subgraphBounds.get(subgraph.id);
    const target = endpoints.get(group[0].edge.to);
    if (!subgraphBound || !target) continue;
    const travel = subgraph.direction === "RL" ? "left" : "right";
    const busX = subgraph.direction === "RL" ? subgraphBound.left - BUS_CLEARANCE : subgraphBound.left + subgraphBound.width + BUS_CLEARANCE;
    const targetSubgraph = horizontalEntrySubgraph(diagram, group[0].edge);
    const targetSubgraphBound = targetSubgraph ? subgraphBounds.get(targetSubgraph.id) : void 0;
    const targetBelow = target.centerY >= subgraphBound.centerY;
    const targetPort = targetSubgraph ? portForTravel(target, horizontalSubgraphEntryTravel(targetSubgraph), "target") : endpointSidePoint(target, targetBelow ? "top" : "bottom", "target");
    const joinY = targetSubgraphBound ? horizontalSubgraphJoinY(subgraphBound, targetSubgraphBound) : horizontalSubgraphExitJoinY(subgraphBound, targetPort, targetBelow);
    const entryX = targetSubgraph && targetSubgraphBound ? horizontalSubgraphEntryLane(targetSubgraph, targetSubgraphBound) : targetPort.x;
    for (const record of group) {
      const sourcePort = portForTravel(record.source, travel, "source");
      routes.push({
        edge: record.edge,
        points: pathThrough([
          sourcePort,
          { x: busX, y: sourcePort.y },
          { x: busX, y: joinY },
          { x: entryX, y: joinY },
          { x: entryX, y: targetPort.y },
          targetPort
        ])
      });
      handled.add(record.edge);
    }
  }
}
function routeHorizontalSubgraphEntries(diagram, endpoints, subgraphBounds, handled, routes) {
  if (!subgraphBounds) return;
  for (const edge of diagram.edges) {
    if (handled.has(edge)) continue;
    const subgraph = horizontalEntrySubgraph(diagram, edge);
    const subgraphBound = subgraph ? subgraphBounds.get(subgraph.id) : void 0;
    const from = endpoints.get(edge.from);
    const to = endpoints.get(edge.to);
    if (!subgraph || !subgraphBound || !from || !to) continue;
    const targetPort = portForTravel(to, horizontalSubgraphEntryTravel(subgraph), "target");
    const entryX = horizontalSubgraphEntryLane(subgraph, subgraphBound);
    const travel = verticalTravel(from, to);
    const sourcePort = portForTravel(from, travel, "source");
    routes.push({
      edge,
      points: pathThrough([sourcePort, { x: entryX, y: sourcePort.y }, { x: entryX, y: targetPort.y }, targetPort])
    });
    handled.add(edge);
  }
}
function pathIntersectsBounds(points, bounds, allowedContact = void 0) {
  const right = bounds.left + bounds.width - 1;
  const bottom = bounds.top + bounds.height - 1;
  for (let index = 1; index < points.length; index++) {
    const from = points[index - 1];
    const to = points[index];
    if (from.x === to.x) {
      if (from.x < bounds.left || from.x > right) continue;
      const overlapTop = Math.max(Math.min(from.y, to.y), bounds.top);
      const overlapBottom = Math.min(Math.max(from.y, to.y), bottom);
      if (overlapTop > overlapBottom) continue;
      const sourceContact2 = (allowedContact === "source" || allowedContact === "both") && index === 1 && overlapTop === overlapBottom && from.x === points[0].x && overlapTop === points[0].y;
      const targetContact2 = (allowedContact === "target" || allowedContact === "both") && index === points.length - 1 && overlapTop === overlapBottom && to.x === points.at(-1).x && overlapTop === points.at(-1).y;
      if (!sourceContact2 && !targetContact2) return true;
      continue;
    }
    if (from.y < bounds.top || from.y > bottom) continue;
    const overlapLeft = Math.max(Math.min(from.x, to.x), bounds.left);
    const overlapRight = Math.min(Math.max(from.x, to.x), right);
    if (overlapLeft > overlapRight) continue;
    const sourceContact = (allowedContact === "source" || allowedContact === "both") && index === 1 && overlapLeft === overlapRight && overlapLeft === points[0].x && from.y === points[0].y;
    const targetContact = (allowedContact === "target" || allowedContact === "both") && index === points.length - 1 && overlapLeft === overlapRight && overlapLeft === points.at(-1).x && to.y === points.at(-1).y;
    if (!sourceContact && !targetContact) return true;
  }
  return false;
}
function labelIntersectsBounds(label, bounds) {
  if (!label) return false;
  return label.point.x <= bounds.left + bounds.width - 1 && label.point.x + label.width - 1 >= bounds.left && label.point.y <= bounds.top + bounds.height - 1 && label.point.y + label.height - 1 >= bounds.top;
}
function labelIntersectsSubgraphFrame(label, bounds) {
  if (!label) return false;
  const labelRight = label.point.x + label.width - 1;
  const labelBottom = label.point.y + label.height - 1;
  const right = bounds.left + bounds.width - 1;
  const bottom = bounds.top + bounds.height - 1;
  return label.point.x <= right && labelRight >= bounds.left && (label.point.y <= bounds.top && labelBottom >= bounds.top || label.point.y <= bottom && labelBottom >= bottom) || label.point.y <= bottom && labelBottom >= bounds.top && (label.point.x <= bounds.left && labelRight >= bounds.left || label.point.x <= right && labelRight >= right);
}
function routeLength(route) {
  let length = 0;
  for (let index = 1; index < route.points.length; index++) {
    const from = route.points[index - 1];
    const to = route.points[index];
    length += Math.abs(to.x - from.x) + Math.abs(to.y - from.y);
  }
  return length;
}
function labelIntersectsLabels(label, otherLabels) {
  if (!label) return false;
  return otherLabels.some(
    (otherLabel) => labelIntersectsBounds(label, {
      left: otherLabel.point.x,
      top: otherLabel.point.y,
      width: otherLabel.width,
      height: otherLabel.height
    })
  );
}
function labelIntersectsRoutePaths(label, routes) {
  if (!label) return false;
  return label.lines.some((line, lineIndex) => {
    const width = diagramTextWidth(line) - 2;
    if (width <= 0) return false;
    return routes.some(
      (route) => pathIntersectsBounds(route.points, {
        left: label.point.x + 1,
        top: label.point.y + lineIndex,
        width,
        height: 1
      })
    );
  });
}
function routeIntersectsLabels(route, labels) {
  return labels.some(
    (label) => label.lines.some((line, lineIndex) => {
      const width = diagramTextWidth(line) - 2;
      return width > 0 && pathIntersectsBounds(route.points, {
        left: label.point.x + 1,
        top: label.point.y + lineIndex,
        width,
        height: 1
      });
    })
  );
}
function pathsIntersect(left, right) {
  const occupied = new Set(orthogonalPathPoints(left).map((point) => `${point.x}:${point.y}`));
  return orthogonalPathPoints(right).some((point) => occupied.has(`${point.x}:${point.y}`));
}
function endpointDisjoint(left, right) {
  return left.from !== right.from && left.from !== right.to && left.to !== right.from && left.to !== right.to;
}
function endpointConflictsWithRoutes(route, otherRoutes) {
  const source = route.points[0];
  const target = route.points.at(-1);
  if (!source || !target) return false;
  return otherRoutes.some((other) => {
    const otherSource = other.points[0];
    const otherTarget = other.points.at(-1);
    return otherSource && target.x === otherSource.x && target.y === otherSource.y || otherTarget && source.x === otherTarget.x && source.y === otherTarget.y;
  });
}
function pathRunsAlongFrame(points, bounds) {
  const right = bounds.left + bounds.width - 1;
  const bottom = bounds.top + bounds.height - 1;
  for (let index = 1; index < points.length; index++) {
    const segment = segmentBetween(points[index - 1], points[index]);
    if (!segment) continue;
    const span = segmentSpan(segment);
    if (segment.axis === "x" && (segment.from.y === bounds.top || segment.from.y === bottom) && Math.min(span.end, right) > Math.max(span.start, bounds.left)) {
      return true;
    }
    if (segment.axis === "y" && (segment.from.x === bounds.left || segment.from.x === right) && Math.min(span.end, bottom) > Math.max(span.start, bounds.top)) {
      return true;
    }
  }
  return false;
}
function subgraphTitleBounds(bounds) {
  const lines = splitDiagramLines(bounds.label);
  return {
    left: bounds.left + 2,
    top: bounds.labelSide === "top" ? bounds.top : bounds.top + bounds.height - lines.length,
    width: Math.max(...lines.map((line) => diagramTextWidth(` ${line} `))),
    height: lines.length
  };
}
function avoidNodeObstacles(route, routes, bounds, endpoints, subgraphBounds, routeIndex, diagram) {
  const allNodeBounds = [...bounds.values()];
  const allSubgraphBounds = [...subgraphBounds?.values() ?? []];
  const subgraphs = diagram.subgraphs ?? [];
  const contains = (subgraph, endpointId) => subgraphContainsMember(subgraphs, subgraph, endpointId);
  const owner = [...subgraphs].reverse().find((subgraph) => {
    if (!contains(subgraph, route.edge.from) || !contains(subgraph, route.edge.to)) return false;
    const children = subgraphs.filter((child) => child.parentId === subgraph.id);
    return children.some((child) => child.id === route.edge.from || contains(child, route.edge.from)) && children.some((child) => child.id === route.edge.to || contains(child, route.edge.to)) && !children.some(
      (child) => (child.id === route.edge.from || contains(child, route.edge.from)) && (child.id === route.edge.to || contains(child, route.edge.to))
    );
  });
  const ownerBounds = owner ? subgraphBounds?.get(owner.id) : void 0;
  const leavesOwner = (candidate) => Boolean(
    ownerBounds && candidate.points.some(
      (point) => point.x <= ownerBounds.left || point.x >= ownerBounds.left + ownerBounds.width - 1 || point.y <= ownerBounds.top || point.y >= ownerBounds.top + ownerBounds.height - 1
    )
  );
  const otherRoutes = routes.filter((_, index) => index !== routeIndex);
  const otherLabels = otherRoutes.flatMap(
    (otherRoute) => otherRoute.edge.label ? [flowchartRouteLabelLayout(otherRoute, diagramTextWidth)] : []
  );
  const intersectsNode = (candidate) => allNodeBounds.some((bound) => {
    const isSource = bound.id === route.edge.from;
    const isTarget = bound.id === route.edge.to;
    const allowedContact = isSource && isTarget ? "both" : isSource ? "source" : isTarget ? "target" : void 0;
    return pathIntersectsBounds(candidate.points, bound, allowedContact);
  });
  const sourceSubgraph = bounds.has(route.edge.from) ? void 0 : subgraphBounds?.get(route.edge.from);
  const intersectsSourceTitle = (candidate) => {
    if (!sourceSubgraph || sourceSubgraph.label.length === 0 || !candidate.points[0]) return false;
    const connector = flowchartSourceConnector(sourceSubgraph, candidate.points[0]);
    const title = subgraphTitleBounds(sourceSubgraph);
    return connector.y >= title.top && connector.y < title.top + title.height && connector.x >= title.left && connector.x < title.left + title.width;
  };
  const intersectsStructuralObstacle = (candidate) => intersectsNode(candidate) || intersectsSourceTitle(candidate) || allSubgraphBounds.some(
    (bound) => pathRunsAlongFrame(candidate.points, bound) || bound.label.length > 0 && pathIntersectsBounds(candidate.points, subgraphTitleBounds(bound))
  );
  const intersectsRoutingObstacle = (candidate) => intersectsStructuralObstacle(candidate) || endpointConflictsWithRoutes(candidate, otherRoutes) || otherRoutes.some(
    (other) => endpointDisjoint(candidate.edge, other.edge) && pathsIntersect(candidate.points, other.points)
  );
  const intersectsObstacle = (candidate) => {
    const label = candidate.edge.label ? flowchartRouteLabelLayout(candidate, diagramTextWidth) : void 0;
    return leavesOwner(candidate) || intersectsRoutingObstacle(candidate) || allNodeBounds.some((bound) => labelIntersectsBounds(label, bound)) || allSubgraphBounds.some((bound) => labelIntersectsSubgraphFrame(label, bound)) || labelIntersectsLabels(label, otherLabels) || labelIntersectsRoutePaths(label, otherRoutes) || routeIntersectsLabels(candidate, otherLabels);
  };
  if (!intersectsObstacle(route)) return route;
  const from = endpoints.get(route.edge.from);
  const to = endpoints.get(route.edge.to);
  if (!from || !to) return route;
  const routingBounds = [...allNodeBounds, ...allSubgraphBounds];
  const rightBusX = Math.max(...routingBounds.map((bound) => bound.left + bound.width - 1)) + BUS_CLEARANCE;
  const leftBusX = Math.min(...routingBounds.map((bound) => bound.left)) - BUS_CLEARANCE;
  const topBusY = Math.min(...routingBounds.map((bound) => bound.top)) - BUS_CLEARANCE;
  const bottomBusY = Math.max(...routingBounds.map((bound) => bound.top + bound.height - 1)) + BUS_CLEARANCE;
  const rightBusXs = [
    .../* @__PURE__ */ new Set([
      rightBusX,
      ...ownerBounds ? [ownerBounds.left + ownerBounds.width - 2] : [],
      ...otherLabels.map((label) => Math.max(rightBusX, label.point.x + label.width - 1 + NODE_CLEARANCE))
    ])
  ].sort((left, right) => left - right);
  const leftBusXs = [
    .../* @__PURE__ */ new Set([
      leftBusX,
      ...ownerBounds ? [ownerBounds.left + 1] : [],
      ...otherLabels.map((label) => Math.min(leftBusX, label.point.x - NODE_CLEARANCE))
    ])
  ].sort((left, right) => right - left);
  const topBusYs = [
    .../* @__PURE__ */ new Set([
      topBusY,
      ...ownerBounds ? [ownerBounds.top + 1] : [],
      ...otherLabels.map((label) => Math.min(topBusY, label.point.y - NODE_CLEARANCE))
    ])
  ].sort((left, right) => right - left);
  const bottomBusYs = [
    .../* @__PURE__ */ new Set([
      bottomBusY,
      ...ownerBounds ? [ownerBounds.top + ownerBounds.height - 2] : [],
      ...otherLabels.map((label) => Math.max(bottomBusY, label.point.y + label.height - 1 + NODE_CLEARANCE))
    ])
  ].sort((left, right) => left - right);
  const busLimit = Math.max(1, Math.floor(Math.sqrt(ROUTING_CANDIDATE_BUDGET / 4)));
  const candidateLeftBusXs = leftBusXs.length > busLimit ? leftBusXs.slice(0, busLimit) : leftBusXs;
  const candidateRightBusXs = rightBusXs.length > busLimit ? rightBusXs.slice(0, busLimit) : rightBusXs;
  const candidateTopBusYs = topBusYs.length > busLimit ? topBusYs.slice(0, busLimit) : topBusYs;
  const candidateBottomBusYs = bottomBusYs.length > busLimit ? bottomBusYs.slice(0, busLimit) : bottomBusYs;
  const buses = [
    ...candidateLeftBusXs.map((coordinate2) => lane("x", coordinate2)),
    ...candidateRightBusXs.map((coordinate2) => lane("x", coordinate2)),
    ...candidateTopBusYs.map((coordinate2) => lane("y", coordinate2)),
    ...candidateBottomBusYs.map((coordinate2) => lane("y", coordinate2))
  ];
  const routeViaBus = (start, targetSide, bus) => {
    const end = boundsSidePoint(to, targetSide);
    const approach = shiftPoint(
      end,
      targetSide === "left" ? "left" : targetSide === "right" ? "right" : targetSide === "top" ? "up" : "down"
    );
    return {
      ...route,
      labelAxis: route.labelAxis === void 0 ? void 0 : bus.axis === "x" ? "y" : "x",
      points: bus.axis === "x" ? pathThrough([start, { x: bus.coordinate, y: start.y }, { x: bus.coordinate, y: approach.y }, approach, end]) : pathThrough([
        start,
        { x: start.x, y: bus.coordinate },
        { x: approach.x, y: bus.coordinate },
        approach,
        end
      ])
    };
  };
  const selfLoops = from.id !== to.id ? [] : [
    ...candidateRightBusXs.flatMap(
      (busX) => candidateBottomBusYs.map(
        (busY) => ({
          ...route,
          points: pathThrough([
            boundsSidePoint(from, "right"),
            { x: busX, y: from.centerY },
            { x: busX, y: busY },
            { x: from.centerX, y: busY },
            boundsSidePoint(from, "bottom")
          ])
        })
      )
    ),
    ...candidateBottomBusYs.flatMap(
      (busY) => candidateLeftBusXs.map(
        (busX) => ({
          ...route,
          points: pathThrough([
            boundsSidePoint(from, "bottom"),
            { x: from.centerX, y: busY },
            { x: busX, y: busY },
            { x: busX, y: from.centerY },
            boundsSidePoint(from, "left")
          ])
        })
      )
    ),
    ...candidateLeftBusXs.flatMap(
      (busX) => candidateTopBusYs.map(
        (busY) => ({
          ...route,
          points: pathThrough([
            boundsSidePoint(from, "left"),
            { x: busX, y: from.centerY },
            { x: busX, y: busY },
            { x: from.centerX, y: busY },
            boundsSidePoint(from, "top")
          ])
        })
      )
    ),
    ...candidateTopBusYs.flatMap(
      (busY) => candidateRightBusXs.map(
        (busX) => ({
          ...route,
          points: pathThrough([
            boundsSidePoint(from, "top"),
            { x: from.centerX, y: busY },
            { x: busX, y: busY },
            { x: busX, y: from.centerY },
            boundsSidePoint(from, "right")
          ])
        })
      )
    )
  ];
  const targetSides = ["left", "right", "top", "bottom"];
  const shortest = (candidates, accept) => candidates.filter(accept).sort((left, right) => routeLength(left) - routeLength(right))[0];
  if (from.id === to.id)
    return shortest(selfLoops, (candidate) => !intersectsObstacle(candidate)) ?? shortest(selfLoops, (candidate) => !intersectsStructuralObstacle(candidate)) ?? route;
  const currentTargetSide = sideForOutsidePoint(to, route.points.at(-1));
  const preservedTargets = buses.map((bus) => routeViaBus(route.points[0], currentTargetSide, bus));
  const sameSides = [
    ...candidateRightBusXs.map(
      (busX) => ({
        ...route,
        labelAxis: route.labelAxis === void 0 ? void 0 : "y",
        points: pathViaLane(
          endpointSidePoint(from, "right", "source"),
          lane("x", busX),
          endpointSidePoint(to, "right", "target")
        )
      })
    ),
    ...candidateLeftBusXs.map(
      (busX) => ({
        ...route,
        labelAxis: route.labelAxis === void 0 ? void 0 : "y",
        points: pathViaLane(
          endpointSidePoint(from, "left", "source"),
          lane("x", busX),
          endpointSidePoint(to, "left", "target")
        )
      })
    ),
    ...candidateTopBusYs.map(
      (busY) => ({
        ...route,
        labelAxis: route.labelAxis === void 0 ? void 0 : "x",
        points: pathViaLane(
          endpointSidePoint(from, "top", "source"),
          lane("y", busY),
          endpointSidePoint(to, "top", "target")
        )
      })
    ),
    ...candidateBottomBusYs.map(
      (busY) => ({
        ...route,
        labelAxis: route.labelAxis === void 0 ? void 0 : "x",
        points: pathViaLane(
          endpointSidePoint(from, "bottom", "source"),
          lane("y", busY),
          endpointSidePoint(to, "bottom", "target")
        )
      })
    )
  ];
  const preservedSources = targetSides.flatMap(
    (targetSide) => buses.map((bus) => routeViaBus(route.points[0], targetSide, bus))
  );
  const attachments = targetSides.flatMap(
    (sourceSide) => targetSides.flatMap(
      (targetSide) => buses.map((bus) => routeViaBus(endpointSidePoint(from, sourceSide, "source"), targetSide, bus))
    )
  );
  if (subgraphBounds) {
    return shortest(preservedTargets, (candidate) => !intersectsObstacle(candidate)) ?? shortest(sameSides, (candidate) => !intersectsObstacle(candidate)) ?? shortest(preservedSources, (candidate) => !intersectsObstacle(candidate)) ?? shortest(attachments, (candidate) => !intersectsObstacle(candidate)) ?? shortest(preservedSources, (candidate) => !intersectsStructuralObstacle(candidate)) ?? shortest(attachments, (candidate) => !intersectsStructuralObstacle(candidate)) ?? route;
  }
  return sameSides.find((candidate) => !intersectsObstacle(candidate)) ?? shortest(preservedTargets, (candidate) => !intersectsObstacle(candidate)) ?? attachments.find((candidate) => !intersectsObstacle(candidate)) ?? shortest(preservedSources, (candidate) => !intersectsObstacle(candidate)) ?? shortest(attachments, (candidate) => !intersectsStructuralObstacle(candidate)) ?? shortest(preservedSources, (candidate) => !intersectsStructuralObstacle(candidate)) ?? route;
}
function avoidLabelOverlap(route, otherRoutes, bounds, endpoints, subgraphBounds, targetWidth, includeLabelWidth = true) {
  if (!route.edge.label) return route;
  const nodeBounds = [...bounds.values()];
  const frameBounds = [...subgraphBounds?.values() ?? []];
  const otherLabels = otherRoutes.flatMap(
    (other) => other.edge.label ? [flowchartRouteLabelLayout(other, diagramTextWidth)] : []
  );
  const otherConnectorBounds = otherRoutes.flatMap((other) => {
    const source = endpoints.get(other.edge.from);
    const sourcePoint = other.points[0];
    if (!source || !sourcePoint) return [];
    const connector = flowchartSourceConnector(source, sourcePoint);
    return [
      { left: connector.x, top: connector.y, width: 1, height: 1 },
      { left: sourcePoint.x, top: sourcePoint.y, width: 1, height: 1 }
    ];
  });
  const hasParallelRoute = otherRoutes.some(
    (other) => other.edge.from === route.edge.from && other.edge.to === route.edge.to
  );
  const intersectsObstacle = (label) => targetWidth !== void 0 && (hasParallelRoute || !includeLabelWidth ? label.point.x > targetWidth : label.point.x + label.width > targetWidth) || nodeBounds.some((bound) => labelIntersectsBounds(label, bound)) || frameBounds.some((bound) => labelIntersectsSubgraphFrame(label, bound)) || labelIntersectsLabels(label, otherLabels) || labelIntersectsRoutePaths(label, otherRoutes) || otherConnectorBounds.some((bound) => labelIntersectsBounds(label, bound));
  const current = flowchartRouteLabelLayout(route, diagramTextWidth);
  if (!intersectsObstacle(current)) return route;
  const seen = /* @__PURE__ */ new Set();
  let remaining = ROUTING_CANDIDATE_BUDGET;
  const available = (candidate) => {
    remaining--;
    const key = `${candidate.x}:${candidate.y}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return !intersectsObstacle({ ...current, point: candidate });
  };
  for (let index = 1; index < route.points.length && remaining > 0; index++) {
    const segment = segmentBetween(route.points[index - 1], route.points[index]);
    if (!segment) continue;
    const label = flowchartEdgeLabelLayout(route.points, route.edge.label, diagramTextWidth, route.labelAxis, index - 1);
    const fixed = segment.axis === "y" ? [label.point, { x: segment.from.x - label.width, y: label.point.y }] : [
      label.point,
      { x: label.point.x, y: segment.from.y - label.height },
      { x: label.point.x, y: segment.from.y + 1 }
    ];
    for (const candidate of fixed) {
      if (remaining <= 0) return route;
      if (available(candidate)) return { ...route, labelPoint: candidate };
    }
    if (segment.axis === "y") {
      const bottom = Math.max(segment.from.y, segment.to.y) - label.height + 1;
      for (let y = Math.min(segment.from.y, segment.to.y); y <= bottom && remaining > 0; y++) {
        for (const x of [segment.from.x + 1, segment.from.x - label.width]) {
          const candidate = { x, y };
          if (available(candidate)) return { ...route, labelPoint: candidate };
          if (remaining <= 0) return route;
        }
      }
      continue;
    }
    const right = Math.max(segment.from.x, segment.to.x) - label.width + 1;
    for (let x = Math.min(segment.from.x, segment.to.x); x <= right && remaining > 0; x++) {
      for (const y of [segment.from.y, segment.from.y - label.height, segment.from.y + 1]) {
        const candidate = { x, y };
        if (available(candidate)) return { ...route, labelPoint: candidate };
        if (remaining <= 0) return route;
      }
    }
  }
  if (targetWidth !== void 0 && includeLabelWidth && current.point.x + current.width > targetWidth) {
    const x = Math.max(0, targetWidth - current.width);
    for (let distance = 0; distance < 100; distance++) {
      for (const y of distance === 0 ? [current.point.y] : [current.point.y - distance, current.point.y + distance]) {
        if (y < 0 || intersectsObstacle({ ...current, point: { x, y } })) continue;
        return { ...route, labelPoint: { x, y } };
      }
    }
  }
  return route;
}
function routeFlowchartEdges(diagram, bounds, directionForEdge = () => diagram.direction, subgraphBounds, targetWidth, directionAligned = false, lockedRoutes) {
  const routedDiagram = { ...diagram, edges: diagram.edges.filter((edge) => !edge.orderOnly) };
  const endpoints = new Map([
    ...subgraphBounds ? [...subgraphBounds] : [],
    ...bounds
  ]);
  const handled = /* @__PURE__ */ new Set();
  const routes = [];
  if (lockedRoutes) {
    for (const [edge, route] of lockedRoutes) {
      routes.push(route);
      handled.add(edge);
    }
  }
  const leftBoundary = subgraphBounds ? Math.min(...[...bounds.values(), ...subgraphBounds.values()].map((bound) => bound.left)) : void 0;
  routeParallelEdges(routedDiagram, endpoints, directionForEdge, directionAligned, handled, routes);
  for (const direction of ["LR", "RL"]) {
    const horizontalEdges = routedDiagram.edges.filter(
      (edge) => !handled.has(edge) && directionForEdge(edge) === direction
    );
    if (horizontalEdges.length === 0) continue;
    const records = horizontalForwardRecords(horizontalEdges, endpoints, direction);
    routeHorizontalFanOut(records, endpoints, direction, handled, routes);
    routeHorizontalFanIn(records, direction, handled, routes);
  }
  routeHorizontalSubgraphExitFanIn(routedDiagram, endpoints, subgraphBounds, handled, routes);
  routeHorizontalSubgraphEntries(routedDiagram, endpoints, subgraphBounds, handled, routes);
  for (const direction of ["TD", "TB", "BT"]) {
    const verticalEdges = routedDiagram.edges.filter(
      (edge) => !handled.has(edge) && directionForEdge(edge) === direction
    );
    if (verticalEdges.length === 0) continue;
    const records = verticalForwardRecords(verticalEdges, endpoints, direction);
    routeVerticalFanOut(records, direction, handled, routes);
    routeVerticalFanIn(records, direction, handled, routes);
  }
  for (const edge of routedDiagram.edges) {
    if (handled.has(edge)) continue;
    const from = endpoints.get(edge.from);
    const to = endpoints.get(edge.to);
    if (!from || !to) continue;
    routes.push({ edge, points: edgePath(from, to, directionForEdge(edge), leftBoundary) });
  }
  for (let index = routes.length - 1; index >= 0; index--) {
    if (lockedRoutes?.has(routes[index].edge)) continue;
    routes[index] = avoidNodeObstacles(routes[index], routes, bounds, endpoints, subgraphBounds, index, routedDiagram);
  }
  const subgraphs = diagram.subgraphs ?? [];
  const subgraphById = new Map(subgraphs.map((subgraph) => [subgraph.id, subgraph]));
  const containers = (id) => {
    const ids = /* @__PURE__ */ new Set();
    const directSubgraph = subgraphById.get(id);
    let current = directSubgraph ? directSubgraph.parentId ? subgraphById.get(directSubgraph.parentId) : void 0 : subgraphs.find((subgraph) => subgraph.nodeIds.includes(id));
    while (current) {
      ids.add(current.id);
      current = current.parentId ? subgraphById.get(current.parentId) : void 0;
    }
    return ids;
  };
  const groupedLabelEdge = (edge) => {
    const fromContainers = containers(edge.from);
    if (![...containers(edge.to)].some((id) => fromContainers.has(id))) return false;
    const targets = new Set(
      routedDiagram.edges.filter((candidate) => candidate.label && candidate.from === edge.from).map((candidate) => candidate.to)
    );
    const sources = new Set(
      routedDiagram.edges.filter((candidate) => candidate.label && candidate.to === edge.to).map((candidate) => candidate.from)
    );
    return targets.size > 1 || sources.size > 1;
  };
  return routes.reduce((resolved, route, index) => {
    if (lockedRoutes?.has(route.edge)) return [...resolved, route];
    const grouped = groupedLabelEdge(route.edge);
    return [
      ...resolved,
      avoidLabelOverlap(
        route,
        [...resolved, ...routes.slice(index + 1)],
        bounds,
        endpoints,
        subgraphBounds,
        targetWidth !== void 0 && subgraphs.length > 0 && grouped ? Math.max(1, targetWidth - 5) : targetWidth,
        subgraphs.length === 0 || grouped
      )
    ];
  }, []);
}
function avoidFlowchartFrameBorders(routes, bounds, subgraphBounds) {
  const endpoints = new Map([...subgraphBounds, ...bounds]);
  const inside = (node, frame) => node.id !== frame.id && node.left >= frame.left && node.top >= frame.top && node.left + node.width <= frame.left + frame.width && node.top + node.height <= frame.top + frame.height;
  for (const route of routes) {
    const source = endpoints.get(route.edge.from);
    const target = endpoints.get(route.edge.to);
    for (const frame of subgraphBounds.values()) {
      const inward = Boolean(source && target && inside(source, frame) && inside(target, frame));
      const right = frame.left + frame.width - 1;
      const bottom = frame.top + frame.height - 1;
      const points = [route.points[0]];
      for (let index = 1; index < route.points.length; index++) {
        const from = route.points[index - 1];
        const to = route.points[index];
        const segment = segmentBetween(from, to);
        if (!segment) continue;
        const span = segmentSpan(segment);
        const horizontalSide = segment.axis === "x" && Math.min(span.end, right) > Math.max(span.start, frame.left) ? segment.from.y === frame.top ? "top" : segment.from.y === bottom ? "bottom" : void 0 : void 0;
        const verticalSide = segment.axis === "y" && Math.min(span.end, bottom) > Math.max(span.start, frame.top) ? segment.from.x === frame.left ? "left" : segment.from.x === right ? "right" : void 0 : void 0;
        if (!horizontalSide && !verticalSide) {
          points.push(to);
          continue;
        }
        const offset = horizontalSide ? horizontalSide === "top" ? frame.top + (inward ? 1 : -1) : bottom + (inward ? -1 : 1) : verticalSide === "left" ? frame.left + (inward ? 1 : -1) : right + (inward ? -1 : 1);
        if (horizontalSide) points.push({ x: from.x, y: offset }, { x: to.x, y: offset }, to);
        else points.push({ x: offset, y: from.y }, { x: offset, y: to.y }, to);
      }
      route.points = pathThrough(points);
    }
  }
}
function sideForOutsidePoint(bounds, sourcePoint) {
  if (sourcePoint.x < bounds.left) return "left";
  if (sourcePoint.x >= bounds.left + bounds.width) return "right";
  if (sourcePoint.y < bounds.top) return "top";
  return "bottom";
}
function connectorChar(side) {
  switch (side) {
    case "left":
      return "┤";
    case "right":
      return "├";
    case "top":
      return "┴";
    case "bottom":
      return "┬";
  }
}
function flowchartSourceConnector(from, sourcePoint) {
  const side = sideForOutsidePoint(from, sourcePoint);
  const connector = boundsSidePoint(from, side, "border");
  return {
    x: side === "top" || side === "bottom" ? sourcePoint.x : connector.x,
    y: side === "left" || side === "right" ? sourcePoint.y : connector.y,
    char: connectorChar(side)
  };
}

export { avoidFlowchartFrameBorders, flowchartSourceConnector, routeFlowchartEdges };
