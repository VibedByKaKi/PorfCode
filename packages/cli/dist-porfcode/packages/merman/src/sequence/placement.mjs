import { diagramTextWidth } from '../core/text.mjs';
import { normalizeSequenceMinParticipantGap } from './options.mjs';

const NOTE_HORIZONTAL_PADDING = 2;
const GROUP_HORIZONTAL_PADDING = 2;
const FRAGMENT_HORIZONTAL_OVERHANG = 3;
function visualLength(value) {
  return diagramTextWidth(value);
}
function mermaidLabelLines(label) {
  const lines = label.split(/(?:<br\s*\/?\s*>|\\n)/i).map((line) => line.trimEnd());
  return lines.length > 0 ? lines : [""];
}
function noteLabelLines(label) {
  const lines = mermaidLabelLines(label);
  const width = labelLinesWidth(lines);
  const padding = " ".repeat(NOTE_HORIZONTAL_PADDING);
  return lines.map((line) => `${padding}${line}${" ".repeat(width - visualLength(line))}${padding}`);
}
function messageLabelText(message) {
  return message.number === void 0 ? message.label : `${message.number}. ${message.label}`;
}
function participantHeaderWidth(label, compact) {
  const width = labelLinesWidth(mermaidLabelLines(label));
  return compact ? width : Math.max(3, width);
}
function fragmentLabelText(fragment) {
  if (fragment.kind === "end") return "";
  const prefix = fragment.kind === "loop" ? "↻ loop" : fragment.kind;
  return ` ${prefix}: ${fragment.label} `;
}
function messageLabelLines(label) {
  return mermaidLabelLines(label);
}
function labelLinesWidth(lines) {
  return lines.reduce((max, line) => Math.max(max, visualLength(line)), 0);
}
function messageWidth(message) {
  return labelLinesWidth(messageLabelLines(messageLabelText(message)));
}
function selfMessageLoopWidthForLines(labelLines) {
  return Math.max(10, labelLinesWidth(labelLines) + 4);
}
function selfMessageLoopWidth(message) {
  return selfMessageLoopWidthForLines(messageLabelLines(messageLabelText(message)));
}
function arrowHeadX(toX, direction, head) {
  return head === void 0 ? toX : toX - direction;
}
function inlineMessageLabel(message, labelLines, fromX, toX, compact) {
  if (!compact || message.from === message.to || labelLines.length !== 1) return void 0;
  const label = ` ${labelLines[0]} `;
  return visualLength(label) <= Math.abs(toX - fromX) - 3 ? label : void 0;
}
function getStepHeight(step, centers, participantIndexes, compact) {
  if (step.type === "note") return noteLabelLines(step.note.label).length + 2;
  if (step.type === "activation") return 0;
  if (step.type === "fragment") return 2;
  const labelLines = messageLabelLines(messageLabelText(step.message));
  const fromX = centers[participantIndexes.get(step.message.from) ?? -1];
  const toX = centers[participantIndexes.get(step.message.to) ?? -1];
  if (fromX !== void 0 && toX !== void 0 && inlineMessageLabel(step.message, labelLines, fromX, toX, compact)) {
    return 2;
  }
  return labelLines.length + (step.message.from === step.message.to ? 3 : 2);
}
function createParticipantIndexMap(diagram) {
  return new Map(diagram.participants.map((participant, index) => [participant.id, index]));
}
function getParticipantIndexes(participantIndexes, participantIds) {
  return participantIds.map((id) => participantIndexes.get(id) ?? -1).filter((index) => index >= 0);
}
function groupLabelText(group) {
  return group.label ? ` ${group.label} ` : "";
}
function getGroupRanges(diagram, participantIndexes) {
  return diagram.groups.flatMap((group) => {
    const indexes = getParticipantIndexes(participantIndexes, group.participantIds);
    return indexes.length === 0 ? [] : [{ group, startIndex: Math.min(...indexes), endIndex: Math.max(...indexes) }];
  });
}
function getStepParticipantIndexes(step, participantIndexes) {
  if (step.type === "message") {
    return getParticipantIndexes(participantIndexes, [step.message.from, step.message.to]);
  }
  if (step.type === "note") return getParticipantIndexes(participantIndexes, step.note.over);
  return [];
}
function getStepContentBounds(step, centers, participantIndexes) {
  if (step.type === "message") {
    const fromIndex = participantIndexes.get(step.message.from) ?? -1;
    const toIndex = participantIndexes.get(step.message.to) ?? -1;
    if (fromIndex < 0 || toIndex < 0) return void 0;
    const fromX = centers[fromIndex];
    const toX = centers[toIndex];
    if (fromIndex === toIndex) return { leftX: fromX, rightX: fromX + selfMessageLoopWidth(step.message) };
    const leftX2 = Math.min(fromX, toX);
    const rightX = Math.max(fromX, toX);
    const labelWidth = messageWidth(step.message);
    const labelLeftX = leftX2 + 2;
    return { leftX: Math.min(leftX2, labelLeftX), rightX: Math.max(rightX, labelLeftX + labelWidth - 1) };
  }
  if (step.type !== "note") return void 0;
  const indexes = getParticipantIndexes(participantIndexes, step.note.over);
  if (indexes.length === 0) return void 0;
  const centerX = Math.floor((centers[Math.min(...indexes)] + centers[Math.max(...indexes)]) / 2);
  const textLines = noteLabelLines(step.note.label);
  const width = labelLinesWidth(textLines);
  const leftX = step.note.position === "left" ? centerX - width - 2 : step.note.position === "right" ? centerX + 2 : centerX - Math.floor(width / 2);
  return { leftX, rightX: leftX + width - 1 };
}
function rangeContainsIndexes(range, indexes) {
  return indexes.length > 0 && indexes.every((index) => index >= range.startIndex && index <= range.endIndex);
}
function resolveGroupBounds(diagram, centers, participantIndexes, groupRanges, compact) {
  return groupRanges.map((range) => {
    let contentLeftX = centers[range.startIndex];
    let contentRightX = centers[range.endIndex];
    for (let i = range.startIndex; i <= range.endIndex; i++) {
      const headerWidth = participantHeaderWidth(diagram.participants[i].label, compact);
      const headerStartX = centers[i] - Math.floor(headerWidth / 2);
      contentLeftX = Math.min(contentLeftX, headerStartX);
      contentRightX = Math.max(contentRightX, headerStartX + headerWidth - 1);
    }
    for (const step of diagram.steps) {
      const indexes = getStepParticipantIndexes(step, participantIndexes);
      if (!rangeContainsIndexes(range, indexes)) continue;
      const bounds = getStepContentBounds(step, centers, participantIndexes);
      if (bounds) {
        contentLeftX = Math.min(contentLeftX, bounds.leftX);
        contentRightX = Math.max(contentRightX, bounds.rightX);
      }
    }
    const labelText = groupLabelText(range.group);
    let leftX = contentLeftX - GROUP_HORIZONTAL_PADDING;
    let rightX = contentRightX + GROUP_HORIZONTAL_PADDING;
    const extraWidth = Math.max(0, visualLength(labelText) + 4 - (rightX - leftX + 1));
    leftX -= Math.floor(extraWidth / 2);
    rightX += Math.ceil(extraWidth / 2);
    return { group: range.group, labelText, leftX, rightX };
  });
}
function expandHorizontalBounds(bounds, leftX, rightX) {
  bounds.leftX = Math.min(bounds.leftX, leftX);
  bounds.rightX = Math.max(bounds.rightX, rightX);
}
function getDiagramContentBounds(diagram, centers, participantIndexes, compact) {
  const bounds = { leftX: 0, rightX: 0 };
  for (let i = 0; i < diagram.participants.length; i++) {
    const headerWidth = participantHeaderWidth(diagram.participants[i].label, compact);
    const labelStartX = centers[i] - Math.floor(headerWidth / 2);
    expandHorizontalBounds(bounds, labelStartX, labelStartX + headerWidth - 1);
  }
  for (const step of diagram.steps) {
    const content = getStepContentBounds(step, centers, participantIndexes);
    if (content) expandHorizontalBounds(bounds, content.leftX, content.rightX);
  }
  return bounds;
}
function getFragmentFrameBounds(centers, fragment, nestingDepth = 0) {
  const leftParticipantX = centers[0];
  const rightParticipantX = centers[centers.length - 1];
  if (leftParticipantX === void 0 || rightParticipantX === void 0) return void 0;
  const leftX = leftParticipantX - FRAGMENT_HORIZONTAL_OVERHANG + nestingDepth;
  const participantRightX = rightParticipantX + FRAGMENT_HORIZONTAL_OVERHANG - nestingDepth;
  return { leftX, rightX: Math.max(participantRightX, leftX + 2 + visualLength(fragmentLabelText(fragment)) + 1) };
}
function getFragmentFrameBoundsByStep(centers, steps, participantIndexes) {
  const boundsByStep = /* @__PURE__ */ new Map();
  const activeFrames = [];
  for (const [index, step] of steps.entries()) {
    if (step.type !== "fragment") {
      const content = getStepContentBounds(step, centers, participantIndexes);
      if (content) {
        for (const frame2 of activeFrames) {
          expandHorizontalBounds(frame2.bounds, content.leftX - 1, content.rightX + 1);
        }
      }
      continue;
    }
    const bounds = getFragmentFrameBounds(centers, step.fragment, activeFrames.length);
    if (!bounds) continue;
    if (step.fragment.kind === "alt" || step.fragment.kind === "loop") {
      activeFrames.push({ startIndex: index, bounds: { ...bounds } });
      continue;
    }
    const frame = activeFrames[activeFrames.length - 1];
    if (!frame) continue;
    expandHorizontalBounds(frame.bounds, bounds.leftX, bounds.rightX);
    if (step.fragment.kind !== "end") continue;
    activeFrames.pop();
    boundsByStep.set(frame.startIndex, frame.bounds);
    const parent = activeFrames[activeFrames.length - 1];
    if (parent) expandHorizontalBounds(parent.bounds, frame.bounds.leftX - 1, frame.bounds.rightX + 1);
  }
  for (const frame of activeFrames) boundsByStep.set(frame.startIndex, frame.bounds);
  return boundsByStep;
}
function resolveParticipantCenters(diagram, participantIndexes, minParticipantGap, compact) {
  const gaps = Array.from({ length: Math.max(0, diagram.participants.length - 1) }, (_, index) => {
    const left = diagram.participants[index];
    const right = diagram.participants[index + 1];
    return Math.max(
      minParticipantGap,
      Math.ceil(participantHeaderWidth(left.label, compact) / 2) + Math.ceil(participantHeaderWidth(right.label, compact) / 2) + 6
    );
  });
  for (const message of diagram.messages) {
    const fromIndex = participantIndexes.get(message.from) ?? -1;
    const toIndex = participantIndexes.get(message.to) ?? -1;
    if (fromIndex === toIndex && fromIndex >= 0 && fromIndex < diagram.participants.length - 1) {
      gaps[fromIndex] = Math.max(
        gaps[fromIndex],
        selfMessageLoopWidth(message) + Math.ceil(labelLinesWidth(mermaidLabelLines(diagram.participants[fromIndex + 1].label)) / 2) + 2
      );
      continue;
    }
    if (fromIndex < 0 || toIndex < 0 || Math.abs(fromIndex - toIndex) !== 1) continue;
    const gapIndex = Math.min(fromIndex, toIndex);
    gaps[gapIndex] = Math.max(gaps[gapIndex], messageWidth(message) + 6);
  }
  for (const step of diagram.steps) {
    if (step.type !== "note") continue;
    const indexes = getParticipantIndexes(participantIndexes, step.note.over);
    if (indexes.length === 1 && step.note.position && step.note.position !== "over") {
      const participantIndex = indexes[0];
      const gapIndex2 = step.note.position === "left" ? participantIndex - 1 : participantIndex;
      if (gapIndex2 >= 0 && gapIndex2 < gaps.length) {
        gaps[gapIndex2] = Math.max(gaps[gapIndex2], labelLinesWidth(noteLabelLines(step.note.label)) + 4);
      }
      continue;
    }
    if (indexes.length !== 2 || Math.abs(indexes[0] - indexes[1]) !== 1) continue;
    const gapIndex = Math.min(indexes[0], indexes[1]);
    gaps[gapIndex] = Math.max(gaps[gapIndex], labelLinesWidth(noteLabelLines(step.note.label)) + 4);
  }
  const centers = [Math.max(1, Math.floor(participantHeaderWidth(diagram.participants[0]?.label ?? "", compact) / 2))];
  for (let i = 1; i < diagram.participants.length; i++) centers[i] = centers[i - 1] + gaps[i - 1];
  return centers;
}
function separateExpandedGroupsFromExternalParticipants(diagram, centers, participantIndexes, ranges, compact) {
  const adjusted = [...centers];
  for (let boundary = 0; boundary < adjusted.length - 1; boundary++) {
    const groups = resolveGroupBounds(diagram, adjusted, participantIndexes, ranges, compact);
    const leftWidth = participantHeaderWidth(diagram.participants[boundary].label, compact);
    const rightWidth = participantHeaderWidth(diagram.participants[boundary + 1].label, compact);
    let leftRight = adjusted[boundary] - Math.floor(leftWidth / 2) + leftWidth - 1;
    let rightLeft = adjusted[boundary + 1] - Math.floor(rightWidth / 2);
    let bordersGroup = false;
    for (const [index, range] of ranges.entries()) {
      if (range.endIndex === boundary) {
        leftRight = Math.max(leftRight, groups[index].rightX);
        bordersGroup = true;
      }
      if (range.startIndex === boundary + 1) {
        rightLeft = Math.min(rightLeft, groups[index].leftX);
        bordersGroup = true;
      }
    }
    if (!bordersGroup) continue;
    const shift = leftRight + GROUP_HORIZONTAL_PADDING + 1 - rightLeft;
    if (shift <= 0) continue;
    for (let participantIndex = boundary + 1; participantIndex < adjusted.length; participantIndex++) {
      adjusted[participantIndex] += shift;
    }
  }
  return adjusted;
}
function createSequencePlacementPlan(diagram, options = {}) {
  if (diagram.participants.length === 0) {
    return {
      width: 0,
      height: 0,
      rows: {
        participantHeaderTopY: 0,
        participantHeaderY: 0,
        participantRuleY: 0,
        lifelineStartY: 0,
        lifelineEndY: 0
      },
      participants: [],
      groups: [],
      activations: [],
      steps: []
    };
  }
  const indexes = createParticipantIndexMap(diagram);
  const compact = options.compact ?? false;
  let centers = resolveParticipantCenters(
    diagram,
    indexes,
    normalizeSequenceMinParticipantGap(options.minParticipantGap),
    compact
  );
  const ranges = getGroupRanges(diagram, indexes);
  centers = separateExpandedGroupsFromExternalParticipants(diagram, centers, indexes, ranges, compact);
  let groups = resolveGroupBounds(diagram, centers, indexes, ranges, compact);
  let contentBounds = getDiagramContentBounds(diagram, centers, indexes, compact);
  let frameBounds = getFragmentFrameBoundsByStep(centers, diagram.steps, indexes);
  const fragmentBounds = () => {
    const result = { leftX: 0, rightX: 0 };
    for (const bounds of frameBounds.values()) expandHorizontalBounds(result, bounds.leftX, bounds.rightX);
    return result;
  };
  let fragments = fragmentBounds();
  const leftOverflow = Math.min(
    groups.reduce((left, group) => Math.min(left, group.leftX), 0),
    contentBounds.leftX,
    fragments.leftX,
    0
  );
  if (leftOverflow < 0) {
    centers = centers.map((center) => center - leftOverflow);
    groups = resolveGroupBounds(diagram, centers, indexes, ranges, compact);
    contentBounds = getDiagramContentBounds(diagram, centers, indexes, compact);
    frameBounds = getFragmentFrameBoundsByStep(centers, diagram.steps, indexes);
    fragments = fragmentBounds();
  }
  const hasGroups = groups.length > 0;
  const participantLabelHeight = Math.max(
    1,
    ...diagram.participants.map((participant) => mermaidLabelLines(participant.label).length)
  );
  const participantHeaderTopY = hasGroups ? 1 : 0;
  const participantHeaderY = participantHeaderTopY;
  const participantRuleY = participantHeaderTopY + (compact ? participantLabelHeight - 1 : participantLabelHeight);
  const lifelineStartY = participantRuleY + 1;
  const stepStartY = lifelineStartY + 1;
  const width = Math.max(contentBounds.rightX + 1, ...groups.map((group) => group.rightX + 1), fragments.rightX + 1);
  const baseHeight = stepStartY + diagram.steps.reduce((total, step) => total + getStepHeight(step, centers, indexes, compact), 0);
  const height = hasGroups ? Math.max(5, baseHeight + 1) : Math.max(3, baseHeight);
  const lifelineEndY = hasGroups ? height - 2 : height - 1;
  const participants = diagram.participants.map((participant, index) => {
    const centerX = centers[index];
    const width2 = participantHeaderWidth(participant.label, compact);
    const headerLeftX = centerX - Math.floor(width2 / 2);
    const labelLines = mermaidLabelLines(participant.label);
    return {
      participant,
      centerX,
      headerLeftX,
      headerRightX: headerLeftX + width2 - 1,
      labelLines
    };
  });
  const steps = [];
  const activations = [];
  const activeByParticipant = /* @__PURE__ */ new Map();
  const lastEventYByParticipant = /* @__PURE__ */ new Map();
  const openActivation = (participant, y) => {
    const active = activeByParticipant.get(participant) ?? [];
    active.push({ startY: y, depth: active.length });
    activeByParticipant.set(participant, active);
  };
  const closeActivation = (participant, y) => {
    const active = activeByParticipant.get(participant);
    const opened = active?.pop();
    const participantIndex = indexes.get(participant);
    if (!opened || participantIndex === void 0) return;
    activations.push({
      participant,
      centerX: centers[participantIndex],
      startY: opened.startY,
      endY: y,
      depth: opened.depth
    });
  };
  let stepY = stepStartY;
  const activeFrames = [];
  for (const [stepIndex, step] of diagram.steps.entries()) {
    if (step.type === "activation") {
      const eventY = Math.min(lastEventYByParticipant.get(step.activation.participant) ?? stepY, lifelineEndY);
      if (step.activation.active) openActivation(step.activation.participant, eventY);
      else closeActivation(step.activation.participant, eventY);
      continue;
    }
    const stepHeight = getStepHeight(step, centers, indexes, compact);
    if (step.type === "note") {
      const noteIndexes = getParticipantIndexes(indexes, step.note.over);
      if (noteIndexes.length > 0) {
        const centerX = Math.floor((centers[Math.min(...noteIndexes)] + centers[Math.max(...noteIndexes)]) / 2);
        const textLines = noteLabelLines(step.note.label);
        const width2 = labelLinesWidth(textLines);
        const textX = step.note.position === "left" ? centerX - width2 - 2 : step.note.position === "right" ? centerX + 2 : centerX - Math.floor(width2 / 2);
        steps.push({ type: "note", note: step.note, textLines, textX, textY: stepY + 1 });
      }
      stepY += stepHeight;
      continue;
    }
    if (step.type === "fragment") {
      let bounds = frameBounds.get(stepIndex) ?? getFragmentFrameBounds(centers, step.fragment);
      let wallsBefore;
      if (step.fragment.kind === "alt" || step.fragment.kind === "loop") {
        if (bounds) activeFrames.push({ bounds, boundaryY: stepY });
      } else {
        const frame = activeFrames[activeFrames.length - 1];
        if (frame) {
          bounds = frame.bounds;
          wallsBefore = { bounds, startY: frame.boundaryY + 1, endY: stepY - 1 };
          if (step.fragment.kind === "end") activeFrames.pop();
          else frame.boundaryY = stepY;
        }
      }
      if (bounds)
        steps.push({
          type: "fragment",
          fragment: step.fragment,
          labelText: fragmentLabelText(step.fragment),
          bounds,
          y: stepY,
          wallsBefore
        });
      stepY += stepHeight;
      continue;
    }
    const fromIndex = indexes.get(step.message.from) ?? -1;
    const toIndex = indexes.get(step.message.to) ?? -1;
    if (fromIndex < 0 || toIndex < 0) continue;
    const labelLines = messageLabelLines(messageLabelText(step.message));
    if (fromIndex === toIndex) {
      const centerX = centers[fromIndex];
      const bottomY = stepY + labelLines.length + 1;
      steps.push({
        type: "selfMessage",
        message: step.message,
        labelLines,
        centerX,
        rightX: centerX + selfMessageLoopWidthForLines(labelLines),
        topY: stepY,
        bottomY
      });
      if (step.message.activate) openActivation(step.message.activate, bottomY);
      if (step.message.deactivate) closeActivation(step.message.deactivate, bottomY);
      lastEventYByParticipant.set(step.message.from, bottomY);
    } else {
      const fromX = centers[fromIndex];
      const toX = centers[toIndex];
      const direction = toX > fromX ? 1 : -1;
      const leftX = Math.min(fromX, toX);
      const rightX = Math.max(fromX, toX);
      const inlineLabel = inlineMessageLabel(step.message, labelLines, fromX, toX, compact);
      const arrowY = inlineLabel ? stepY : stepY + labelLines.length;
      const renderedLabelWidth = inlineLabel ? visualLength(inlineLabel) : labelLinesWidth(labelLines);
      const labelX = inlineLabel ? Math.floor((leftX + rightX - renderedLabelWidth) / 2) : leftX + 2;
      steps.push({
        type: "message",
        message: step.message,
        labelLines,
        labelX,
        labelY: stepY,
        arrowY,
        fromX,
        toX,
        leftX,
        rightX,
        direction,
        headX: arrowHeadX(toX, direction, step.message.head),
        inlineLabel
      });
      if (step.message.activate) openActivation(step.message.activate, arrowY);
      if (step.message.deactivate) closeActivation(step.message.deactivate, arrowY);
      lastEventYByParticipant.set(step.message.from, arrowY);
      lastEventYByParticipant.set(step.message.to, arrowY);
    }
    stepY += stepHeight;
  }
  for (const [participant, active] of activeByParticipant) {
    while (active.length > 0) closeActivation(participant, lifelineEndY);
  }
  return {
    width,
    height,
    rows: { participantHeaderTopY, participantHeaderY, participantRuleY, lifelineStartY, lifelineEndY },
    participants,
    groups,
    activations,
    steps
  };
}

export { createSequencePlacementPlan };
