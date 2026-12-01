import { define } from '../../plugin/src/tui/plugin.mjs';
import { createMermaidCodeBlockRenderer } from './markdown.mjs';
import { resolveOpenCodeDiagramPalette } from './palette.mjs';

const Merman = define({
  id: "opencode.merman",
  setup(context) {
    context.markdown.registerCodeBlockRenderer(
      "mermaid",
      createMermaidCodeBlockRenderer(context.renderer, () => ({
        colors: resolveOpenCodeDiagramPalette(context.theme, context.themeMode)
      }))
    );
  }
});

export { Merman as default };
