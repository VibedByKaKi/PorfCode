import { getDefaultExportFromCjs } from './_commonjsHelpers.mjs';
import { __require as requireWebsocket } from '../node_modules/.bun/ws@8.21.0/node_modules/ws/lib/websocket.mjs';

var websocketExports = requireWebsocket();
const WebSocket = /*@__PURE__*/getDefaultExportFromCjs(websocketExports);

export { WebSocket as default };
