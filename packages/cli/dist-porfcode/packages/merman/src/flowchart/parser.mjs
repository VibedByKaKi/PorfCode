import { MermaidSyntaxError } from '../diagnostics.mjs';
import { firstMeaningfulMermaidLine, meaningfulNumberedMermaidLines, stripMermaidQuotes } from '../core/mermaid.mjs';

const DEFAULT_DIRECTION = "TD";
const FLOWCHART_HEADER_RE = /^(flowchart|graph)(?:\s+(TB|TD|BT|LR|RL))?$/i;
const ID_RE = "[A-Za-z_][A-Za-z0-9_.-]*";
const SUBGRAPH_RE = /^subgraph\s+(.+)$/i;
const SUBGRAPH_WITH_LABEL_RE = new RegExp(`^(${ID_RE})\\s*\\[(.+)\\]$`);
const SUBGRAPH_DIRECTION_RE = /^direction\s+(TB|TD|BT|LR|RL)$/i;
const IGNORED_PRESENTATION_RE = /^(?:classDef|class|style|linkStyle)\b/i;
const DATABASE_NODE_RE = new RegExp(`^(${ID_RE})\\[\\((.+)\\)\\]$`);
const SUBROUTINE_NODE_RE = new RegExp(`^(${ID_RE})\\[\\[(.+)\\]\\]$`);
const ROUNDED_BRACKET_NODE_RE = new RegExp(`^(${ID_RE})\\(\\[(.+)\\]\\)$`);
const ROUNDED_NODE_RE = new RegExp(`^(${ID_RE})\\((.+)\\)$`);
const DECISION_NODE_RE = new RegExp(`^(${ID_RE})\\{(.+)\\}$`);
const BOX_NODE_RE = new RegExp(`^(${ID_RE})\\[(.+)\\]$`);
const ID_ONLY_RE = new RegExp(`^${ID_RE}$`);
const EXPLICIT_NODE_SHAPE_RE = new RegExp(`^${ID_RE}(?:\\[|\\(|\\{)`);
const CIRCLE_NODE_RE = new RegExp(`^${ID_RE}\\(\\(.+\\)\\)$`);
const MAX_FLOWCHART_LINE_LENGTH = 1e4;
const EDGE_OPERATOR_RE = /(-\.(?!->)(.+?)\.(?:->|-))|(?<![-=.])(--|==|-\.)(?![-.=>])\s*(.+?)\s*(-->|==>|\.->|-\.->|\.-)|(<-->|-->|==>|-\.->|---|~~~)\s*(?:\|([^|]*)\|\s*)?/dg;
function normalizeDirection(value) {
  const upper = value?.toUpperCase();
  if (upper === "TB" || upper === "TD" || upper === "BT" || upper === "LR" || upper === "RL") return upper;
  return DEFAULT_DIRECTION;
}
function normalizeSubgraphId(value, index) {
  const stripped = stripMermaidQuotes(value);
  return ID_ONLY_RE.test(stripped) ? stripped : `subgraph_${index + 1}`;
}
function parseSubgraphToken(token, index) {
  const trimmed = token.trim().replace(/\s*:::.*$/, "").replace(/;$/, "");
  const withLabel = trimmed.match(SUBGRAPH_WITH_LABEL_RE);
  if (withLabel) {
    return { id: withLabel[1], label: stripMermaidQuotes(withLabel[2]) };
  }
  const label = stripMermaidQuotes(trimmed);
  return { id: normalizeSubgraphId(trimmed, index), label };
}
function parseNodeToken(token) {
  const trimmed = token.trim().replace(/;$/, "");
  const database = trimmed.match(DATABASE_NODE_RE);
  if (database) return { id: database[1], label: stripMermaidQuotes(database[2]), shape: "database" };
  const subroutine = trimmed.match(SUBROUTINE_NODE_RE);
  if (subroutine) return { id: subroutine[1], label: stripMermaidQuotes(subroutine[2]), shape: "subroutine" };
  const roundedBracket = trimmed.match(ROUNDED_BRACKET_NODE_RE);
  if (roundedBracket) return { id: roundedBracket[1], label: stripMermaidQuotes(roundedBracket[2]), shape: "rounded" };
  const rounded = trimmed.match(ROUNDED_NODE_RE);
  if (rounded) return { id: rounded[1], label: stripMermaidQuotes(rounded[2]), shape: "rounded" };
  const decision = trimmed.match(DECISION_NODE_RE);
  if (decision) return { id: decision[1], label: stripMermaidQuotes(decision[2]), shape: "decision" };
  const box = trimmed.match(BOX_NODE_RE);
  if (box) return { id: box[1], label: stripMermaidQuotes(box[2]), shape: "box" };
  return { id: trimmed, label: trimmed, shape: "box" };
}
function isSupportedNodeToken(token) {
  const trimmed = stripNodeToken(token);
  if (CIRCLE_NODE_RE.test(trimmed)) return false;
  return ID_ONLY_RE.test(trimmed) || DATABASE_NODE_RE.test(trimmed) || SUBROUTINE_NODE_RE.test(trimmed) || ROUNDED_BRACKET_NODE_RE.test(trimmed) || ROUNDED_NODE_RE.test(trimmed) || DECISION_NODE_RE.test(trimmed) || BOX_NODE_RE.test(trimmed);
}
function hasExplicitNodeShape(token) {
  return EXPLICIT_NODE_SHAPE_RE.test(token.trim());
}
function ensureNode(nodes, token) {
  const node = parseNodeToken(token);
  const existing = nodes.get(node.id);
  if (!existing) {
    nodes.set(node.id, node);
    return node;
  }
  if (hasExplicitNodeShape(token)) {
    existing.label = node.label;
    existing.shape = node.shape;
  }
  return existing;
}
function addNodeToSubgraph(subgraph, nodeId) {
  if (!subgraph || subgraph.nodeIds.includes(nodeId)) return;
  subgraph.nodeIds.push(nodeId);
}
function stripNodeToken(token) {
  return token.replace(/\s*:::.*$/, "").replace(/;$/, "").trim();
}
function splitNodeGroup(token) {
  const groups = [];
  const stack = [];
  let quoted = false;
  let start = 0;
  const closes = { "[": "]", "(": ")", "{": "}" };
  for (let index = 0; index < token.length; index++) {
    const character = token[index];
    if (quoted) {
      if (character === '"' && token[index - 1] !== "\\") quoted = false;
      continue;
    }
    if (character === '"') {
      quoted = true;
      continue;
    }
    if (character in closes) {
      stack.push(character);
      continue;
    }
    if (stack.length > 0 && character === closes[stack.at(-1)]) {
      stack.pop();
      continue;
    }
    if (stack.length === 0 && character === "&") {
      groups.push(token.slice(start, index));
      start = index + 1;
    }
  }
  groups.push(token.slice(start));
  return groups;
}
function edgeStyleFromArrow(...arrows) {
  if (arrows.some((arrow) => arrow.includes("=="))) return "thick";
  if (arrows.some((arrow) => arrow.includes("."))) return "dashed";
  return void 0;
}
function createEdge(from, to, label, style, arrowhead, sourceArrowhead) {
  const edge = style ? { from, to, label, style } : { from, to, label };
  if (!arrowhead) edge.arrowhead = false;
  if (sourceArrowhead) edge.sourceArrowhead = true;
  return edge;
}
function parseEdgeOperators(line) {
  return [...maskNodeLabelOperators(line).matchAll(EDGE_OPERATOR_RE)].map((match) => {
    const inlineDashedArrow = match[1];
    const startArrow = inlineDashedArrow ?? match[3] ?? match[6];
    const endArrow = inlineDashedArrow ?? match[5] ?? match[6];
    const labelGroup = match[2] ? 2 : match[4] ? 4 : match[7] ? 7 : void 0;
    const labelRange = labelGroup === void 0 ? void 0 : match.indices?.[labelGroup];
    return {
      index: match.index,
      end: match.index + match[0].length,
      label: stripMermaidQuotes(labelRange ? line.slice(labelRange[0], labelRange[1]) : ""),
      style: edgeStyleFromArrow(startArrow, endArrow),
      arrowhead: endArrow === "~~~" || endArrow.endsWith(">"),
      sourceArrowhead: startArrow.startsWith("<"),
      orderOnly: endArrow === "~~~"
    };
  });
}
function maskNodeLabelOperators(line) {
  const characters = line.split("");
  const stack = [];
  let quoted = false;
  const closes = { "[": "]", "(": ")", "{": "}" };
  for (let index = 0; index < characters.length; index++) {
    const character = characters[index];
    if (quoted) {
      if (character === '"' && characters[index - 1] !== "\\") quoted = false;
      else if (/[<>=.-]/.test(character)) characters[index] = " ";
      continue;
    }
    if (character === '"') {
      quoted = true;
      continue;
    }
    if (character in closes) {
      stack.push(character);
      continue;
    }
    if (stack.length > 0 && character === closes[stack.at(-1)]) {
      stack.pop();
      continue;
    }
    if (stack.length > 0 && /[<>=.-]/.test(character)) characters[index] = " ";
  }
  return characters.join("");
}
function hasInternalStatementSeparator(line) {
  const stack = [];
  let quoted = false;
  let edgeLabel = false;
  const closes = { "[": "]", "(": ")", "{": "}" };
  const finalIndex = line.trimEnd().length - 1;
  for (let index = 0; index < line.length; index++) {
    const character = line[index];
    if (quoted) {
      if (character === '"' && line[index - 1] !== "\\") quoted = false;
      continue;
    }
    if (character === '"') {
      quoted = true;
      continue;
    }
    if (character in closes) {
      stack.push(character);
      continue;
    }
    if (stack.length > 0 && character === closes[stack.at(-1)]) {
      stack.pop();
      continue;
    }
    if (stack.length === 0 && character === "|") {
      edgeLabel = !edgeLabel;
      continue;
    }
    if (character === ";" && index < finalIndex && stack.length === 0 && !edgeLabel) return true;
  }
  return false;
}
function resolveSubgraphEndpoints(nodes, edges, subgraphs, explicitShapeIds, referencedInOpenSubgraphs) {
  const resolved = /* @__PURE__ */ new Set();
  const descendantsOf = (subgraphId) => {
    const ids = /* @__PURE__ */ new Set();
    for (const child of subgraphs) {
      if (child.parentId !== subgraphId) continue;
      ids.add(child.id);
      for (const nested of descendantsOf(child.id)) ids.add(nested);
    }
    return ids;
  };
  const membersOf = (subgraphId, descendants) => {
    const ids = /* @__PURE__ */ new Set();
    for (const candidate of subgraphs) {
      if (candidate.id !== subgraphId && !descendants.has(candidate.id)) continue;
      for (const nodeId of candidate.nodeIds) {
        if (nodeId === subgraphId || descendants.has(nodeId) || resolved.has(nodeId)) continue;
        ids.add(nodeId);
      }
    }
    return ids;
  };
  for (const subgraph of [...subgraphs].reverse()) {
    subgraph.nodeIds = subgraph.nodeIds.filter((id) => !resolved.has(id));
    const descendants = descendantsOf(subgraph.id);
    const members = membersOf(subgraph.id, descendants);
    const linksSelfOrDescendant = edges.some(
      (edge) => edge.from === subgraph.id && (edge.to === subgraph.id || members.has(edge.to) || descendants.has(edge.to)) || edge.to === subgraph.id && (members.has(edge.from) || descendants.has(edge.from))
    );
    if (explicitShapeIds.has(subgraph.id) || referencedInOpenSubgraphs.get(subgraph.id)?.has(subgraph.id) || members.size === 0 || linksSelfOrDescendant) {
      continue;
    }
    resolved.add(subgraph.id);
    nodes.delete(subgraph.id);
  }
  for (const subgraph of subgraphs) {
    subgraph.nodeIds = subgraph.nodeIds.filter((id) => !resolved.has(id));
  }
}
function isMermaidFlowchartDiagram(content) {
  return FLOWCHART_HEADER_RE.test(firstMeaningfulMermaidLine(content) ?? "");
}
function parseMermaidFlowchartDiagram(content) {
  const nodes = /* @__PURE__ */ new Map();
  const edges = [];
  const subgraphs = [];
  const subgraphStack = [];
  const explicitShapeIds = /* @__PURE__ */ new Set();
  const referencedInOpenSubgraphs = /* @__PURE__ */ new Map();
  const trackNodeToken = (stripped) => {
    const node = ensureNode(nodes, stripped);
    if (hasExplicitNodeShape(stripped)) explicitShapeIds.add(node.id);
    for (const open of subgraphStack) {
      const set = referencedInOpenSubgraphs.get(node.id) ?? /* @__PURE__ */ new Set();
      set.add(open.subgraph.id);
      referencedInOpenSubgraphs.set(node.id, set);
    }
    return node.id;
  };
  let direction = DEFAULT_DIRECTION;
  for (const source of meaningfulNumberedMermaidLines(content)) {
    const line = source.text;
    if (line.length > MAX_FLOWCHART_LINE_LENGTH) {
      throw new MermaidSyntaxError("flowchart", source.lineNumber, line, "Flowchart statement is too long");
    }
    if (hasInternalStatementSeparator(line)) throw new MermaidSyntaxError("flowchart", source.lineNumber, line);
    const header = line.match(FLOWCHART_HEADER_RE);
    if (header) {
      direction = normalizeDirection(header[2]);
      continue;
    }
    if (IGNORED_PRESENTATION_RE.test(line)) continue;
    const subgraphMatch = line.match(SUBGRAPH_RE);
    if (subgraphMatch) {
      const parsed = parseSubgraphToken(subgraphMatch[1], subgraphs.length);
      const subgraph = {
        ...parsed,
        nodeIds: [],
        parentId: subgraphStack[subgraphStack.length - 1]?.subgraph.id
      };
      subgraphs.push(subgraph);
      subgraphStack.push({ subgraph, lineNumber: source.lineNumber, sourceLine: line });
      continue;
    }
    if (/^end$/i.test(line)) {
      if (subgraphStack.length === 0) {
        throw new MermaidSyntaxError("flowchart", source.lineNumber, line, 'Unexpected "end" without an open subgraph');
      }
      subgraphStack.pop();
      continue;
    }
    const currentSubgraph = subgraphStack[subgraphStack.length - 1]?.subgraph;
    const subgraphDirection = line.match(SUBGRAPH_DIRECTION_RE);
    if (subgraphDirection) {
      if (!currentSubgraph) {
        throw new MermaidSyntaxError(
          "flowchart",
          source.lineNumber,
          line,
          'A "direction" statement requires an open subgraph'
        );
      }
      currentSubgraph.direction = normalizeDirection(subgraphDirection[1]);
      continue;
    }
    const edgeOperators = parseEdgeOperators(line);
    if (edgeOperators.length > 0) {
      const nodeGroups = [
        line.slice(0, edgeOperators[0].index),
        ...edgeOperators.map(
          (operator, index) => line.slice(operator.end, edgeOperators[index + 1]?.index ?? line.length)
        )
      ].map((group) => splitNodeGroup(group).map(stripNodeToken));
      if (nodeGroups.every((group) => group.every((token) => token.length > 0))) {
        const unsupportedEndpoint = nodeGroups.find(
          (group) => group.some((stripped) => !isSupportedNodeToken(stripped))
        );
        if (unsupportedEndpoint) throw new MermaidSyntaxError("flowchart", source.lineNumber, line);
        const chainNodeIds = nodeGroups.map((group) => group.map(trackNodeToken));
        for (const nodeId of chainNodeIds.flat()) {
          if (nodes.has(nodeId)) addNodeToSubgraph(currentSubgraph, nodeId);
        }
        for (let index = 0; index < edgeOperators.length; index++) {
          const operator = edgeOperators[index];
          for (const from of chainNodeIds[index]) {
            for (const to of chainNodeIds[index + 1]) {
              const edge = createEdge(
                from,
                to,
                operator.label,
                operator.style,
                operator.arrowhead,
                operator.sourceArrowhead
              );
              edges.push(operator.orderOnly ? { ...edge, orderOnly: true } : edge);
            }
          }
        }
        continue;
      }
    }
    const nodeGroup = splitNodeGroup(line);
    if (nodeGroup.every(isSupportedNodeToken)) {
      for (const token of nodeGroup) addNodeToSubgraph(currentSubgraph, trackNodeToken(stripNodeToken(token)));
      continue;
    }
    throw new MermaidSyntaxError("flowchart", source.lineNumber, line);
  }
  const unclosedSubgraph = subgraphStack[subgraphStack.length - 1];
  if (unclosedSubgraph) {
    throw new MermaidSyntaxError(
      "flowchart",
      unclosedSubgraph.lineNumber,
      unclosedSubgraph.sourceLine,
      'Unclosed subgraph; expected "end"'
    );
  }
  resolveSubgraphEndpoints(nodes, edges, subgraphs, explicitShapeIds, referencedInOpenSubgraphs);
  return { direction, nodes: [...nodes.values()], edges, subgraphs };
}

export { isMermaidFlowchartDiagram, parseMermaidFlowchartDiagram };
