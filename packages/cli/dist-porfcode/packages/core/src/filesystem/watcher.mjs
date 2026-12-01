import * as Watcher from "./watcher.mjs";
import { w as wrapperExports } from '../../../../_virtual/wrapper.mjs';
import { makeGlobalNode } from '../../../util/src/effect/app-node.mjs';
import { FSUtil } from '../../../util/src/fs-util.mjs';
import { isRecord } from '../../../util/src/record.mjs';
import { lazy } from '../util/lazy.mjs';
import { watch } from 'node:fs';
import path__default from 'path';
import load from './watcher-binding.mjs';
import { Service as Service$1, get as get$1, empty as empty$1, add } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { effect, effectContext, build, provide, succeed as succeed$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, succeed, fnUntraced, void as void_, logInfo, try as try_, map, logError, catch as catch_, undefined as undefined_, as, promise, onInterrupt, sync, timeout, catchCause, acquireRelease, ignoreCause, andThen } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { empty, unwrap, fromSubscription } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { make, get } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/RcMap.mjs';
import { subscribe, isShutdown, shutdown, unbounded, publishUnsafe } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/PubSub.mjs';
import { makeRuntime } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/FiberSet.mjs';
import { pretty } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';

const SUBSCRIBE_TIMEOUT_MS = 1e4;
const watcher = lazy(() => {
  try {
    return wrapperExports.createWrapper(load());
  } catch {
    return;
  }
});
function getBackend() {
  if (process.platform === "win32") return "windows";
  if (process.platform === "darwin") return "fs-events";
  if (process.platform === "linux") return "inotify";
}
class Native extends Service$1()("@opencode/Watcher/Native") {
}
class Service extends Service$1()("@opencode/Watcher") {
}
class Test extends Service$1()("@opencode/Watcher/Test") {
}
const layer = (options) => effect(
  Service,
  gen(function* () {
    if (options?.enabled === false) {
      return Service.of({ subscribe: () => succeed(empty) });
    }
    const native = yield* Native;
    const watchers = yield* make({
      lookup: (key) => gen(function* () {
        const pubsub = yield* acquireRelease(unbounded(), (pubsub2) => shutdown(pubsub2));
        const subscription = yield* acquireRelease(
          native.subscribe({
            ...key,
            publish: (update) => publishUnsafe(pubsub, update)
          }),
          (subscription2) => subscription2 ? promise(() => subscription2.unsubscribe()).pipe(
            ignoreCause,
            andThen(logInfo("watcher stopped", { path: key.target, type: key.type }))
          ) : void_,
          // Native subscription may stay pending up to SUBSCRIBE_TIMEOUT_MS;
          // scope shutdown must not wait behind an uninterruptible acquisition.
          { interruptible: true }
        );
        if (!subscription) {
          yield* shutdown(pubsub);
          return pubsub;
        }
        yield* logInfo("watcher started", {
          path: key.target,
          type: key.type,
          backend: subscription.backend,
          ignores: key.ignore.length
        });
        return pubsub;
      })
    });
    const subscribe$1 = fnUntraced(function* (input, onReady = void_) {
      const target = path__default.resolve(input.path);
      const ignore = [...new Set(input.type === "directory" ? input.ignore ?? [] : [])].toSorted();
      const names = [...new Set(input.type === "entries" ? input.names : [])].toSorted();
      yield* logInfo("watcher subscribe", {
        path: target,
        type: input.type,
        ignores: ignore.length
      });
      return unwrap(
        gen(function* () {
          const pubsub = yield* get(watchers, { type: input.type, target, ignore, names });
          const subscription = yield* subscribe(pubsub);
          if (yield* isShutdown(pubsub)) return empty;
          yield* onReady;
          return fromSubscription(subscription);
        })
      );
    });
    return Service.of({ subscribe: subscribe$1 });
  })
);
effectContext(
  gen(function* () {
    const subscriptions = [];
    const active = /* @__PURE__ */ new Map();
    const native = Native.of({
      subscribe: (input) => sync(() => {
        subscriptions.push(
          input.type === "file" ? { path: input.target, type: "file" } : input.type === "entries" ? { path: input.target, type: "entries", names: input.names } : input.ignore.length > 0 ? { path: input.target, type: "directory", ignore: input.ignore } : { path: input.target, type: "directory" }
        );
        const ignored = input.ignore.map((entry) => path__default.resolve(input.target, entry));
        active.set(input.publish, (target) => {
          if (input.type === "file") return target === input.target;
          if (input.type === "entries")
            return path__default.dirname(target) === input.target && input.names.includes(path__default.basename(target));
          return FSUtil.contains(input.target, target) && !ignored.some((entry) => FSUtil.contains(entry, target));
        });
        return {
          unsubscribe: () => {
            active.delete(input.publish);
            return Promise.resolve();
          }
        };
      })
    });
    const context = yield* build(layer().pipe(provide(succeed$1(Native, native))));
    const test = Test.of({
      subscribe: get$1(context, Service).subscribe,
      emit: (update) => sync(() => {
        const target = path__default.resolve(update.path);
        active.forEach((matches, publish) => {
          if (matches(target)) publish(update);
        });
      }),
      subscriptions: () => sync(() => [...subscriptions])
    });
    return empty$1().pipe(add(Service, test), add(Test, test));
  })
);
const nativeLayer = effect(
  Native,
  gen(function* () {
    const runFork = yield* makeRuntime();
    return Native.of({
      subscribe: (input) => {
        if (input.type === "file" || input.type === "entries") {
          const directory = input.type === "file" ? path__default.dirname(input.target) : input.target;
          const names = new Set(input.type === "file" ? [path__default.basename(input.target)] : input.names);
          return try_({
            try: () => watch(directory, { recursive: false }, (_event, file) => {
              if (file && !names.has(file)) return;
              for (const name of file ? [file] : names) {
                input.publish({ path: path__default.join(directory, name), type: "update" });
              }
            }),
            catch: (error) => error
          }).pipe(
            map((subscription) => {
              subscription.on(
                "error",
                (error) => runFork(logError("watcher callback failed", { path: directory, error }))
              );
              return { unsubscribe: () => Promise.resolve(subscription.close()), backend: "node" };
            }),
            // A missing directory (ENOENT) ends subscriber streams instead of crashing the watch.
            catch_(
              (error) => isRecord(error) && error.code === "ENOENT" ? undefined_ : logError("failed to watch directory", { path: directory, error }).pipe(as(void 0))
            )
          );
        }
        return subscribeDirectory(watcher(), getBackend(), input.target, input.ignore, input.publish, runFork);
      }
    });
  })
);
const nativeNode = makeGlobalNode({ service: Native, layer: nativeLayer, deps: [] });
function configured(options) {
  return makeGlobalNode({ service: Service, layer: layer(options), deps: [nativeNode] });
}
const node = configured();
function subscribeDirectory(native, backend, directory, ignore, publish, runFork) {
  if (!native || !backend) {
    return logError("watcher backend not supported", { directory, platform: process.platform }).pipe(
      as(void 0)
    );
  }
  const callback = (error, updates) => {
    if (error) runFork(logError("watcher callback failed", { error }));
    for (const update of updates) publish(update);
  };
  const pending = native.subscribe(directory, callback, { ignore: [...ignore], backend });
  return promise(() => pending).pipe(
    map((subscription) => ({ unsubscribe: () => subscription.unsubscribe(), backend })),
    // Interruption (including the timeout below) abandons the pending native
    // subscription, so close it once it eventually resolves.
    onInterrupt(
      () => sync(() => {
        pending.then((subscription) => subscription.unsubscribe()).catch(() => {
        });
      })
    ),
    timeout(SUBSCRIBE_TIMEOUT_MS),
    catchCause(
      (cause) => logError("failed to subscribe", {
        directory,
        cause: pretty(cause)
      }).pipe(as(void 0))
    )
  );
}

export { Native, Service, Test, configured, layer, nativeLayer, node };
