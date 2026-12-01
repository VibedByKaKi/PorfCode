import * as Flag from "./flag.mjs";
import { makeLocationNode } from '../../util/src/effect/app-node.mjs';
import { registry } from '../../schema/src/config/flag.mjs';
import { Event } from '../../schema/src/config.mjs';
import { node as node$3, Service as Service$2 } from './bus.mjs';
import { node as node$1, Service as Service$3 } from './app.mjs';
import { node as node$2, Service as Service$4 } from './config.mjs';
import { Overrides as Overrides$1, resolve as resolve$1 } from './flag/resolve.mjs';
import { Service as Service$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fnUntraced, addFinalizer, forkScoped, map } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { unbounded, shutdown, publish } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/PubSub.mjs';
import { keys } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Record.mjs';
import { runForEach, fromPubSub } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';

class Service extends Service$1()("@opencode/Flag") {
}
const Overrides = Overrides$1;
const resolve = resolve$1;
const make = fnUntraced(function* (updates) {
  const app = yield* Service$3;
  const config = yield* Service$4;
  const overrides = yield* Overrides;
  const changes = yield* unbounded();
  yield* addFinalizer(() => shutdown(changes));
  const resolveEntries = (entries) => resolve({ entries, channel: app.channel, overrides });
  let current = resolveEntries(yield* config.entries());
  const refresh = gen(function* () {
    const next = resolveEntries(yield* config.entries());
    const changed = new Set(
      keys(registry).filter((key) => current[key].enabled !== next[key].enabled)
    );
    current = next;
    if (changed.size > 0) yield* publish(changes, changed);
  });
  yield* updates.pipe(
    runForEach(() => refresh),
    forkScoped({ startImmediately: true })
  );
  yield* refresh;
  return Service.of({
    current: () => current,
    changes: () => fromPubSub(changes),
    all: map(config.entries(), resolveEntries),
    enabled: (key) => map(config.entries(), (entries) => resolveEntries(entries)[key].enabled)
  });
});
const layer = effect(
  Service,
  gen(function* () {
    const bus = yield* Service$2;
    return yield* make(bus.subscribe(Event.Updated));
  })
);
const node = makeLocationNode({
  service: Service,
  layer,
  deps: [node$1, node$2, node$3]
});
Service.use((flags) => flags.all);
const enabled = (key) => Service.use((flags) => flags.enabled(key));

export { Overrides, Service, enabled, layer, node, resolve };
