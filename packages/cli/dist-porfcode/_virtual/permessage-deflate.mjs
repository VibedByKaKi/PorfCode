import { getDefaultExportFromCjs } from './_commonjsHelpers.mjs';
import { __require as requirePermessageDeflate } from '../node_modules/.bun/ws@8.21.0/node_modules/ws/lib/permessage-deflate.mjs';

var permessageDeflateExports = requirePermessageDeflate();
const permessageDeflate = /*@__PURE__*/getDefaultExportFromCjs(permessageDeflateExports);

export { permessageDeflate as default };
