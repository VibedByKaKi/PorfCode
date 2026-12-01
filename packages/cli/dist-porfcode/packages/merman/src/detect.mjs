import { isMermaidFlowchartDiagram } from './flowchart/parser.mjs';
import { isMermaidGanttDiagram } from './gantt/parser.mjs';
import { isMermaidGitGraphDiagram } from './gitgraph/parser.mjs';
import { isMermaidSequenceDiagram } from './sequence/parser.mjs';
import { isMermaidStateDiagram } from './state/parser.mjs';
import { isMermaidTimelineDiagram } from './timeline/parser.mjs';

function detectMermaidDiagram(content) {
  if (isMermaidFlowchartDiagram(content)) return "flowchart";
  if (isMermaidGanttDiagram(content)) return "gantt";
  if (isMermaidGitGraphDiagram(content)) return "gitGraph";
  if (isMermaidSequenceDiagram(content)) return "sequence";
  if (isMermaidStateDiagram(content)) return "state";
  if (isMermaidTimelineDiagram(content)) return "timeline";
  return void 0;
}

export { detectMermaidDiagram };
