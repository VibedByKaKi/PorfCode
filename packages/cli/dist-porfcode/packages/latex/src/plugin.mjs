import { define } from '../../plugin/src/tui/plugin.mjs';
import { createLatexCodeBlockRenderer } from './markdown.mjs';

const Latex = define({
  id: "opencode.latex",
  setup(context) {
    const render = createLatexCodeBlockRenderer(context.renderer, () => ({
      text: context.theme.text.base,
      subdued: context.theme.text.muted
    }));
    context.markdown.registerCodeBlockRenderer("latex", render);
    context.markdown.registerCodeBlockRenderer("math", render);
  }
});

export { Latex as default };
