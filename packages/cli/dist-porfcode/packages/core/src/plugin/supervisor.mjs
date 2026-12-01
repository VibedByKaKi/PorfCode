import * as PluginSupervisor from "./supervisor.mjs";
import { Event } from '../../../schema/src/config.mjs';
import { node as node$4, Service as Service$3 } from '../config/plugin/source.mjs';
import { makeLocationNode } from '../../../util/src/effect/app-node.mjs';
import { node as node$6, Service as Service$4 } from '../bus.mjs';
import { node as node$7, Service as Service$6 } from '../../../util/src/npm.mjs';
import { node as node$1 } from '../plugin.mjs';
import { node as node$3, Service as Service$2 } from './instance.mjs';
import { requirements, list, guarded } from './internal.mjs';
import { make, LoadError, source } from './module.mjs';
import { node as node$2, Service as Service$1, Updated } from './sdk.mjs';
import { node as node$5, Service as Service$5 } from './update.mjs';
import { node as node$8 } from '../filesystem/watcher.mjs';
import { effectDiscard } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, addFinalizer, void as void_, fn, forEach, logWarning, catchCause, map, flatMap, sync, andThen, forkScoped, logError, as } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Service } from './service.mjs';
import { sliding, offer } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Queue.mjs';
import { tap, filter, concat, succeed, fromQueue, debounce, runForEach } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { squash } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';
import { ID } from '../../../schema/src/plugin.mjs';

