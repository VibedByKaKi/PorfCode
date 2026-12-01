import * as ProviderRefresh from "./refresh.mjs";
import { Service } from '../../bus.mjs';
import { Event } from '../../credential.mjs';
import { key } from '../../integration/connection.mjs';
import { interval } from '../../shared-cache.mjs';
import { gen, forkScoped, fnUntraced, flatMap, asVoid, suspend, sleep, andThen, forever, uninterruptible, forkChild, void as void_ } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { filter, runForEach } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { make, run, clear } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/FiberHandle.mjs';
import { equals } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Equal.mjs';
import { infinity } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';
import { join } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Fiber.mjs';
import { makeUnsafe } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Semaphore.mjs';

const onSwitch = (integrationID, effect) => gen(function* () {
  const bus = yield* Service;
  yield* bus.subscribe(Event.Switched).pipe(
    filter((event) => event.data.integrationID === integrationID),
    runForEach(() => effect),
    forkScoped({ startImmediately: true })
  );
});
const reloadIfChanged = (load, reload) => load.pipe(flatMap((changed) => changed ? reload : void_));
const switched = (load, apply) => gen(function* () {
  const fresh = yield* load({ force: true }).pipe(forkChild({ startImmediately: true }));
  yield* load({ interval: infinity }).pipe(flatMap(apply));
  yield* join(fresh).pipe(flatMap(apply));
});
const start = fnUntraced(function* (input) {
  const interval$1 = input.interval ?? interval;
  const lock = makeUnsafe(1);
  const loading = yield* make();
  const polling = yield* make();
  const state = { current: input.initial };
  const load = (options) => suspend(() => input.load(state.current, { interval: interval$1, ...options }));
  const apply = (next) => lock.withPermit(
    gen(function* () {
      if (key(next.connection) !== key(yield* input.active)) return;
      yield* next.poll ?? next.connection !== void 0 ? run(
        polling,
        sleep(interval$1).pipe(
          andThen(run(loading, refresh, { onlyIfMissing: true })),
          forever
        ),
        { onlyIfMissing: true }
      ) : clear(polling);
      if (equals(next.value, state.current)) return;
      state.current = next.value;
      yield* input.reload;
    })
  ).pipe(uninterruptible);
  const refresh = load({}).pipe(flatMap(apply));
  yield* onSwitch(input.integrationID, run(loading, switched(load, apply)));
  yield* run(loading, refresh, { onlyIfMissing: true }).pipe(forkScoped);
  return {
    get current() {
      return state.current;
    },
    refresh: run(loading, refresh).pipe(asVoid)
  };
});

export { onSwitch, reloadIfChanged, start, switched };
