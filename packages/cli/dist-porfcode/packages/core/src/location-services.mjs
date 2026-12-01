import { tags } from '../../util/src/effect/app-node.mjs';
import { compile } from '../../util/src/effect/layer-node.mjs';
import { globals, layer } from './instance.mjs';
import './location.mjs';
import { Service } from './location-lifecycle.mjs';
import { settle, node as node$1, Service as Service$2, canonical } from './location-service-map.mjs';
import { fromBuildMemo, fromBuild, buildWithMemoMap, succeed, suspend as suspend$1, unwrap } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, sync, onExit, forkIn, asVoid, suspend, void as void_, addFinalizer as addFinalizer$1, forEach, exit, map, interrupt, orDie, andThen, die, uninterruptible, flatMap, catchCause, succeed as succeed$1, sleep, logWarning, provide as provide$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { fork, addFinalizer, close, provide } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Scope.mjs';
import { empty, set, get as get$1, remove } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/MutableHashMap.mjs';
import { make } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/LayerMap.mjs';
import { isFailure, isSuccess, void as void_$1, map as map$1, interrupt as interrupt$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Exit.mjs';
import { get, make as make$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { getOrUndefined, none, toArray } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { infinity } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';
import { keys, has } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/RcMap.mjs';
import { fromIterable } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/MutableHashSet.mjs';
import { node, Service as Service$1 } from './instance/service.mjs';
import { doneUnsafe, await as _await, makeUnsafe } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Deferred.mjs';
import { equals } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Equal.mjs';
import { getCurrent } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Fiber.mjs';

const HELD_WARNING_AFTER = "30 seconds";
function selector(locations) {
  return Service$1.of({
    provide: (session) => provide$1(locations.get(session.location)),
    live: (session) => locations.has(session.location)
  });
}
function buildLocationServiceMap(replacements = []) {
  return fromBuildMemo(
    (memoMap, owner) => gen(function* () {
      const globalScope = yield* fork(owner);
      let closed = false;
      let deferred;
      let buildingFiber;
      yield* addFinalizer(
        globalScope,
        sync(() => {
          closed = true;
          if (deferred) doneUnsafe(deferred, interrupt$1());
        })
      );
      const reentrant = () => buildingFiber !== void 0 && getCurrent() === buildingFiber;
      const reentrantError = () => new Error("A global service booted a Location while its host was still building globals; boot it after startup");
      const host = suspend(() => {
        if (closed) return interrupt;
        if (deferred) {
          if (reentrant()) return die(reentrantError());
          return _await(deferred);
        }
        const pending = makeUnsafe();
        deferred = pending;
        const build = suspend(() => {
          buildingFiber = getCurrent();
          return buildWithMemoMap(
            compile(globals(stage1), { replacements: stage1 }),
            memoMap,
            globalScope
          );
        }).pipe(
          // Like a Location's other boot failures, a global that fails to build is a defect.
          orDie,
          onExit(
            (exit) => sync(() => {
              buildingFiber = void 0;
              doneUnsafe(
                pending,
                map$1(exit, (context) => ({ tag: tags.values.global, context, replacements }))
              );
            })
          )
        );
        return build.pipe(
          forkIn(globalScope, { startImmediately: true }),
          andThen(_await(pending))
        );
      });
      const privateBuilds = [];
      const boot = (key, resolved) => key.instance ? privateBuilds[key.instance.owner](key.ref, key.instance.key, resolved) : layer(key.ref, { host: resolved });
      const builds = empty();
      const live = /* @__PURE__ */ new Set();
      const listeners = /* @__PURE__ */ new Set();
      const entryScope = (key) => {
        const state = inner.rcMap.state;
        return state._tag === "Open" ? getOrUndefined(get$1(state.map, key))?.scope : void 0;
      };
      const inner = yield* make(
        (key) => {
          for (const listener of listeners) listener(key.ref);
          const build = {};
          set(builds, key, build);
          const tracked = entryScope(key);
          return fromBuild(
            (memoMap2, scope) => gen(function* () {
              if (tracked) {
                live.add(tracked);
                yield* addFinalizer(
                  tracked,
                  sync(() => live.delete(tracked))
                );
              }
              return yield* buildWithMemoMap(boot(key, yield* host), memoMap2, scope);
            }).pipe(
              onExit((exit) => {
                const finish = suspend(() => {
                  if (isSuccess(exit)) {
                    return gen(function* () {
                      const lifecycle = get(exit.value, Service);
                      if (getOrUndefined(get$1(builds, key)) !== build)
                        return yield* lifecycle.shutdown;
                      build.close = lifecycle.shutdown;
                    });
                  }
                  if (getOrUndefined(get$1(builds, key)) !== build) return void_;
                  remove(builds, key);
                  return inner.invalidate(key);
                });
                return isFailure(exit) ? finish.pipe(forkIn(owner, { startImmediately: true }), asVoid) : finish;
              })
            )
          );
        },
        // Retain healthy graphs. Boot failures, not local filesystem probes,
        // decide whether a location (including workspace placement) can retry.
        { idleTimeToLive: infinity }
      );
      yield* addFinalizer$1(
        () => forEach(Array.from(live), (scope) => exit(close(scope, void_$1)), {
          concurrency: "unbounded",
          discard: true
        })
      );
      const cached = map(keys(inner.rcMap), (keys) => Array.from(keys));
      const at = (ref) => ({ ref: canonical(ref), instance: void 0 });
      const get$2 = (key) => suspend$1(() => reentrant() ? unwrap(die(reentrantError())) : inner.get(key));
      const contextEffect = (key) => suspend(() => reentrant() ? die(reentrantError()) : inner.contextEffect(key));
      const evict = (key) => suspend(() => {
        const build = getOrUndefined(get$1(builds, key));
        remove(builds, key);
        const state = inner.rcMap.state;
        const held = state._tag === "Open" ? getOrUndefined(get$1(state.map, key)) : void 0;
        return inner.invalidate(key).pipe(
          andThen(build?.close ?? void_),
          andThen(
            // Borrowers release on shutdown; one that does not keeps every service of this Location running.
            // The timer lives in the Location's scope, so it stops as soon as the last borrower lets go
            // (forking into an already closed scope never starts it).
            held ? sleep(HELD_WARNING_AFTER).pipe(
              andThen(
                suspend(
                  () => logWarning("location still held after shutdown", {
                    directory: key.ref.directory,
                    workspaceID: key.ref.workspaceID,
                    instance: key.instance?.key,
                    holders: held.refCount
                  })
                )
              ),
              forkIn(held.scope),
              asVoid
            ) : void_
          )
        );
      });
      const evictAll = (keys) => forEach(keys, evict, { discard: true, concurrency: "unbounded" }).pipe(uninterruptible);
      const map$2 = {
        get: (ref) => get$2(at(ref)),
        contextEffect: (ref) => contextEffect(at(ref)),
        contextEffectOption: (ref) => suspend(() => reentrant() ? die(reentrantError()) : inner.contextEffectOption(at(ref))),
        cachedContexts: (ref) => {
          const target = canonical(ref);
          return suspend(
            () => reentrant() ? die(reentrantError()) : flatMap(
              cached,
              (keys) => forEach(
                keys.filter((key) => equals(key.ref, target)),
                // Isolate failures/defects per key so one broken sibling never kills a sweep or hides a healthy one.
                (key) => inner.contextEffectOption(key).pipe(catchCause(() => succeed$1(none()))),
                { concurrency: "unbounded" }
              ).pipe(map((items) => items.flatMap(toArray)))
            )
          );
        },
        invalidate: (ref) => {
          const target = canonical(ref);
          return flatMap(cached, (keys) => evictAll(keys.filter((key) => equals(key.ref, target))));
        },
        reload: gen(function* () {
          const keys = yield* cached;
          yield* evictAll(keys);
          yield* settle(keys.map(contextEffect));
        }),
        keys: map(cached, (keys) => Array.from(fromIterable(keys.map((key) => key.ref)))),
        has: (ref) => {
          const target = canonical(ref);
          return map(cached, (keys) => keys.some((key) => equals(key.ref, target)));
        },
        instances: (build) => sync(() => {
          const owner2 = privateBuilds.push(build) - 1;
          const key = (ref, instance) => ({
            ref: canonical(ref),
            instance: { owner: owner2, key: instance }
          });
          return {
            get: (ref, instance) => get$2(key(ref, instance)),
            has: (ref, instance) => has(inner.rcMap, key(ref, instance))
          };
        }),
        onBoot: (listener) => {
          listeners.add(listener);
          return () => {
            listeners.delete(listener);
          };
        }
      };
      const stage1 = [
        // The default selector, for hosts that bring none of their own.
        node.replace(succeed(Service$1, selector(map$2))),
        ...replacements,
        node$1.replace(succeed(Service$2, map$2))
      ];
      return make$1(Service$2, map$2);
    }).pipe(provide(owner))
  );
}

export { buildLocationServiceMap, selector };
