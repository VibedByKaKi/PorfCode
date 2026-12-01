import * as Plugin from "./plugin.mjs";
import { ID, Event } from '../../schema/src/plugin.mjs';
export { GuiBundle, Info, Source, State } from '../../schema/src/plugin.mjs';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { makeLocationNode } from '../../util/src/effect/app-node.mjs';
import '../../util/src/effect/layer-node.mjs';
import { Service as Service$1 } from './bus.mjs';
import { requirements, make as make$2 } from './plugin/host.mjs';
import { Service } from './plugin/service.mjs';
export { awaitActivation } from './plugin/service.mjs';
import { inherit, group, batch, changes, shutdown } from './state.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fn, promise, context, fnUntraced, provideContext, suspend, updateContext, withSpan, onExit, void as void_, exit, logWarning, die, acquireUseRelease, forEach, catchCause, logError, flatMap, ensuring, forkScoped, catchCauseIf, forever, addFinalizer, sync, asVoid } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { make, fork, Scope, close } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Scope.mjs';
import { make as make$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Latch.mjs';
import { unbounded, take, offerUnsafe } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Queue.mjs';
import { make as make$3, add, get } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { CurrentLoggers } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Logger.mjs';
import { MinimumLogLevel } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/References.mjs';
import { isFailure, isSuccess, void as void_$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Exit.mjs';
import { pretty, die as die$1, hasInterrupts } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';
import { makeUnsafe } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Semaphore.mjs';

const layer = effect(
  Service,
  gen(function* () {
    const bus = yield* Service$1;
    const scope = yield* make();
    const active = /* @__PURE__ */ new Map();
    const lock = makeUnsafe(1);
    const ready = yield* make$1(true);
    const pending = /* @__PURE__ */ new Set();
    let closed = false;
    const holdUnsafe = () => {
      if (closed) return void_;
      const token = {};
      pending.add(token);
      ready.closeUnsafe();
      return sync(() => {
        if (pending.delete(token) && pending.size === 0) ready.openUnsafe();
      });
    };
    const hold = () => sync(holdUnsafe);
    const pendingFailures = yield* unbounded();
    let discovered = [];
    let inventory = [];
    const snapshot = () => [...Array.from(active.values()).map(slotInfo), ...discovered];
    const publish = changes(
      (items) => [items, Array.from(active.values(), (entry) => entry.plugin.gui?.revision)],
      () => bus.publish(Event.Updated, {}).pipe(asVoid)
    );
    const list = fn("Plugin.list")(function* () {
      return inventory;
    });
    const gui = fn("Plugin.gui")(function* (id) {
      const gui2 = active.get(id)?.plugin.gui;
      if (!gui2) return void 0;
      const code = yield* promise(() => readFile(fileURLToPath(gui2.file), "utf8"));
      return { code, revision: gui2.revision, options: gui2.options };
    });
    const hostContext = yield* context();
    const load = fnUntraced(function* (plugin) {
      const activation = { plugin, scope: yield* fork(scope) };
      const inherit$1 = yield* inherit();
      const grouped = group((failure, refresh) => {
        activation.failure = {
          error: `Plugin disabled after ${failure.state}.transform failed. Check server logs for details.`,
          ref: `err_${crypto.randomUUID().slice(0, 8)}`
        };
        offerUnsafe(pendingFailures, {
          plugin,
          scope: activation.scope,
          failure,
          refresh,
          ref: activation.failure.ref,
          release: holdUnsafe()
        });
      });
      const host = yield* make$2({ list }, plugin.id).pipe(provideContext(hostContext));
      const exit$1 = yield* suspend(() => plugin.effect(host)).pipe(
        grouped,
        inherit$1,
        updateContext(
          (context) => make$3(Scope, activation.scope).pipe(
            add(CurrentLoggers, get(context, CurrentLoggers)),
            add(MinimumLogLevel, get(context, MinimumLogLevel))
          )
        ),
        withSpan("Plugin.load", { attributes: { "plugin.id": plugin.id } }),
        onExit(
          (exit2) => isFailure(exit2) && !activation.failure ? close(activation.scope, exit2) : void_
        ),
        exit
      );
      if (activation.failure || isSuccess(exit$1)) return { activation };
      yield* logWarning("failed to load plugin", {
        "plugin.id": plugin.id,
        cause: exit$1.cause
      });
      return { error: pretty(exit$1.cause) };
    });
    const activate = fn("Plugin.activate")(function* (plugins, failures = []) {
      const definitions = plugins.map((plugin) => ({ ...plugin, id: ID.make(plugin.id) }));
      const ids = /* @__PURE__ */ new Set();
      for (const definition of definitions) {
        if (ids.has(definition.id)) yield* die(new Error(`Duplicate plugin ID: ${definition.id}`));
        ids.add(definition.id);
      }
      yield* acquireUseRelease(
        hold(),
        () => lock.withPermit(
          gen(function* () {
            if (closed) return;
            discovered = failures;
            const current = Array.from(active.values());
            const changed = definitions.findIndex((definition, index) => {
              const entry = current[index];
              return entry?.plugin.id !== definition.id || entry.plugin.revision !== definition.revision;
            });
            const prefix = changed === -1 ? definitions.length : changed;
            for (const definition of definitions.slice(0, prefix)) {
              const entry = active.get(definition.id);
              if (entry) active.set(definition.id, { ...entry, plugin: definition });
            }
            if (prefix === definitions.length && active.size === definitions.length) {
              inventory = snapshot();
              yield* publish(inventory);
              return;
            }
            yield* batch(
              gen(function* () {
                const previous = new Map(Array.from(active.entries()).slice(prefix));
                yield* forEach(
                  Array.from(previous.entries()).toReversed(),
                  ([id, slot]) => gen(function* () {
                    active.delete(id);
                    if (!slot.activation || slot.activation.failure) return;
                    yield* close(slot.activation.scope, void_$1).pipe(
                      catchCause(
                        (cause) => logError("failed to clean up plugin", { "plugin.id": id, cause })
                      )
                    );
                  }),
                  { discard: true }
                );
                for (const definition of definitions.slice(prefix)) {
                  const slot = previous.get(definition.id);
                  if (slot?.activation?.failure && slot.plugin.revision === definition.revision) {
                    active.set(definition.id, { ...slot, plugin: definition });
                    continue;
                  }
                  const result = yield* load(definition);
                  if (result.activation !== void 0) {
                    active.set(definition.id, {
                      plugin: definition,
                      activation: result.activation
                    });
                    continue;
                  }
                  active.set(definition.id, { plugin: definition, error: result.error });
                  const fallback = slot?.activation;
                  if (!fallback || fallback.failure) continue;
                  const restored = yield* load(fallback.plugin);
                  if (restored.activation !== void 0) {
                    active.set(definition.id, {
                      plugin: definition,
                      activation: restored.activation,
                      error: result.error
                    });
                    continue;
                  }
                  yield* logError("failed to restore plugin; deactivating", {
                    "plugin.id": definition.id
                  });
                }
                inventory = snapshot();
              })
            );
            yield* publish(inventory);
          })
        ),
        (release) => release
      );
    });
    yield* take(pendingFailures).pipe(
      flatMap(
        (item) => gen(function* () {
          yield* logWarning("disabled plugin after transform failure", {
            "plugin.id": item.plugin.id,
            state: item.failure.state,
            ref: item.ref,
            cause: die$1(item.failure.cause)
          });
          yield* lock.withPermit(
            gen(function* () {
              if (closed) return;
              inventory = snapshot();
              const refreshed = yield* batch(item.refresh).pipe(exit);
              yield* publish(inventory);
              if (isFailure(refreshed))
                yield* logWarning("failed to refresh state after disabling plugin", {
                  "plugin.id": item.plugin.id,
                  ref: item.ref,
                  cause: refreshed.cause
                });
            })
          );
        }).pipe(
          // Cleanup must also be scheduled if an inventory observer fails. User finalizers
          // may await readiness, so never join them under the activation lock or readiness hold.
          ensuring(
            close(item.scope, void_$1).pipe(
              catchCause(
                (cause) => logWarning("failed to clean up disabled plugin", {
                  "plugin.id": item.plugin.id,
                  ref: item.ref,
                  cause
                })
              ),
              forkScoped({ startImmediately: true })
            )
          ),
          catchCauseIf(
            (cause) => !hasInterrupts(cause),
            (cause) => logError("failed to report disabled plugin", {
              "plugin.id": item.plugin.id,
              ref: item.ref,
              cause
            })
          ),
          ensuring(item.release)
        )
      ),
      forever,
      forkScoped
    );
    const close$1 = (exit) => lock.withPermit(
      gen(function* () {
        closed = true;
        pending.clear();
        ready.openUnsafe();
        active.clear();
        yield* shutdown(close(scope, exit));
      })
    );
    yield* addFinalizer(close$1);
    return Service.of({
      activate,
      close: close$1,
      awaitActivation: ready.await,
      hold,
      list,
      gui
    });
  })
);
function slotInfo(slot) {
  const failure = slot.activation?.failure ?? (slot.error === void 0 ? void 0 : { error: slot.error });
  return {
    id: slot.plugin.id,
    source: slot.plugin.source ?? { type: "builtin" },
    state: failure === void 0 ? { status: "active" } : { status: "failed", ...failure },
    // Built-in and SDK plugins are server parts; a package lists its own parts.
    features: slot.plugin.features ?? { server: true }
  };
}
const node = makeLocationNode({
  service: Service,
  layer,
  deps: [requirements]
});

export { Event, ID, plugin as Plugin, Service, node };
