import { getDefaultExportFromCjs } from './_commonjsHelpers.mjs';
import { __require as requireGrayMatter } from '../node_modules/.bun/gray-matter@4.0.3/node_modules/gray-matter/index.mjs';

var grayMatterExports = requireGrayMatter();
const matter = /*@__PURE__*/getDefaultExportFromCjs(grayMatterExports);

export { matter as default };
