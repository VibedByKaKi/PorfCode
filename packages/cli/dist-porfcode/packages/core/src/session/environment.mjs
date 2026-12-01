import * as SessionEnvironment from "./environment.mjs";
import { makeGlobalNode } from '../../../util/src/effect/app-node.mjs';
import '../../../schema/src/session.mjs';
import { sync } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { sync as sync$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Service as Service$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';

class Service extends Service$1()("@opencode/SessionEnvironment") {
}
const layer = sync(Service, () => {
  const environments = /* @__PURE__ */ new Map();
  return Service.of({
    get: (sessionID) => sync$1(() => environments.get(sessionID)),
    set: (sessionID, variables) => sync$1(() => {
      environments.set(sessionID, { ...variables });
    }),
    clear: (sessionID) => sync$1(() => {
      environments.delete(sessionID);
    })
  });
});
const node = makeGlobalNode({ service: Service, layer, deps: [] });

export { Service, node };
