import * as PluginHooks from "./hooks.mjs";
import { makeLocationNode } from '../../../util/src/effect/app-node.mjs';
import '../state.mjs';
import { Service as Service$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fn, fnUntraced, sync } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Scope, addFinalizer } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Scope.mjs';

const eventProviderID = (event) => {
  if (typeof event !== "object" || event === null || !("model" in event)) return void 0;
  const model = event.model;
  if (typeof model !== "object" || model === null || !("providerID" in model)) return void 0;
  return typeof model.providerID === "string" ? model.providerID : void 0;
};
class Service extends Service$1()("@opencode/PluginHooks") {
}
const layer = effect(
  Service,
  gen(function* () {
    const callbacks = /* @__PURE__ */ new Map();
    const key = (domain, name) => `${domain}.${String(name)}`;
    const register = fn("PluginHooks.register")(
      function* (domain, name, callback, options) {
        const scope = yield* Scope;
        const id = key(domain, name);
        let active = true;
        const entry = { callback, options };
        callbacks.set(id, [...callbacks.get(id) ?? [], entry]);
        const dispose = sync(() => {
          if (!active) return;
          active = false;
          const next = (callbacks.get(id) ?? []).filter((item) => item !== entry);
          if (next.length === 0) callbacks.delete(id);
          else callbacks.set(id, next);
        });
        yield* addFinalizer(scope, dispose);
        return { dispose };
      }
    );
    const trigger = fnUntraced(function* (domain, name, event) {
      for (const entry of callbacks.get(key(domain, name)) ?? []) {
        if (entry.options?.providerID !== void 0 && entry.options.providerID !== eventProviderID(event)) continue;
        const result = entry.callback(event);
        yield* result;
      }
      return event;
    });
    const has = (domain, name, providerID) => sync(
      () => (callbacks.get(key(domain, name)) ?? []).some(
        (entry) => entry.options?.providerID === void 0 || entry.options.providerID === providerID
      )
    );
    return Service.of({ has, register, trigger });
  })
);
const node = makeLocationNode({ service: Service, layer, deps: [] });

export { Service, node };
