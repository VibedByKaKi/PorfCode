import '../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import stringWidth from '../../../node_modules/.bun/string-width@7.2.0/node_modules/string-width/index.mjs';
import { renderLatex } from './render.mjs';
import { LatexParseError } from './types.mjs';
import { CodeRenderable2, TextRenderable2, ScrollBoxRenderable2, RenderableEvents2 } from '../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-3npdqdk0.mjs';
import { parseColor2, StyledText2, createTextAttributes2 } from '../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

function createLatexCodeBlockRenderer(context, options) {
  const lastGood = /* @__PURE__ */ new Map();
  return (block, render) => {
    const fallback = render.defaultRender();
    const key = fallback?.id;
    const previous = key ? lastGood.get(key) : void 0;
    const retained = previous && block.text.startsWith(previous.source) ? previous : void 0;
    const streaming = fallback instanceof CodeRenderable2 && fallback.streaming && !block.closed;
    const layout = layoutLatex(block.text);
    const frame = layout ? { source: block.text, layout } : streaming && retained ? { ...retained } : void 0;
    if (!frame) return fallback ?? void 0;
    const palette = options();
    const text = parseColor2(palette.text);
    const subdued = parseColor2(palette.subdued);
    const formula = new TextRenderable2(context, {
      content: new StyledText2(
        frame.layout.cells.flatMap((row, index) => [
          ...Array.from(row).flatMap((cell, column) => {
            if (column > 0 && stringWidth(row[column - 1]?.char ?? "") > 1) return [];
            return [
              {
                __isChunk: true,
                text: cell?.char ?? " ",
                fg: /^[()[\]{}|\u221a\u239b-\u23ad\u2500-\u257f]$/u.test(cell?.char ?? "") ? subdued : text,
                attributes: createTextAttributes2({
                  bold: cell?.style?.bold || /^[=<>\u2260\u2261\u2264\u2265\u2248]$/u.test(cell?.char ?? ""),
                  italic: cell?.style?.italic,
                  dim: cell?.style?.dim
                })
              }
            ];
          }),
          ...index < frame.layout.height - 1 ? [{ __isChunk: true, text: "\n", fg: text }] : []
        ])
      ),
      width: "100%",
      minWidth: frame.layout.width,
      height: frame.layout.height,
      wrapMode: "none",
      selectable: false,
      flexShrink: 0
    });
    const viewport = new ScrollBoxRenderable2(context, {
      width: "100%",
      height: frame.layout.height,
      flexShrink: 0,
      marginTop: 1,
      scrollX: true,
      scrollY: false,
      onMouseScroll(event) {
        if (event.modifiers.shift || event.scroll?.direction === "left" || event.scroll?.direction === "right") {
          event.stopPropagation();
        }
      }
    });
    viewport.horizontalScrollBar.visible = false;
    viewport.verticalScrollBar.visible = false;
    viewport.add(formula);
    if (key) {
      lastGood.set(key, frame);
      viewport.once(RenderableEvents2.DESTROYED, () => {
        queueMicrotask(() => {
          if (lastGood.get(key) === frame) lastGood.delete(key);
        });
      });
    }
    return viewport;
  };
}
function layoutLatex(source) {
  try {
    return renderLatex(source, { strict: true, displayMode: true });
  } catch (error) {
    if (error instanceof LatexParseError || error instanceof RangeError) return void 0;
    throw error;
  }
}

export { createLatexCodeBlockRenderer };
