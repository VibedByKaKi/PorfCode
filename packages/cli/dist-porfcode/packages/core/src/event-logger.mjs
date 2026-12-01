import * as EventLogger from "./event-logger.mjs";
import { makeGlobalNode } from '../../util/src/effect/app-node.mjs';
import { node as node$1, Service } from './bus.mjs';
import { effectDiscard } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, void as void_, logInfo, addFinalizer } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const EVENT_TYPES = /* @__PURE__ */ new Set(["agent.updated", "provider.updated", "model.updated", "command.updated", "config.updated"]);
const layer = effectDiscard(
  gen(function* () {
    const bus = yield* Service;
    const unsubscribe = yield* bus.listen(
      (event) => EVENT_TYPES.has(event.type) ? logInfo("event", { event }) : void_
    );
    yield* addFinalizer(() => unsubscribe);
  })
);
const node = makeGlobalNode({ name: "event-logger", layer, deps: [node$1] });

export { layer, node };
