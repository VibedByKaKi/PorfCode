import * as Location from "./location.mjs";
export { Info, Ref, response } from '../../schema/src/location.mjs';
import { FSUtil } from '../../util/src/fs-util.mjs';
import { node as node$1, Service as Service$3 } from './environment/host.mjs';
import { node as node$2, Service as Service$2 } from './project.mjs';
import { unbound } from '../../util/src/effect/layer-node.mjs';
import { makeLocationNode, tags } from '../../util/src/effect/app-node.mjs';
import { Service as Service$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

class Service extends Service$1()("@opencode/Location") {
}
const node = unbound(Service, tags.values.location);
const layer = (ref) => effect(
  Service,
  gen(function* () {
    const fs = yield* FSUtil.Service;
    const project = yield* Service$2;
    const host = yield* Service$3;
    const local = ref.workspaceID === void 0 && host.available;
    const persist = ref.workspaceID !== void 0 || local && (yield* fs.isDir(ref.directory));
    const resolved = yield* project.resolve(ref.directory, { persist, local });
    return Service.of({
      directory: ref.directory,
      workspaceID: ref.workspaceID,
      project: { id: resolved.id, directory: resolved.directory, canonical: resolved.canonical },
      vcs: resolved.vcs
    });
  })
);
const dependencies = [node$1, FSUtil.node, node$2];
const boundNode = (ref) => makeLocationNode({
  service: Service,
  layer: layer(ref),
  deps: dependencies
});

export { location as Location, Service, boundNode, dependencies, node };
