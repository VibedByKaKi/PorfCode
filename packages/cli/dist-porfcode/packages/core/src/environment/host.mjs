import * as EnvironmentHost from "./host.mjs";
import { node as node$1 } from '../../../util/src/cross-spawn-spawner.mjs';
import { makeGlobalNode } from '../../../util/src/effect/app-node.mjs';
import { ChildProcessSpawner } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/process/ChildProcessSpawner.mjs';
import { spawner } from './unavailable.mjs';
import { effect, succeed } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { map } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Service as Service$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';

class Service extends Service$1()("@opencode/EnvironmentHost") {
}
succeed(Service, Service.of({ available: false }));
const layer = effect(
  Service,
  map(
    ChildProcessSpawner,
    (spawner$1) => (
      // Fallback for callers that only replace CrossSpawnSpawner with EnvironmentUnavailable.layer.
      Service.of({ available: spawner$1 !== spawner })
    )
  )
);
const node = makeGlobalNode({
  service: Service,
  layer,
  deps: [node$1]
});

export { Service, node };
