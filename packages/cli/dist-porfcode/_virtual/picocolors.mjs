import { getDefaultExportFromCjs } from './_commonjsHelpers.mjs';
import { __require as requirePicocolors } from '../node_modules/.bun/picocolors@1.1.1/node_modules/picocolors/picocolors.mjs';

var picocolorsExports = /*@__PURE__*/ requirePicocolors();
const color = /*@__PURE__*/getDefaultExportFromCjs(picocolorsExports);

export { color as default };
