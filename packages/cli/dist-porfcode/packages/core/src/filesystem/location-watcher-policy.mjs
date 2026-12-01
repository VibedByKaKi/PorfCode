import * as LocationWatcherPolicy from "./location-watcher-policy.mjs";
import { makeLocationNode } from '../../../util/src/effect/app-node.mjs';
import { create } from '../state.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, forEach, fn, sync } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Scope, addFinalizer } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Scope.mjs';
import { Service as Service$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';

class Service extends Service$1()("@opencode/LocationWatcherPolicy") {
}
const layer = effect(
  Service,
  gen(function* () {
    const listeners = /* @__PURE__ */ new Set();
    const state = create({
      name: "location-watcher-policy",
      initial: () => ({ ignore: [] }),
      editor: (editor) => ({
        add: (ignore) => editor.ignore.push(...ignore),
        list: () => editor.ignore
      }),
      // Read per listener: a reentrant transform inside an earlier listener must reach later ones.
      notify: () => forEach(listeners, (listener) => listener(current()), { discard: true })
    });
    const current = () => state.get().ignore;
    const observe = fn("LocationWatcherPolicy.observe")(function* (listener) {
      const scope = yield* Scope;
      let active = true;
      const dispose = sync(() => {
        if (!active) return;
        active = false;
        listeners.delete(listener);
      });
      listeners.add(listener);
      yield* addFinalizer(scope, dispose);
      return { dispose };
    });
    return Service.of({
      transform: state.transform,
      reload: state.reload,
      current,
      observe
    });
  })
);
const node = makeLocationNode({ service: Service, layer, deps: [] });

export { Service, node };
