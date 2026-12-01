import { d as distExports$1 } from '../../../../../_virtual/index81.mjs';
import { d as distExports } from '../../../../../_virtual/index82.mjs';
import { constructorOptions, proxy } from './options.mjs';
import WebSocket from '../../../../../_virtual/websocket.mjs';
import '../../../../../_virtual/stream.mjs';
import '../../../../../_virtual/extension.mjs';
import '../../../../../_virtual/permessage-deflate.mjs';
import '../../../../../_virtual/receiver.mjs';
import '../../../../../_virtual/sender.mjs';
import '../../../../../_virtual/subprotocol.mjs';
import '../../../../../_virtual/websocket-server.mjs';
import { succeed } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { WebSocketConstructor } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/socket/Socket.mjs';

const proxyAgent = (url, selectedProxy) => {
  if (!selectedProxy) return void 0;
  if (url.startsWith("wss:") || selectedProxy.startsWith("https:")) return new distExports.HttpsProxyAgent(selectedProxy);
  return new distExports$1.HttpProxyAgent(selectedProxy);
};
const layer = succeed(WebSocketConstructor, (url, input) => {
  const config = constructorOptions(input);
  const native = {
    headers: config.headers,
    agent: proxyAgent(url, proxy(url)),
    // Reject redirects before headers can cross an origin boundary; the caller safely falls back to HTTP.
    followRedirects: false
  };
  return config.protocols ? new WebSocket(url, config.protocols, native) : new WebSocket(url, native);
});

export { layer };
