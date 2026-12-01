import '../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { MermaidSyntaxError } from './diagnostics.mjs';
import { DiagramCanvasSizeError } from './core/canvas.mjs';
import { detectMermaidDiagram } from './detect.mjs';
import { drawFlowchartDiagramGrid } from './flowchart/drawing.mjs';
import { parseMermaidFlowchartDiagram } from './flowchart/parser.mjs';
import { renderGridStyledText, resolveFlowchartStyleColors } from './flowchart/style.mjs';
import { drawGanttDiagramGrid } from './gantt/drawing.mjs';
import { parseMermaidGanttDiagram } from './gantt/parser.mjs';
import { renderGanttGridStyledText } from './gantt/render-grid.mjs';
import { resolveGanttStyleColors } from './gantt/style.mjs';
import { drawGitGraphDiagramGrid } from './gitgraph/drawing.mjs';
import { parseMermaidGitGraphDiagram } from './gitgraph/parser.mjs';
import { renderGitGraphGridStyledText } from './gitgraph/render-grid.mjs';
import { resolveGitGraphStyleColors } from './gitgraph/style.mjs';
import { drawSequenceDiagramGrid } from './sequence/drawing.mjs';
import { parseMermaidSequenceDiagram } from './sequence/parser.mjs';
import { renderSequenceGridStyledText } from './sequence/render-grid.mjs';
import { resolveSequenceStyleColors } from './sequence/style.mjs';
import { drawStateDiagramGrid } from './state/drawing.mjs';
import { parseMermaidStateDiagram } from './state/parser.mjs';
import { renderStateGridStyledText } from './state/render-grid.mjs';
import { resolveStateStyleColors } from './state/style.mjs';
import { drawTimelineDiagramGrid } from './timeline/drawing.mjs';
import { parseMermaidTimelineDiagram } from './timeline/parser.mjs';
import { renderTimelineGridStyledText } from './timeline/render-grid.mjs';
import { resolveTimelineStyleColors } from './timeline/style.mjs';
import { TextRenderable2, RenderableEvents2 } from '../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-3npdqdk0.mjs';
import { parseColor2 } from '../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

