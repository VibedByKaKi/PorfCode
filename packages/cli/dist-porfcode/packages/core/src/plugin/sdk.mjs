import * as SdkPlugins from "./sdk.mjs";
import { makeGlobalNode } from '../../../util/src/effect/app-node.mjs';
import { node as node$1, Service as Service$1, ephemeral } from '../bus.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, sync, andThen, asVoid } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Service as Service$2 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';

const Updated = ephemeral({ type: "sdk.plugin.updated", schema: {} });
class Service extends Service$2()("@opencode/SdkPlugins") {
}
const layer = effect(
  Service,
  gen(function* () {
    const bus = yield* Service$1;
    const plugins = /* @__PURE__ */ new Map();
    let revision = 0;
    return Service.of({
      register: (plugin) => sync(() => {
        plugins.set(plugin.id, { ...plugin, revision: String(++revision), source: { type: "sdk" } });
      }).pipe(andThen(bus.publish(Updated, {}, { global: true })), asVoid),
      all: () => [...plugins.values()]
    });
  })
);
const node = makeGlobalNode({ service: Service, layer, deps: [node$1] });

export { Service, Updated, layer, node };
