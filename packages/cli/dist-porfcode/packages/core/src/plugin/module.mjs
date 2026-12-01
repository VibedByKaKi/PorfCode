import * as PluginModule from "./module.mjs";
import { resolve, packageID, load as load$1 } from '../../../plugin/src/host.mjs';
import { GuiBundle } from '../../../schema/src/plugin.mjs';
import { createPluginSources } from '../../../plugin/src/source.mjs';
import { Hash } from '../../../util/src/hash.mjs';
import { Service as Service$2 } from '../../../util/src/npm.mjs';
import path__default from 'path';
import { stat, readFile } from 'node:fs/promises';
import { pathToFileURL, fileURLToPath } from 'url';
import { fromPromise } from '../../../plugin/src/promise/adapter.mjs';
import { Service } from '../config.mjs';
import { decision, statements } from '../managed-policy.mjs';
import { Service as Service$1 } from '../filesystem/watcher.mjs';
import { fn, scope, promise, ensuring, forkIn, acquireRelease, sync, gen, log, mapError, void as void_ } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { makeRuntimePromise } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/FiberSet.mjs';
import { unbounded, publish } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/PubSub.mjs';
import { make as make$1, succeed, await as _await } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Deferred.mjs';
import { runForEach, fromPubSub } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { decodeUnknownEffect, TaggedError, String, optional, Defect, Struct, Union, declare } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const make = fn("PluginModule.make")(function* () {
  const config = yield* Service;
  const watcher = yield* Service$1;
  const scope$1 = yield* scope;
  const runPromise = yield* makeRuntimePromise();
  const changes = yield* unbounded();
  const watched = /* @__PURE__ */ new Set();
  const watch = fn("PluginModule.watch")(function* (file) {
    if (watched.has(file)) return;
    watched.add(file);
    const ready = yield* make$1();
    const target = yield* promise(() => watchTarget(file));
    const updates = yield* watcher.subscribe(target, succeed(ready, void 0));
    yield* updates.pipe(
      runForEach(() => publish(changes, void 0)),
      ensuring(succeed(ready, void 0)),
      forkIn(scope$1, { startImmediately: true })
    );
    yield* _await(ready);
  });
  const sources = yield* acquireRelease(
    sync(() => createPluginSources((file) => runPromise(watch(file)))),
    (sources2) => sync(() => sources2.dispose())
  );
  return {
    load: (operation, options) => gen(function* () {
      const version = operation.target.lastIndexOf("@");
      const target = path__default.isAbsolute(operation.target) || version <= 0 ? operation.target : operation.target.slice(0, version);
      if (decision(statements(yield* config.entries()), "plugin.use", target) === "deny")
        return { blocked: true };
      return yield* load(operation, sources, watch, options);
    }),
    changes: () => fromPubSub(changes)
  };
});
function source(target, version) {
  if (path__default.isAbsolute(target)) return { type: "local", path: target };
  return { type: "package", target, ...version ? { version } : {} };
}
function watchTarget(file) {
  return stat(file).then(
    (info) => ({ path: file, type: info.isDirectory() ? "directory" : "file" }),
    (cause) => {
      if (path__default.dirname(file) === file) throw cause;
      return watchTarget(path__default.dirname(file));
    }
  );
}
const GuiOptions = GuiBundle.fields.options;
const Module = Struct({
  default: Union([
    Struct({
      id: String,
      effect: declare((input) => typeof input === "function")
    }),
    Struct({
      id: String,
      setup: declare(
        (input) => typeof input === "function"
      )
    })
  ])
});
class LoadError extends TaggedError()("PluginModule.LoadError", {
  message: String,
  cause: optional(Defect())
}) {
}
const load = fn("PluginModule.load")(function* (operation, sources, watch, options) {
  const local = path__default.isAbsolute(operation.target);
  const npm = yield* Service$2;
  const installed = local ? void 0 : options?.install === false ? yield* npm.resolve(operation.target) : yield* npm.add(operation.target);
  const entrypoints = local && (yield* promise(() => stat(operation.target))).isFile() ? { server: pathToFileURL(operation.target).href } : yield* sync(() => resolve(installed ?? { directory: operation.target }));
  const entrypoint = entrypoints.server;
  const found = entrypoint || entrypoints.gui;
  if (!local && options?.install === false && !found) return { pending: true };
  if (!found) return yield* new LoadError({ message: `Plugin entrypoint not found: ${operation.target}` });
  yield* log({ msg: "loading plugin", id: operation.target, entrypoint: found });
  const server = entrypoint ? yield* loadServer(entrypoint, local ? sources : void 0, installed?.revision) : void 0;
  const plugin = server?.plugin ?? {
    id: packageID(installed ?? { directory: operation.target }),
    effect: () => void_
  };
  const revision = JSON.stringify([operation, server ? server.version : installed?.revision]);
  const gui = local && entrypoints.gui ? fileURLToPath(entrypoints.gui) : void 0;
  if (gui) yield* watch(gui);
  const bundle = gui ? Hash.sha256(yield* promise(() => readFile(gui))) : void 0;
  const guiOptions = entrypoints.gui ? yield* decodeUnknownEffect(GuiOptions)(operation.options).pipe(
    mapError(
      (cause) => new LoadError({ message: "Plugin options must be JSON to reach its ./gui-experimental", cause })
    )
  ) : {};
  return {
    id: plugin.id,
    features: {
      ...entrypoint ? { server: true } : {},
      ...entrypoints.tui ? { tui: true } : {},
      ...entrypoint && entrypoints.rpc ? { rpc: true } : {},
      ...entrypoints.gui ? { gui: true } : {}
    },
    gui: entrypoints.gui ? { file: entrypoints.gui, revision: Hash.sha256(JSON.stringify([revision, bundle])), options: guiOptions } : void 0,
    revision,
    source: source(operation.target, installed?.version),
    effect: (host) => plugin.effect({ ...host, options: operation.options })
  };
});
const loadServer = fn("PluginModule.loadServer")(function* (entrypoint, sources, revision) {
  const loaded = yield* promise(
    () => sources ? sources.read(entrypoint) : load$1(entrypoint).then((module) => ({ module, version: revision }))
  );
  const value = (yield* decodeUnknownEffect(Module)(loaded.module).pipe(
    mapError(
      (cause) => new LoadError({
        message: "Plugin must export a default definition with an id and an effect or setup function.",
        cause
      })
    )
  )).default;
  return { plugin: "effect" in value ? value : fromPromise(value), version: loaded.version };
});

export { LoadError, make, source };