function color(value) {
  return value === void 0 ? void 0 : parseColor2(value);
}
class StaticDiagramRenderable extends TextRenderable2 {
  constructor(ctx, prepared) {
    super(ctx, {
      content: prepared.text,
      width: "100%",
      height: prepared.height,
      wrapMode: "none",
      selectable: false,
      marginTop: 1
    });
    let dragX;
    this.onMouseDown = (event) => {
      if (event.button !== 0) return;
      ctx.clearSelection();
      dragX = event.x;
      event.preventDefault();
      event.stopPropagation();
    };
    this.onMouseDrag = (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (dragX === void 0) return;
      const dx = event.x - dragX;
      dragX = event.x;
      if (dx) this.scrollX -= dx;
    };
    this.onMouseDragEnd = (event) => {
      dragX = void 0;
      event.preventDefault();
      event.stopPropagation();
    };
    this.onMouseUp = (event) => {
      if (event.button !== 0) return;
      dragX = void 0;
      event.preventDefault();
      event.stopPropagation();
    };
    this.onMouseScroll = (event) => {
      const scroll = event.scroll;
      if (!scroll || scroll.direction !== "left" && scroll.direction !== "right") return;
      event.preventDefault();
      event.stopPropagation();
    };
  }
}
function prepareDiagram(kind, source, options, layoutMaxWidth) {
  const colors = options.colors ?? {};
  const compact = options.compact ?? true;
  switch (kind) {
    case "flowchart": {
      const grid = drawFlowchartDiagramGrid(parseMermaidFlowchartDiagram(source), {
        compact,
        layoutMaxWidth
      });
      const size = grid.getTextSize({ trimTop: true, trimBottom: true });
      return {
        kind,
        source,
        text: renderGridStyledText(
          grid,
          resolveFlowchartStyleColors({
            node: color(colors.boxText ?? colors.primary),
            nodeBorder: color(colors.boxBorder ?? colors.muted),
            database: color(colors.boxText ?? colors.primary),
            databaseBorder: color(colors.boxBorder ?? colors.muted),
            edge: color(colors.line ?? colors.secondary),
            label: color(colors.text),
            group: color(colors.group ?? colors.muted),
            groupLabel: color(colors.groupText ?? colors.group ?? colors.muted)
          }),
          { label: color(colors.labelBackground) }
        ),
        height: size.height
      };
    }
    case "gitGraph": {
      const grid = drawGitGraphDiagramGrid(parseMermaidGitGraphDiagram(source));
      const size = grid.getTextSize({ trimBottom: true });
      return {
        kind,
        source,
        text: renderGitGraphGridStyledText(
          grid,
          resolveGitGraphStyleColors({
            primary: color(colors.primary),
            secondary: color(colors.secondary),
            muted: color(colors.muted),
            warning: color(colors.warning),
            text: color(colors.text)
          })
        ),
        height: size.height
      };
    }
    case "gantt": {
      const grid = drawGanttDiagramGrid(parseMermaidGanttDiagram(source), { ...options.gantt, layoutMaxWidth });
      const size = grid.getTextSize({ trimBottom: true });
      return {
        kind,
        source,
        text: renderGanttGridStyledText(
          grid,
          resolveGanttStyleColors({
            title: color(colors.text),
            axis: color(colors.muted),
            background: color(colors.background),
            section: color(colors.secondary),
            task: color(colors.primary),
            active: color(colors.primary),
            critical: color(colors.warning),
            done: color(colors.muted)
          })
        ),
        height: size.height
      };
    }
    case "sequence": {
      const grid = drawSequenceDiagramGrid(parseMermaidSequenceDiagram(source), { compact });
      const size = grid.getTextSize();
      return {
        kind,
        source,
        text: renderSequenceGridStyledText(
          grid,
          resolveSequenceStyleColors({
            participant: color(colors.primary),
            lifeline: color(colors.muted),
            group: color(colors.secondary),
            request: color(colors.request ?? colors.primary),
            response: color(colors.response ?? colors.primary),
            fragment: color(colors.secondary),
            fragmentLabelBg: color(colors.background),
            note: color(colors.note ?? colors.warning),
            noteBg: color(colors.noteBackground ?? colors.background)
          })
        ),
        height: size.height
      };
    }
    case "state": {
      const grid = drawStateDiagramGrid(parseMermaidStateDiagram(source), { layoutMaxWidth });
      const size = grid.getTextSize({ trimTop: true, trimBottom: true });
      return {
        kind,
        source,
        text: renderStateGridStyledText(
          grid,
          resolveStateStyleColors({
            state: color(colors.boxText ?? colors.primary),
            stateBorder: color(colors.boxBorder ?? colors.primary),
            composite: color(colors.group ?? colors.muted),
            compositeLabel: color(colors.groupText ?? colors.group ?? colors.muted),
            transition: color(colors.line ?? colors.secondary),
            label: color(colors.text),
            noteBorder: color(colors.noteBorder ?? colors.warning),
            noteText: color(colors.noteText ?? colors.warning),
            noteConnector: color(colors.noteConnector ?? colors.muted),
            start: color(colors.marker ?? colors.muted),
            end: color(colors.marker ?? colors.muted),
            choice: color(colors.marker ?? colors.secondary)
          }),
          { label: color(colors.labelBackground) }
        ),
        height: size.height
      };
    }
    case "timeline": {
      const grid = drawTimelineDiagramGrid(parseMermaidTimelineDiagram(source));
      const size = grid.getTextSize({ trimBottom: true });
      return {
        kind,
        source,
        text: renderTimelineGridStyledText(
          grid,
          resolveTimelineStyleColors({
            title: color(colors.text),
            section: color(colors.secondary),
            period: color(colors.warning),
            spine: color(colors.muted),
            event: color(colors.primary)
          })
        ),
        height: size.height
      };
    }
  }
}
function createMermaidCodeBlockRenderer(ctx, input = {}) {
  const lastGood = /* @__PURE__ */ new Map();
  return (token, context) => {
    const kind = detectMermaidDiagram(token.text);
    if (!kind) return void 0;
    const key = context.defaultRender()?.id;
    const options = typeof input === "function" ? input() : input;
    const configuredMaxWidth = options.layoutMaxWidth === void 0 ? 120 : Math.max(1, Math.trunc(options.layoutMaxWidth));
    const layoutMaxWidth = Math.min(configuredMaxWidth, Math.max(1, Math.trunc(ctx.width)));
    try {
      const prepared = prepareDiagram(kind, token.text, options, layoutMaxWidth);
      const diagram = new StaticDiagramRenderable(ctx, prepared);
      if (key) claimLastGood(key, prepared, diagram, lastGood);
      return diagram;
    } catch (error) {
      if (error instanceof MermaidSyntaxError) {
        const previous = key ? lastGood.get(key) : void 0;
        if (previous?.kind === kind) {
          const diagram = new StaticDiagramRenderable(ctx, previous);
          claimLastGood(key, previous, diagram, lastGood);
          return diagram;
        }
        const lines = token.text.split("\n");
        if (error.lineNumber <= 2 || lines.slice(error.lineNumber).some((line) => line.trim())) return void 0;
        try {
          const prepared = prepareDiagram(
            kind,
            lines.slice(0, error.lineNumber - 1).join("\n"),
            options,
            layoutMaxWidth
          );
          if (!prepared.height) return void 0;
          const diagram = new StaticDiagramRenderable(ctx, prepared);
          if (key) claimLastGood(key, prepared, diagram, lastGood);
          return diagram;
        } catch (error2) {
          if (error2 instanceof MermaidSyntaxError || error2 instanceof DiagramCanvasSizeError) return void 0;
          throw error2;
        }
      }
      if (error instanceof DiagramCanvasSizeError) return void 0;
      throw error;
    }
  };
}
function claimLastGood(key, value, owner, cache) {
  const claim = { ...value };
  cache.set(key, claim);
  owner.once(RenderableEvents2.DESTROYED, () => {
    queueMicrotask(() => {
      if (cache.get(key) === claim) cache.delete(key);
    });
  });
}

export { createMermaidCodeBlockRenderer };
