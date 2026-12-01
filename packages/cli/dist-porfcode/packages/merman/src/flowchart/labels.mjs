import { point, segmentBetween, shiftPoint, clampPoint, insetSpan, segmentSpan, spanCapacity, centeredSpanStart, pointOnSegment, midpoint } from '../core/geometry.mjs';
import { padDiagramLabelLine, measureDiagramLabelWidth } from '../core/text.mjs';
import { splitDiagramLines } from '../core/text-lines.mjs';

const LABEL_BUS_CLEARANCE = 3;
const LABEL_NODE_CLEARANCE = 2;
const LABEL_LINE_CLEARANCE = 2;
const LABEL_TERMINAL_CLEARANCE = 1;
function flowchartLabelText(label) {
  return padDiagramLabelLine(label);
}
function flowchartLabelWidth(label, measure) {
  return measureDiagramLabelWidth(label, measure);
}
function minimumInlineLabelLength(labelWidth) {
  return labelWidth + LABEL_LINE_CLEARANCE * 2 - 1;
}
function flowchartHorizontalLabelRankGap(labelWidth) {
  return minimumInlineLabelLength(labelWidth) + LABEL_BUS_CLEARANCE + 1;
}
function flowchartVerticalBranchLabelGap(labelWidth) {
  return minimumInlineLabelLength(labelWidth) + LABEL_BUS_CLEARANCE + LABEL_NODE_CLEARANCE;
}
function inlineLabelSlot(segment, labelWidth) {
  const slot = insetSpan(segmentSpan(segment), LABEL_LINE_CLEARANCE);
  return { x: centeredSpanStart(slot, labelWidth), fits: spanCapacity(slot) >= labelWidth };
}
function segmentLabelPoint(segment, labelWidth, labelHeight) {
  if (segment.axis === "x") {
    const slot2 = inlineLabelSlot(segment, labelWidth);
    if (labelHeight === 1 && slot2.fits) return point(slot2.x, segment.from.y);
    if (labelHeight > 1) {
      return shiftPoint(point(slot2.x, segment.from.y), "up", labelHeight);
    }
    return clampPoint(shiftPoint(shiftPoint(segment.from, segment.direction, LABEL_LINE_CLEARANCE), "up", labelHeight));
  }
  const slot = insetSpan(segmentSpan(segment), LABEL_TERMINAL_CLEARANCE);
  if (spanCapacity(slot) >= labelHeight) {
    return clampPoint(point(segment.from.x + 1, centeredSpanStart(slot, labelHeight)));
  }
  const center = shiftPoint(pointOnSegment(segment, midpoint(segmentSpan(segment))), "right");
  return clampPoint(shiftPoint(center, "up", Math.floor((labelHeight - 1) / 2)));
}
function bestLabelSegment(points, labelWidth, preferredAxis, preferredSegment) {
  const segments = points.slice(1).flatMap((to, index) => {
    const segment = segmentBetween(points[index], to);
    return segment ? [segment] : [];
  });
  if (preferredSegment !== void 0 && segments[preferredSegment]) return segments[preferredSegment];
  const preferred = preferredAxis ? segments.find((segment) => segment.axis === preferredAxis) : void 0;
  if (preferred) return preferred;
  let roomyHorizontal;
  let verticalBus;
  let longest;
  for (const segment of segments) {
    if (!roomyHorizontal && segment.axis === "x" && inlineLabelSlot(segment, labelWidth).fits) roomyHorizontal = segment;
    if (!verticalBus && segment.axis === "y") verticalBus = segment;
    if (!longest || segment.length > longest.length) longest = segment;
  }
  return roomyHorizontal ?? verticalBus ?? longest;
}
function flowchartLabelPoint(points, labelWidth, labelHeight, preferredAxis, preferredSegment) {
  const segment = bestLabelSegment(points, labelWidth, preferredAxis, preferredSegment);
  return segment ? segmentLabelPoint(segment, labelWidth, labelHeight) : points[0] ?? point(0, 0);
}
function flowchartEdgeLabelLayout(points, label, measure, preferredAxis, preferredSegment) {
  const lines = splitDiagramLines(label).map(flowchartLabelText);
  const width = flowchartLabelWidth(label, measure);
  const height = lines.length;
  return {
    lines,
    point: flowchartLabelPoint(points, width, height, preferredAxis, preferredSegment),
    width,
    height
  };
}
function flowchartRouteLabelLayout(route, measure) {
  const lines = splitDiagramLines(route.edge.label).map(flowchartLabelText);
  const width = flowchartLabelWidth(route.edge.label, measure);
  const height = lines.length;
  return {
    lines,
    point: route.labelPoint ?? flowchartLabelPoint(route.points, width, height, route.labelAxis),
    width,
    height
  };
}

export { flowchartEdgeLabelLayout, flowchartHorizontalLabelRankGap, flowchartLabelText, flowchartLabelWidth, flowchartRouteLabelLayout, flowchartVerticalBranchLabelGap };
