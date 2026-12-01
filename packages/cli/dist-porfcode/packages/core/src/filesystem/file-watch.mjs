import * as FileWatch from "./file-watch.mjs";
import { makeGlobalNode } from '../../../util/src/effect/app-node.mjs';
import { FSUtil } from '../../../util/src/fs-util.mjs';
import { Event } from '../../../schema/src/filesystem.mjs';
import { node as node$2, Service as Service$3 } from '../bus.mjs';
import { node as node$1, Service as Service$2 } from './watcher.mjs';
import { Service as Service$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, void as void_, fail, scope, fnUntraced, catchCauseIf, logError, andThen, suspend, forkIn, asVoid, forEach, repeat, forkScoped } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { make } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Semaphore.mjs';
import { fork, close } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Scope.mjs';
import { runForEach } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { hasInterrupts } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';
import { void as void_$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Exit.mjs';
import { currentTimeMillis } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';
import { spaced } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schedule.mjs';
import { toMillis, minutes, hours } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';
import { TaggedError, Struct, optional, Boolean } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const TTL = hours(24);
const SWEEP_INTERVAL = minutes(5);
const MAX_PER_LOCATION = 256;
class DisabledError extends TaggedError()("FileWatch.DisabledError", {}) {
  get message() {
    return "File watching is disabled";
  }
}
class Service extends Service$1()("@opencode/FileWatch") {
}
Struct({
  enabled: optional(Boolean)
});
const layer = (options) => effect(
  Service,
  gen(function* () {
    if (options?.enabled === false) {
      return Service.of({ watch: () => fail(new DisabledError()), unwatch: () => void_ });
    }
    const watcher = yield* Service$2;
    const bus = yield* Service$3;
    const fs = yield* FSUtil.Service;
    const scope$1 = yield* scope;
    const lock = yield* make(1);
    const locations = /* @__PURE__ */ new Map();
    const locationKey = (location) => JSON.stringify([location.directory, location.workspaceID]);
    const remove = (key, file) => {
      const files = locations.get(key);
      const entry = files?.get(file);
      if (!files || !entry) return;
      files.delete(file);
      if (files.size === 0) locations.delete(key);
      return entry;
    };
    const stop = (key, file) => suspend(() => {
      const entry = remove(key, file);
      if (!entry) return void_;
      return close(entry.scope, void_$1);
    });
    const start = fnUntraced(function* (key, input) {
      const child = yield* fork(scope$1);
      yield* gen(function* () {
        const updates = yield* watcher.subscribe({ path: input.file, type: "file" });
        yield* runForEach(
          updates,
          () => gen(function* () {
            const exists = yield* fs.existsSafe(input.file);
            yield* bus.publish(
              Event.Changed,
              { file: input.file, event: exists ? "change" : "unlink" },
              { location: input.location }
            );
          })
        );
      }).pipe(
        catchCauseIf(
          (cause) => !hasInterrupts(cause),
          (cause) => logError("file watch failed", { file: input.file, cause })
        ),
        // The watch ended or failed (e.g. its directory vanished): forget it so the next watch starts a new one.
        // Interrupts skip this. The scope closes from another fiber because closing it interrupts this one.
        andThen(
          lock.withPermit(
            suspend(() => {
              if (locations.get(key)?.get(input.file)?.scope !== child) return void_;
              remove(key, input.file);
              return close(child, void_$1).pipe(forkIn(scope$1), asVoid);
            })
          )
        ),
        forkIn(child, { startImmediately: true })
      );
      return child;
    });
    const sweep = lock.withPermit(
      gen(function* () {
        const now = yield* currentTimeMillis;
        const expired = [...locations].flatMap(
          ([key, files]) => [...files].filter(([, entry]) => entry.expires <= now).map(([file]) => [key, file])
        );
        yield* forEach(expired, ([key, file]) => stop(key, file), { discard: true });
      })
    );
    yield* sweep.pipe(repeat(spaced(SWEEP_INTERVAL)), forkScoped);
    return Service.of({
      watch: (input) => lock.withPermit(
        gen(function* () {
          const key = locationKey(input.location);
          const expires = (yield* currentTimeMillis) + toMillis(TTL);
          const existing = locations.get(key)?.get(input.file);
          if (existing) {
            existing.expires = expires;
            return;
          }
          const full = locations.get(key);
          if (full && full.size >= MAX_PER_LOCATION) {
            const soonest = [...full].reduce((a, b) => b[1].expires < a[1].expires ? b : a);
            yield* stop(key, soonest[0]);
          }
          const entry = { expires, scope: yield* start(key, input) };
          const files = locations.get(key) ?? /* @__PURE__ */ new Map();
          files.set(input.file, entry);
          locations.set(key, files);
        })
      ),
      unwatch: (input) => lock.withPermit(stop(locationKey(input.location), input.file))
    });
  })
);
function configured(options) {
  return makeGlobalNode({ service: Service, layer: layer(options), deps: [node$1, node$2, FSUtil.node] });
}
const node = configured();

export { DisabledError, MAX_PER_LOCATION, SWEEP_INTERVAL, Service, TTL, configured, layer, node };
