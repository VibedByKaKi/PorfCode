import { layoutMath } from './layout.mjs';
import { parseLatex } from './parser.mjs';

function renderLatex(source, options = {}) {
  return layoutMath(parseLatex(source, options), options);
}

export { renderLatex };
