import { getDefaultExportFromCjs } from './_commonjsHelpers.mjs';
import { __require as requireNode } from '../node_modules/.bun/isomorphic-ws@5.0.0_cb72dcd9952e90a1/node_modules/isomorphic-ws/node.mjs';

var nodeExports = requireNode();
const WebSocket = /*@__PURE__*/getDefaultExportFromCjs(nodeExports);

export { WebSocket as default };
