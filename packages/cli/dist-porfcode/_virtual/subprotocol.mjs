import { getDefaultExportFromCjs } from './_commonjsHelpers.mjs';
import { __require as requireSubprotocol } from '../node_modules/.bun/ws@8.21.0/node_modules/ws/lib/subprotocol.mjs';

var subprotocolExports = requireSubprotocol();
const subprotocol = /*@__PURE__*/getDefaultExportFromCjs(subprotocolExports);

export { subprotocol as default };
