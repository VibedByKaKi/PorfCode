import { getDefaultExportFromCjs } from './_commonjsHelpers.mjs';
import { __require as requireWebsocketServer } from '../node_modules/.bun/ws@8.21.0/node_modules/ws/lib/websocket-server.mjs';

var websocketServerExports = requireWebsocketServer();
const WebSocketServer = /*@__PURE__*/getDefaultExportFromCjs(websocketServerExports);

export { WebSocketServer as default };
