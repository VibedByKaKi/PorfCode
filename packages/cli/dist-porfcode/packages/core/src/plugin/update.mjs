import * as PluginUpdate from "./update.mjs";
import { node as node$1, Service as Service$1, unsupportedService } from '../../../util/src/npm.mjs';
import '../../../util/src/effect-flock.mjs';
import { makeGlobalNode } from '../../../util/src/effect/app-node.mjs';
import { makeUnsafe } from '../effect/keyed-mutex.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, sleep, andThen, suspend, forever, forkScoped, tap, sync, onExit, tapCause, logWarning, option } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { unbounded, publish } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/PubSub.mjs';
import { fromPubSub } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { isSuccess } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Exit.mjs';
import { getOrElse } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { Service as Service$2 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';

const interval = 24 * 60 * 60 * 1e3;
class Service extends Service$2()("@opencode/PluginUpdate") {
}
const layer = effect(
  Service,
  gen(function* () {
    const npm = yield* Service$1;
    const locks = makeUnsafe();
    const status = /* @__PURE__ */ new Map();
    const changes = yield* unbounded();
    const intervals = yield* unbounded();
    let cycle = 0;
    if (npm !== unsupportedService) {
      yield* sleep(interval).pipe(
        andThen(suspend(() => publish(intervals, ++cycle))),
        forever,
        forkScoped
      );
    }
    return Service.of({
      check: (target, options) => locks.withLock(target)(
        gen(function* () {
          const checking = cycle;
          const previous = status.get(target);
          if (!options?.refresh && previous?.cycle === checking) return previous.outdated;
          const outdated = yield* npm.check(target).pipe(
            tapCause((cause) => logWarning("failed to check plugin update", { target, cause })),
            option
          );
          const value = getOrElse(outdated, () => previous?.outdated ?? false);
          status.set(target, { outdated: value, cycle: checking });
          if ((previous?.outdated ?? false) !== value)
            yield* publish(changes, { target, outdated: value, updating: false });
          return value;
        })
      ),
      // Serialize per target so a concurrent update cannot clear the in-progress flag of another still running.
      update: (target) => locks.withLock(target)(
        gen(function* () {
          const outdated = status.get(target)?.outdated ?? false;
          yield* publish(changes, { target, outdated, updating: true });
          yield* npm.update(target).pipe(
            tap(() => sync(() => status.delete(target))),
            onExit(
              (exit) => publish(changes, {
                target,
                outdated: isSuccess(exit) ? false : outdated,
                updating: false
              })
            )
          );
        })
      ),
      changes: () => fromPubSub(changes),
      intervals: () => fromPubSub(intervals)
    });
  })
);
const node = makeGlobalNode({ service: Service, layer, deps: [node$1] });

export { Service, interval, node };
