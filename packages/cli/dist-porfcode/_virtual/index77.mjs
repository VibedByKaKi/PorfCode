import { getDefaultExportFromCjs } from './_commonjsHelpers.mjs';
import { __require as requireLib } from '../node_modules/.bun/which@6.0.1/node_modules/which/lib/index.mjs';

var libExports = requireLib();
const whichPkg = /*@__PURE__*/getDefaultExportFromCjs(libExports);

export { whichPkg as default };