const resolve = fn("PluginSupervisor.resolve")(function* (modules, pre, post, operations, install, running) {
  const matches = (selector, target) => selector === "*" || (selector.endsWith(".*") ? target.startsWith(selector.slice(0, -1)) : selector === target);
  const definitions = [...pre, ...post];
  const enabled = new Set(definitions.map((plugin) => plugin.id));
  const packages = /* @__PURE__ */ new Map();
  const pending = /* @__PURE__ */ new Set();
  const failures = /* @__PURE__ */ new Map();
  const plugins = () => [...definitions, ...packages.values()];
  for (const operation of operations) {
    if (operation.type === "remove") {
      if (operation.target === "*") failures.clear();
      plugins().filter((plugin2) => matches(operation.target, plugin2.id) && !guarded.has(plugin2.id)).forEach((plugin2) => enabled.delete(plugin2.id));
      continue;
    }
    const matched = plugins().filter((plugin2) => matches(operation.target, plugin2.id));
    const selectsPlugins = matched.length > 0 || operation.target === "*" || operation.target.endsWith(".*") || operation.target.startsWith("opencode.");
    if (selectsPlugins) {
      matched.forEach((plugin2) => enabled.add(plugin2.id));
      continue;
    }
    const plugin = yield* modules.load(operation, { install }).pipe(
      catchCause((cause) => {
        const ref = `err_${crypto.randomUUID().slice(0, 8)}`;
        const error = squash(cause);
        return logWarning("failed to load plugin", { target: operation.target, ref, cause }).pipe(
          as({ error: error instanceof LoadError ? error.message : "Plugin failed to load", ref })
        );
      })
    );
    if ("blocked" in plugin) {
      const previous2 = packages.get(operation.target);
      if (previous2) enabled.delete(previous2.id);
      packages.delete(operation.target);
      failures.delete(operation.target);
      continue;
    }
    if ("pending" in plugin) {
      pending.add(operation.target);
      continue;
    }
    if ("error" in plugin) {
      failures.set(operation.target, {
        source: source(operation.target),
        state: { status: "failed", error: plugin.error, ref: plugin.ref },
        features: { server: true }
      });
      const retained = packages.get(operation.target) ?? running.get(operation.target);
      if (!retained) continue;
      packages.set(operation.target, retained);
      enabled.add(retained.id);
      continue;
    }
    failures.delete(operation.target);
    const previous = packages.get(operation.target);
    if (previous) enabled.delete(previous.id);
    packages.set(operation.target, plugin);
    enabled.add(plugin.id);
  }
  const ordered = [
    ...pre.filter((plugin) => enabled.has(plugin.id)),
    ...[...packages.values()].filter((plugin) => enabled.has(plugin.id)),
    ...post.filter((plugin) => enabled.has(plugin.id))
  ];
  const duplicate = (plugin, index) => ordered.findIndex((other) => other.id === plugin.id) !== index;
  return {
    plugins: ordered.filter((plugin, index) => !duplicate(plugin, index)),
    packages: new Map([...packages].filter(([, plugin]) => enabled.has(plugin.id))),
    failures: [
      ...failures.values(),
      ...ordered.filter(duplicate).map((plugin$1) => ({
        id: ID.make(plugin$1.id),
        source: plugin$1.source ?? { type: "builtin" },
        state: { status: "failed", error: `Duplicate plugin ID: ${plugin$1.id}` },
        features: plugin$1.features ?? { server: true }
      }))
    ],
    pending: [...pending]
  };
});
const layer = effectDiscard(
  gen(function* () {
    const registry = yield* Service;
    const sdk = yield* Service$1;
    const instance = yield* Service$2;
    const sources = yield* Service$3;
    const modules = yield* make();
    const bus = yield* Service$4;
    const updates = yield* Service$5;
    const npm = yield* Service$6;
    const internal = yield* list();
    let release = yield* registry.hold();
    yield* addFinalizer(() => release ?? void_);
    yield* addFinalizer(registry.close);
    let packages = /* @__PURE__ */ new Set();
    let running = /* @__PURE__ */ new Map();
    let outdated = /* @__PURE__ */ new Set();
    const updating = /* @__PURE__ */ new Set();
    const attempted = /* @__PURE__ */ new Map();
    let cycle = 0;
    let generation = 0;
    let observed = 0;
    const activate = fn("PluginSupervisor.activate")(function* () {
      const current = ++generation;
      const pre = [...internal.pre, ...sdk.all(), ...instance.all()];
      const post = internal.post;
      const operations = yield* sources.operations();
      const immediate = yield* resolve(modules, pre, post, operations, false, running);
      const source = (source2) => source2.type === "package" ? {
        ...source2,
        ...outdated.has(source2.target) ? { outdated: true } : {},
        ...updating.has(source2.target) ? { updating: true } : {}
      } : source2;
      const apply = (resolved2) => registry.activate(
        resolved2.plugins.map((plugin) => plugin.source ? { ...plugin, source: source(plugin.source) } : plugin),
        resolved2.failures.map((failure) => ({ ...failure, source: source(failure.source) }))
      );
      yield* apply(immediate);
      const resolved = immediate.pending.length ? yield* resolve(modules, pre, post, operations, true, running) : immediate;
      if (resolved !== immediate) yield* apply(resolved);
      running = resolved.packages;
      yield* forEach(
        resolved.failures,
        (failure) => gen(function* () {
          if (failure.source.type !== "package") return;
          const target = failure.source.target;
          const kept = resolved.packages.get(target)?.source;
          if (kept?.type !== "package" || !kept.version) return;
          const installed = (yield* npm.resolve(target)).version;
          if (!installed || installed === kept.version) return;
          if (!(yield* npm.reject(target, installed))) return;
          yield* logWarning("kept the running plugin version after the new one failed to load", {
            target,
            version: kept.version
          });
        }).pipe(catchCause((cause) => logWarning("failed to reject plugin version", { cause }))),
        { discard: true }
      );
      const targets = new Set(
        [...resolved.plugins, ...resolved.failures].flatMap(
          (plugin) => plugin.source?.type === "package" ? [plugin.source.target] : []
        )
      );
      packages = targets;
      yield* forEach(
        targets,
        (target) => updates.check(target).pipe(map((available) => [target, available])),
        { concurrency: "unbounded" }
      ).pipe(
        flatMap(
          (checked) => gen(function* () {
            if (current !== generation) return;
            yield* forEach(
              checked.filter(([target, available]) => available && attempted.get(target) !== cycle),
              ([target]) => (
                // Recorded first: the update itself triggers reloads, which check again while it runs.
                sync(() => attempted.set(target, cycle)).pipe(
                  andThen(npm.follows(target)),
                  flatMap((follows) => follows ? updates.update(target) : void_),
                  catchCause((cause) => logWarning("failed to update plugin", { target, cause }))
                )
              ),
              { concurrency: "unbounded", discard: true }
            );
            const next = new Set(checked.flatMap(([target, available]) => available ? [target] : []));
            if (next.size === outdated.size && [...next].every((target) => outdated.has(target))) return;
            outdated = next;
            yield* apply(resolved);
          })
        ),
        forkScoped({ startImmediately: true })
      );
    });
    const triggers = yield* sliding(1);
    const notify = gen(function* () {
      observed++;
      if (!release) release = yield* registry.hold();
      yield* offer(triggers, observed);
    });
    const watch = (stream) => stream.pipe(
      runForEach(() => notify),
      forkScoped({ startImmediately: true })
    );
    yield* watch(sources.changes());
    yield* watch(modules.changes());
    yield* watch(updates.intervals().pipe(tap((next) => sync(() => cycle = next))));
    yield* watch(bus.subscribe([Event.Updated, Updated]));
    yield* watch(
      updates.changes().pipe(
        filter((update) => packages.has(update.target)),
        tap(
          (update) => sync(() => {
            update.outdated ? outdated.add(update.target) : outdated.delete(update.target);
            update.updating ? updating.add(update.target) : updating.delete(update.target);
          })
        )
      )
    );
    yield* concat(succeed(0), fromQueue(triggers).pipe(debounce("100 millis"))).pipe(
      runForEach(
        (target) => gen(function* () {
          yield* activate().pipe(catchCause((cause) => logError("failed to reload plugins", { cause })));
          if (observed !== target) return;
          const settled = release;
          release = void 0;
          if (settled) yield* settled;
        })
      ),
      forkScoped({ startImmediately: true })
    );
  })
);
const nodeDeps = [
  node$1,
  node$2,
  node$3,
  node$4,
  node$5,
  node$6,
  node$7,
  node$8,
  requirements
];
const node = makeLocationNode({ name: "plugin-supervisor", layer, deps: nodeDeps });

export { layer, node };
