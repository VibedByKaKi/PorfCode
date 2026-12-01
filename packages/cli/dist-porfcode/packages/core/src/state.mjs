import * as State from "./state.mjs";
import { gen, withSpan, fn, annotateCurrentSpan, void as void_, uninterruptible, suspend, uninterruptibleMask, forEach, fnUntraced, provideService, exit } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Scope, addFinalizer } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Scope.mjs';
import { Reference } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { await as await_ } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Fiber.mjs';
import { isFailure, asVoidAll } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Exit.mjs';
import { hasInterruptsOnly } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';

const CurrentGroup = Reference("@opencode/State/CurrentGroup", {
  defaultValue: () => void 0
});
function group(report) {
  const group2 = { failed: false, registrations: /* @__PURE__ */ new Set(), report };
  return (effect) => provideService(effect, CurrentGroup, group2);
}
function disable(group2, failure) {
  if (group2.failed) return;
  group2.failed = true;
  const notifications = /* @__PURE__ */ new Set();
  for (const registration of group2.registrations) {
    registration.remove();
    notifications.add(registration.notify);
  }
  group2.report(
    failure,
    forEach(notifications, (notify) => notify, { discard: true })
  );
}
const CurrentBatch = Reference("@opencode/State/CurrentBatch", {
  defaultValue: () => void 0
});
function batch(effect) {
  return run(effect, false);
}
function shutdown(effect) {
  return run(effect, true);
}
function run(effect, shutdown2) {
  return uninterruptibleMask(
    (restore) => gen(function* () {
      const current = yield* CurrentBatch;
      if (current?.active && !shutdown2) return yield* restore(effect);
      const batch2 = { active: true, shutdown: shutdown2, notifications: /* @__PURE__ */ new Set() };
      const exit$1 = yield* restore(effect.pipe(provideService(CurrentBatch, batch2))).pipe(exit);
      batch2.active = false;
      const notifications = yield* forEach(batch2.notifications, (notify) => restore(notify).pipe(exit));
      yield* asVoidAll([exit$1, ...notifications]);
      return yield* exit$1;
    })
  );
}
function reconcile(root, fork, work) {
  return gen(function* () {
    const exit = yield* await_(fork(work()));
    if (isFailure(exit) && root.state._tag === "Closed" && hasInterruptsOnly(exit.cause)) return;
    yield* exit;
  });
}
function changes(project, notify) {
  let published;
  return (state) => suspend(() => {
    const next = JSON.stringify(project(state)) ?? "";
    if (next === published) return void_;
    published = next;
    return notify(state);
  });
}
const inherit = fnUntraced(function* () {
  const batch2 = yield* CurrentBatch;
  return (effect) => provideService(effect, CurrentBatch, batch2);
});
function create(options) {
  let state = options.initial();
  const transforms = /* @__PURE__ */ new Set();
  let dirty = false;
  let closed = false;
  let version = 0;
  const invalidate = () => {
    dirty = true;
    version++;
  };
  const get = () => {
    if (closed || !dirty) return state;
    while (true) {
      const started = version;
      const next = options.initial();
      const editor = options.editor(next);
      for (const transform of transforms) {
        try {
          transform.run(editor);
        } catch (cause) {
          if (!transform.group) throw cause;
          disable(transform.group, { state: options.name ?? "anonymous", cause });
        }
        if (version !== started) break;
      }
      if (version !== started) continue;
      state = next;
      dirty = false;
      return state;
    }
  };
  const notify = gen(function* () {
    if (closed) return;
    const value = get();
    if (options.notify) yield* options.notify(value);
  }).pipe(withSpan("State.notify"));
  const changed = uninterruptibleMask(
    (restore) => gen(function* () {
      if (closed) return;
      invalidate();
      const batch2 = yield* CurrentBatch;
      if (batch2?.active) {
        if (batch2.shutdown) {
          closed = true;
          return;
        }
        batch2.notifications.add(notify);
        return;
      }
      yield* restore(notify);
    })
  );
  return {
    get,
    invalidate,
    revision: () => version,
    transform: fn("State.transform")(function* (update) {
      yield* annotateCurrentSpan("state", options.name ?? "anonymous");
      const scope = yield* Scope;
      const group2 = yield* CurrentGroup;
      if (group2?.failed) return { dispose: void_ };
      return yield* uninterruptible(
        gen(function* () {
          const transform = { run: update, group: group2 };
          const registration = {
            remove: () => {
              if (!transforms.delete(transform)) return false;
              group2?.registrations.delete(registration);
              invalidate();
              return true;
            },
            notify: changed
          };
          const dispose = uninterruptible(suspend(() => registration.remove() ? changed : void_));
          transforms.add(transform);
          group2?.registrations.add(registration);
          yield* addFinalizer(scope, dispose);
          yield* changed;
          return { dispose };
        })
      );
    }),
    reload: () => changed
  };
}

export { batch, changes, create, group, inherit, reconcile, shutdown };
