import * as InstancePlugins from "./instance.mjs";
import { makeLocationNode } from '../../../util/src/effect/app-node.mjs';
import { succeed } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { Service as Service$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';

class Service extends Service$1()("@opencode/InstancePlugins") {
}
const node = makeLocationNode({
  service: Service,
  layer: bound([]),
  deps: []
});
function bound(plugins) {
  const duplicates = plugins.filter((plugin, index) => plugins.findIndex((other) => other.id === plugin.id) !== index);
  if (duplicates.length > 0) {
    throw new Error(`duplicate instance plugin ids: ${duplicates.map((plugin) => plugin.id).join(", ")}`);
  }
  const stamped = plugins.map((plugin) => ({ ...plugin, revision: "instance", source: { type: "sdk" } }));
  return succeed(Service, Service.of({ all: () => stamped }));
}

export { Service, bound, node };
