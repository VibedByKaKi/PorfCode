import { getDefaultExportFromCjs } from './_commonjsHelpers.mjs';
import { __require as requireExtension } from '../node_modules/.bun/ws@8.21.0/node_modules/ws/lib/extension.mjs';

var extensionExports = requireExtension();
const extension = /*@__PURE__*/getDefaultExportFromCjs(extensionExports);

export { extension as default };
