import * as App from "./app.mjs";
import { makeGlobalNode } from '../../util/src/effect/app-node.mjs';
import { Service as Service$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { succeed } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';

class Service extends Service$1()("@opencode/App") {
}
function make(input = {}) {
  return {
    name: input.name ?? "opencode",
    version: input.version ?? "unknown",
    channel: input.channel ?? "unknown"
  };
}
function useragent(app) {
  return `opencode/${app.channel}/${app.version}/${app.name}`;
}
const layer = (input) => succeed(Service, make(input));
const configured = (input) => makeGlobalNode({ service: Service, layer: layer(input), deps: [] });
const node = configured();

export { Service, configured, layer, make, node, useragent };
