import * as ConfigPluginSource from "./source.mjs";
import '../../../../schema/src/config.mjs';
import '../../../../schema/src/config/plugin.mjs';
import { FSUtil } from '../../../../util/src/fs-util.mjs';
import { resolve } from '../../../../plugin/src/host.mjs';
import { makeLocationNode } from '../../../../util/src/effect/app-node.mjs';
import path__default from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { node as node$1, Service as Service$1 } from '../../config.mjs';
import { node as node$2, Service as Service$2 } from '../../filesystem/watcher.mjs';
import { node as node$3, Service as Service$3 } from '../../location.mjs';
import { discover, names } from '../../plugin/source-directory.mjs';
import { isDirectorySource } from './entry-observer.mjs';
import { effect, succeed } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fn, catchCause, logError, forkScoped, map, forEach, logWarning, sync, orElseSucceed, succeed as succeed$1 } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { unbounded, publish } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/PubSub.mjs';
import { runForEach, merge, filterEffect, map as map$1, fromPubSub, never } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { Service as Service$4 } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { some, none, toArray, getOrElse } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

class Service extends Service$4()("@opencode/ConfigPluginSource") {
}
const layer = effect(
  Service,
  gen(function* () {
    const config = yield* Service$1;
    const watcher = yield* Service$2;
    const fs = yield* FSUtil.Service;
    const location$1 = yield* Service$3;
    const configuredChanges = yield* unbounded();
    const watched = /* @__PURE__ */ new Set();
    const watchConfiguredSources = fn("ConfigPluginSource.watchConfiguredSources")(function* (entries, operations) {
      for (const operation of operations) {
        if (operation.type !== "add" || !path__default.isAbsolute(operation.target)) continue;
        if (watched.has(operation.target)) continue;
        if (isDirectorySource(entries, operation.target, names)) continue;
        watched.add(operation.target);
        const updates = yield* watcher.subscribe({
          path: operation.target,
          type: (yield* fs.isDir(operation.target)) ? "directory" : "file",
          ignore: FSUtil.ignoreGlobs
        });
        yield* updates.pipe(
          runForEach(() => publish(configuredChanges, void 0)),
          catchCause(
            (cause) => logError("configured plugin watch failed", { target: operation.target, cause })
          ),
          forkScoped({ startImmediately: true })
        );
      }
    });
    return Service.of({
      operations: fn("ConfigPluginSource.operations")(function* () {
        const entries = yield* config.entries();
        const operations = yield* scan(fs, location$1, entries);
        yield* watchConfiguredSources(entries, operations);
        return operations;
      }),
      changes: () => merge(
        config.changes().pipe(
          filterEffect(
            (update) => map(
              config.entries(),
              (entries) => isDirectorySource(entries, update.path, names)
            )
          ),
          map$1(() => void 0)
        ),
        fromPubSub(configuredChanges)
      )
    });
  })
);
const node = makeLocationNode({
  service: Service,
  layer,
  deps: [node$1, FSUtil.node, node$2, node$3]
});
makeLocationNode({
  service: Service,
  layer: succeed(
    Service,
    Service.of({
      operations: () => succeed$1([]),
      changes: () => never
    })
  ),
  deps: []
});
function parse(input) {
  if (typeof input !== "string") {
    return { type: "add", target: input.package, options: input.options ?? {} };
  }
  if (!input.startsWith("-")) return { type: "add", target: input, options: {} };
  if (input.length === 1) throw new Error("Plugin remove operation requires a target");
  return { type: "remove", target: input.slice(1) };
}
const scan = fn("ConfigPluginSource.scan")(function* (fs, location, entries) {
  const discovered = yield* forEach(
    entries.filter((entry) => entry.type === "directory"),
    (entry) => discover(fs, entry.path).pipe(
      map((targets) => targets.map((target) => ({ type: "add", target, options: {} })))
    )
  ).pipe(map((items) => items.flat()));
  const configured = entries.filter((entry) => entry.type === "document").flatMap(
    (entry) => (entry.info.plugins ?? []).map(parse).map((operation) => {
      if (operation.type === "remove") return operation;
      const directory = entry.path ? path__default.dirname(entry.path) : location.directory;
      const target = operation.target.startsWith("file://") ? fileURLToPath(operation.target) : operation.target.startsWith("./") || operation.target.startsWith("../") ? path__default.resolve(directory, operation.target) : operation.target;
      return { ...operation, target };
    })
  );
  const resolved = yield* forEach(
    configured,
    (operation) => gen(function* () {
      if (operation.type === "remove" || !path__default.isAbsolute(operation.target)) return some(operation);
      if (yield* fs.isFile(operation.target)) {
        yield* logWarning("configured plugin path must be a directory", { target: operation.target });
        return none();
      }
      return some(operation);
    })
  ).pipe(map((operations) => operations.flatMap(toArray)));
  return yield* forEach(
    [...discovered, ...resolved],
    (operation) => gen(function* () {
      if (operation.type === "remove" || !path__default.isAbsolute(operation.target)) return [operation];
      if (!(yield* fs.existsSafe(operation.target))) return [operation];
      const directory = yield* fs.isDir(operation.target);
      const entrypoints = directory ? yield* sync(() => resolve({ directory: operation.target })) : { server: pathToFileURL(operation.target).href };
      const entrypoint = entrypoints.server ?? entrypoints.gui;
      if (!entrypoint) return [];
      if (directory) {
        const root = yield* fs.resolve(operation.target);
        const resolved2 = yield* fs.resolve(fileURLToPath(entrypoint));
        if (!FSUtil.contains(root, resolved2)) return [];
      }
      const times = yield* forEach(
        [
          ...Object.values(entrypoints).filter((entry) => entry !== void 0).map((entry) => fileURLToPath(entry)),
          path__default.join(directory ? operation.target : path__default.dirname(operation.target), "package.json")
        ],
        (entry) => fs.stat(entry).pipe(
          map((info) => getOrElse(info.mtime, () => /* @__PURE__ */ new Date(0)).getTime()),
          orElseSucceed(() => 0)
        )
      );
      return [{ ...operation, mtime: Math.max(...times) }];
    })
  ).pipe(map((operations) => operations.flat()));
});

export { Service, layer, node };
