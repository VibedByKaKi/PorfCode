import * as LocationLifecycle from "./location-lifecycle.mjs";
import { makeLocationNode } from '../../util/src/effect/app-node.mjs';
import { Shutdown } from '../../schema/src/location-event.mjs';
import { node as node$1, Service as Service$2 } from './bus.mjs';
import { node as node$5, Service as Service$5 } from './form.mjs';
import { node as node$2, Service as Service$3 } from './location.mjs';
import { canonical } from './location-service-map.mjs';
import { node as node$3, Service as Service$4 } from './permission.mjs';
import { node as node$4, Service as Service$7 } from './project.mjs';
import { node as node$6, Service as Service$6 } from './rpc.mjs';
import { DurableDefinitions, Durable } from '../../schema/src/session-event.mjs';
import { Service as Service$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, scope, void as void_, addFinalizer, suspend, ensuring, uninterruptible, acquireRelease, sync } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Ref } from '../../schema/src/location.mjs';
import { make, succeed, await as _await } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Deferred.mjs';
import { is } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const isSessionEvent = is(Durable);
const durableSessionEventTypes = new Set(
  DurableDefinitions.map((definition) => definition.type)
);
class Service extends Service$1()("@opencode/LocationLifecycle") {
}
const layer = effect(
  Service,
  gen(function* () {
    const bus = yield* Service$2;
    const location$1 = yield* Service$3;
    const permission = yield* Service$4;
    const forms = yield* Service$5;
    const rpc = yield* Service$6;
    const project = yield* Service$7;
    const scope$1 = yield* scope;
    const self = canonical(
      Ref.make({ directory: location$1.directory, workspaceID: location$1.workspaceID })
    );
    yield* project.activate(location$1.project.id);
    const unsubscribe = yield* bus.listen((event) => {
      if (!event.location || !durableSessionEventTypes.has(event.type)) return void_;
      const ref = canonical(event.location);
      if (ref.directory !== self.directory || ref.workspaceID !== self.workspaceID) return void_;
      if (!isSessionEvent(event)) return void_;
      return project.activate(location$1.project.id, { forkIn: scope$1 });
    });
    yield* addFinalizer(() => unsubscribe);
    let closed = false;
    let retained = 0;
    const done = yield* make();
    const shutdown = suspend(() => {
      if (closed) return _await(done);
      closed = true;
      return gen(function* () {
        yield* permission.close;
        yield* forms.close;
        yield* rpc.close;
        yield* bus.publish(
          Shutdown,
          {},
          {
            location: Ref.make({ directory: location$1.directory, workspaceID: location$1.workspaceID })
          }
        );
      }).pipe(ensuring(succeed(done, void 0)));
    }).pipe(uninterruptible);
    return Service.of({
      isClosed: () => closed,
      shutdown,
      awaitShutdown: _await(done),
      retain: acquireRelease(
        sync(() => {
          retained++;
        }),
        () => sync(() => {
          retained--;
        })
      ),
      isRetained: () => retained > 0
    });
  })
);
const node = makeLocationNode({
  service: Service,
  layer,
  deps: [node$1, node$2, node$3, node$4, node$5, node$6]
});

export { Service, node };
