import * as Environments from "./environments.mjs";
import { node as node$2 } from '../../../util/src/cross-spawn-spawner.mjs';
import { makeGlobalNode } from '../../../util/src/effect/app-node.mjs';
import { ChildProcessSpawner } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/process/ChildProcessSpawner.mjs';
import { node as node$3, Service as Service$2 } from '../machine/machines.mjs';
import { node as node$4, Service as Service$3, isID, NotFound } from '../workspace.mjs';
import { node as node$1, Service as Service$1 } from './host.mjs';
import '../../../util/src/process.mjs';
import './files.mjs';
import { local, bare, localID, unavailable, workspace } from './environment.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fn, as, catch as catch_, succeed, catchTag, map } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Service as Service$4 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';

const ready = { _tag: "Ready" };
const cold = { _tag: "Cold" };
class Service extends Service$4()("@opencode/Environments") {
}
const layer = effect(
  Service,
  gen(function* () {
    const host = yield* Service$1;
    const spawner = yield* ChildProcessSpawner;
    const machines = yield* Service$2;
    const workspaces = yield* Service$3;
    const local$1 = host.available ? local(spawner) : bare(spawner);
    const sandbox = (id) => map(workspaces.connect(id), (driver) => workspace(id, driver));
    return Service.of({
      get: fn("Environments.get")(function* (id) {
        if (id === localID) return local$1;
        if (isID(id)) return yield* sandbox(id);
        return yield* machines.get(id).pipe(catchTag("Machines.NotFound", (error) => succeed(unavailable(id, error))));
      }),
      lookup: fn("Environments.lookup")(function* (id) {
        if (id === localID) return local$1;
        if (isID(id)) {
          if (!(yield* workspaces.exists(id))) return yield* new NotFound({ workspaceID: id });
          return yield* sandbox(id);
        }
        return yield* machines.get(id);
      }),
      has: fn("Environments.has")(function* (id) {
        if (id === localID) return true;
        if (isID(id)) return yield* workspaces.exists(id);
        return (yield* machines.list()).some((info) => info.id === id);
      }),
      availability: fn("Environments.availability")(function* (id) {
        if (id === localID) return ready;
        if (isID(id)) {
          if (yield* workspaces.connected(id)) return ready;
          if (yield* workspaces.exists(id)) return cold;
          return { _tag: "Unavailable", error: new NotFound({ workspaceID: id }) };
        }
        return yield* machines.ready(id).pipe(
          as(ready),
          catch_((error) => succeed({ _tag: "Unavailable", error }))
        );
      })
    });
  })
);
const node = makeGlobalNode({
  service: Service,
  layer,
  deps: [node$1, node$2, node$3, node$4]
});

export { Service, node };
