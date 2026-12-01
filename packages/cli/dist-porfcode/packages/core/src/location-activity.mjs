import * as LocationActivity from "./location-activity.mjs";
import { node as node$1, Service as Service$2 } from './bus.mjs';
import { Service as Service$7 } from './config.mjs';
import { node as node$2, Service as Service$5 } from './job.mjs';
import './location.mjs';
import { Service as Service$8 } from './location-lifecycle.mjs';
import { node as node$3, Service as Service$3, canonical } from './location-service-map.mjs';
import { Durable } from '../../schema/src/session-event.mjs';
import { node as node$4, Service as Service$4 } from './session/execution.mjs';
import { node as node$5, Service as Service$6 } from './session/store.mjs';
import { makeGlobalNode } from '../../util/src/effect/app-node.mjs';
import { Service as Service$1, getOption } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, void as void_, flatMap, addFinalizer, sync, forEach, filter, map, logInfo, sleep, forkScoped, succeed, scoped, catchCause } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Clock } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';
import { fromInputUnsafe, toMillis, zero } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';
import { sliding, clear, take, offerUnsafe } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Queue.mjs';
import { isNone, exists } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { is } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const isSessionEvent = is(Durable);
class Service extends Service$1()("@opencode/LocationActivity") {
}
function layer(options = {}) {
  return effect(
    Service,
    gen(function* () {
      const clock = yield* Clock;
      const bus = yield* Service$2;
      const locations = yield* Service$3;
      const execution = yield* Service$4;
      const jobs = yield* Service$5;
      const sessions = yield* Service$6;
      const timeToLive = fromInputUnsafe(options.timeToLive ?? "60 minutes");
      const entries = /* @__PURE__ */ new Map();
      const wake = yield* sliding(1);
      const key = (ref) => `${canonical(ref).directory}\0${ref.workspaceID ?? ""}`;
      const touchSync = (ref) => {
        entries.set(key(ref), { ref, touchedAt: clock.currentTimeMillisUnsafe() });
        offerUnsafe(wake, void 0);
      };
      const touch = (ref) => sync(() => touchSync(ref));
      const idleTimeout = (ref) => gen(function* () {
        const contexts = yield* locations.cachedContexts(ref);
        if (contexts.length === 0) return timeToLive;
        const timeouts = yield* forEach(contexts, (context) => {
          const config = getOption(context, Service$7);
          if (isNone(config)) return succeed(timeToLive);
          return map(config.value.entries(), (entries2) => {
            const configured = entries2.findLast(
              (entry) => entry.type === "document" && entry.info.experimental?.location_idle_timeout !== void 0
            );
            return configured?.info.experimental?.location_idle_timeout ?? timeToLive;
          });
        });
        return timeouts.reduce(
          (longest, timeout) => longest === false || timeout === false ? false : toMillis(timeout) > toMillis(longest) ? timeout : longest,
          zero
        );
      }).pipe(
        scoped,
        catchCause(() => succeed(timeToLive))
      );
      const retained = (ref) => locations.cachedContexts(ref).pipe(
        map(
          (contexts) => contexts.some(
            (context) => exists(
              getOption(context, Service$8),
              (lifecycle) => lifecycle.isRetained()
            )
          )
        ),
        scoped
      );
      const unsubscribe = yield* bus.listen((event) => {
        if (!isSessionEvent(event) || !event.location) return void_;
        const location = canonical(event.location);
        return locations.has(location).pipe(flatMap((active) => active ? touch(location) : void_));
      });
      yield* addFinalizer(() => unsubscribe);
      if (locations.onBoot) {
        const unwatch = locations.onBoot((ref) => touchSync(canonical(ref)));
        yield* addFinalizer(() => sync(unwatch));
      }
      const sweep = gen(function* () {
        const refs = yield* locations.keys;
        const cached = new Set(refs.map(key));
        yield* forEach(refs, (ref) => entries.has(key(ref)) ? void_ : touch(ref), { discard: true });
        for (const id of entries.keys()) {
          if (!cached.has(id)) entries.delete(id);
        }
        const now = clock.currentTimeMillisUnsafe();
        const expired = yield* filter(
          Array.from(entries.values()),
          (entry) => idleTimeout(entry.ref).pipe(
            map((timeout) => timeout !== false && entry.touchedAt + toMillis(timeout) <= now)
          )
        );
        if (expired.length === 0) return;
        const owners = [
          ...yield* execution.active,
          ...(yield* jobs.runningBackground).flatMap(
            (recovery) => recovery.kind === "subagent" ? [recovery.childSessionID, recovery.parentSessionID] : [recovery.sessionID]
          )
        ];
        const occupied = new Set(
          (yield* forEach(owners, (sessionID) => sessions.get(sessionID))).flatMap(
            (session) => session ? [key(session.location)] : []
          )
        );
        yield* forEach(
          expired,
          (entry) => gen(function* () {
            if (occupied.has(key(entry.ref)) || (yield* retained(entry.ref))) return yield* touch(entry.ref);
            entries.delete(key(entry.ref));
            yield* logInfo("location services evicted", {
              directory: entry.ref.directory,
              workspaceID: entry.ref.workspaceID
            });
            yield* locations.invalidate(entry.ref);
          }),
          { discard: true }
        );
      });
      yield* gen(function* () {
        while (true) {
          if (locations.onBoot) {
            yield* clear(wake);
            if ((yield* locations.keys).length === 0) {
              entries.clear();
              yield* take(wake);
              continue;
            }
          }
          yield* sleep(options.sweepInterval ?? "1 minute");
          yield* sweep;
        }
      }).pipe(forkScoped({ startImmediately: true }));
      return Service.of({});
    })
  );
}
const node = makeGlobalNode({
  service: Service,
  layer: layer(),
  deps: [node$1, node$2, node$3, node$4, node$5]
});

export { Service, layer, node };
