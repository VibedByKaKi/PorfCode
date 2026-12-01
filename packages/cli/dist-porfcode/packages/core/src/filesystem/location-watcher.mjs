import * as LocationWatcher from "./location-watcher.mjs";
import { makeLocationNode } from '../../../util/src/effect/app-node.mjs';
import { Event } from '../../../schema/src/filesystem.mjs';
import path__default from 'path';
import { node as node$4, Service as Service$3 } from '../bus.mjs';
import { FSUtil } from '../../../util/src/fs-util.mjs';
import { node as node$3, Service as Service$4 } from '../git.mjs';
import { node as node$2, Service as Service$1 } from '../location.mjs';
import { node as node$5 } from '../plugin.mjs';
import { node as node$6, Service as Service$5 } from './location-watcher-policy.mjs';
import { node as node$1, Service as Service$2 } from './watcher.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, cached, orElseSucceed, withSpan, catchCause, logError, as, addFinalizer, catchCauseIf, forkScoped, forkIn } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { close, make } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Scope.mjs';
import { void as void_ } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Exit.mjs';
import { awaitActivation } from '../plugin/service.mjs';
import { hasInterrupts } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';
import { makeUnsafe } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Semaphore.mjs';
import { runForEach } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { Service as Service$6 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';

class Service extends Service$6()("@opencode/LocationWatcher") {
}
const layer = effect(
  Service,
  gen(function* () {
    const location$1 = yield* Service$1;
    const watcher = yield* Service$2;
    const bus = yield* Service$3;
    const fs = yield* FSUtil.Service;
    const git = yield* Service$4;
    const policy = yield* Service$5;
    const publish = (update) => bus.publish(Event.Changed, {
      file: update.path,
      event: update.type === "create" ? "add" : update.type === "update" ? "change" : "unlink"
    });
    const target = yield* cached(
      gen(function* () {
        if (location$1.vcs?.type === "git") {
          const resolved = (yield* git.repo.discover(location$1.directory))?.gitDirectory;
          const vcs = resolved ? yield* fs.realPath(resolved).pipe(orElseSucceed(() => resolved)) : void 0;
          if (vcs) return { path: path__default.join(vcs, "HEAD"), aliases: [".git", vcs, ...resolved ? [resolved] : []] };
        }
        if (location$1.vcs?.type === "hg") {
          const store = location$1.vcs.store;
          const vcs = yield* fs.realPath(store).pipe(orElseSucceed(() => store));
          return { path: path__default.join(vcs, "branch"), aliases: [".hg", vcs] };
        }
      }).pipe(
        withSpan("LocationWatcher.target", { attributes: { directory: location$1.directory } }),
        catchCause(
          (cause) => logError("failed to resolve location watcher target", { cause }).pipe(as(void 0))
        )
      )
    );
    const lock = makeUnsafe(1);
    let stopped = false;
    let active;
    const reconcile = () => lock.withPermit(
      gen(function* () {
        if (stopped) return;
        const resolved = yield* target;
        const ignore = policy.current();
        const next = resolved && !resolved.aliases.some((alias) => ignore.includes(alias)) ? resolved.path : void 0;
        if (active?.path === next) return;
        if (active) yield* close(active.scope, void_);
        active = void 0;
        if (!next) return;
        const scope = yield* make();
        active = { path: next, scope };
        yield* gen(function* () {
          const updates = yield* watcher.subscribe({ path: next, type: "file" });
          yield* runForEach(updates, publish);
        }).pipe(
          catchCauseIf(
            (cause) => !hasInterrupts(cause),
            (cause) => logError("location watcher subscription failed", { path: next, cause })
          ),
          forkIn(scope, { startImmediately: true })
        );
      }).pipe(withSpan("LocationWatcher.reconcile", { attributes: { directory: location$1.directory } }))
    );
    yield* addFinalizer(
      () => lock.withPermit(
        gen(function* () {
          stopped = true;
          if (active) yield* close(active.scope, void_);
          active = void 0;
        })
      )
    );
    yield* policy.observe(reconcile);
    yield* gen(function* () {
      yield* awaitActivation;
      yield* reconcile();
    }).pipe(
      catchCauseIf(
        (cause) => !hasInterrupts(cause),
        (cause) => logError("failed to start location watcher", { cause })
      ),
      forkScoped({ startImmediately: true })
    );
    return Service.of({});
  })
);
const node = makeLocationNode({
  service: Service,
  layer,
  deps: [node$1, FSUtil.node, node$2, node$3, node$4, node$5, node$6]
});

export { Service, node };
