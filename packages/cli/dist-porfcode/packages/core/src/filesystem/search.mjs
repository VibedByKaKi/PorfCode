import * as FileSystemSearch from "./search.mjs";
import { makeLocationNode } from '../../../util/src/effect/app-node.mjs';
import path__default from 'path';
import { available, create } from './fff.node.mjs';
import fuzzysort from '../../../../_virtual/fuzzysort.mjs';
import { Entry } from '../../../schema/src/filesystem.mjs';
import '../../../util/src/process.mjs';
import '../environment/files.mjs';
import { node as node$2, Service as Service$3 } from '../environment/environment.mjs';
import { node as node$1, Service as Service$2 } from '../location.mjs';
import { node as node$3, Service as Service$4 } from '../ripgrep.mjs';
import { RelativePath } from '../../../schema/src/schema.mjs';
import { UnavailableError } from './error.mjs';
import { isHome, names } from './protected.mjs';
import { Service as Service$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { unwrap, effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, sync, orDie, fail, suspend, void as void_, onExit, forkIn, flatMap, addFinalizer, logWarning, sleep, timeoutOption, uninterruptible } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Scope } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Scope.mjs';
import { Clock } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';
import { doneUnsafe, await as _await, makeUnsafe } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Deferred.mjs';
import { toMillis, seconds } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';

class Service extends Service$1()("@opencode/FileSystem/Search") {
}
const REFRESH_INTERVAL = toMillis("10 seconds");
function emptyIndex() {
  return { files: /* @__PURE__ */ new Map(), directories: /* @__PURE__ */ new Map() };
}
function search(index, input, sep) {
  const items = input.type === "file" ? Array.from(index.files.values()) : input.type === "directory" ? Array.from(index.directories.values()) : [...index.files.values(), ...index.directories.values()];
  const result = fuzzysort.go(input.query, items, { limit: input.limit ?? 50 });
  fuzzysort.cleanup();
  return result.map((item) => {
    const relative = item.target;
    const type = relative.endsWith(sep) ? "directory" : "file";
    return Entry.make({
      path: RelativePath.make(relative),
      type
    });
  });
}
const ripgrepLayer = effect(
  Service,
  gen(function* () {
    const location$1 = yield* Service$2;
    const environment = yield* Service$3;
    const ripgrep = yield* Service$4;
    const scope = yield* Scope;
    const clock = yield* Clock;
    const sep = environment.path.sep;
    const home = environment.local && isHome(location$1.directory);
    let index = emptyIndex();
    let initialized = false;
    let settledAt = Number.NEGATIVE_INFINITY;
    let refreshing;
    const scan = gen(function* () {
      const next = emptyIndex();
      const previous = index;
      if (!initialized) index = next;
      yield* ripgrep.find({
        environment,
        cwd: location$1.directory,
        pattern: "*",
        hidden: true,
        limit: location$1.vcs && !home ? Number.MAX_SAFE_INTEGER : 1e5,
        exclude: home ? [...names()].map((name) => `${name}/**`) : void 0,
        onEntry: (entry) => sync(() => {
          next.files.set(entry.path, previous.files.get(entry.path) ?? fuzzysort.prepare(entry.path));
          const parts = entry.path.split("/");
          parts.slice(0, -1).forEach((_, offset) => {
            const directory = parts.slice(0, offset + 1).join("/") + sep;
            if (!next.directories.has(directory))
              next.directories.set(directory, previous.directories.get(directory) ?? fuzzysort.prepare(directory));
          });
        })
      });
      index = next;
      initialized = true;
    }).pipe(orDie);
    const refresh = suspend(() => {
      if (refreshing) return initialized ? void_ : _await(refreshing);
      if (initialized && clock.currentTimeMillisUnsafe() < settledAt + REFRESH_INTERVAL) return void_;
      const attempt = makeUnsafe();
      refreshing = attempt;
      return scan.pipe(
        onExit(
          (exit) => sync(() => {
            settledAt = clock.currentTimeMillisUnsafe();
            if (refreshing === attempt) refreshing = void 0;
            doneUnsafe(attempt, exit);
          })
        ),
        forkIn(scope),
        flatMap(() => initialized ? void_ : _await(attempt))
      );
    });
    return Service.of({
      find: (input) => environment.rg ? gen(function* () {
        yield* refresh;
        return search(index, input, sep);
      }) : fail(new UnavailableError({ message: "Search is not available in this environment" }))
    });
  })
);
const FFF_SCAN_WAIT = seconds(3);
function createPicker(create, directory) {
  try {
    return create({
      basePath: directory,
      aiMode: true,
      disableMmapCache: true,
      disableContentIndexing: true
    });
  } catch (error) {
    return { ok: false, error };
  }
}
const makeFffLayer = (create) => effect(
  Service,
  gen(function* () {
    const location$1 = yield* Service$2;
    let state;
    yield* addFinalizer(
      () => sync(() => {
        if (typeof state === "object" && state.result.ok) state.result.value.destroy();
        state = "closed";
      })
    );
    const acquire = uninterruptible(
      sync(() => {
        if (state !== void 0) return { current: state, created: false };
        state = { result: createPicker(create, location$1.directory), scanned: false };
        return { current: state, created: true };
      })
    );
    const picker = gen(function* () {
      const { current, created } = yield* acquire;
      if (current === "closed") return void 0;
      if (!current.result.ok) {
        if (created) yield* logWarning("failed to initialize fff", { error: current.result.error });
        return void 0;
      }
      if (!current.scanned) {
        const value = current.result.value;
        yield* gen(function* () {
          while (value.isScanning()) yield* sleep("20 millis");
        }).pipe(timeoutOption(FFF_SCAN_WAIT));
        current.scanned = true;
      }
      return current.result.value;
    });
    return Service.of({
      find: (input) => gen(function* () {
        const finder = yield* picker;
        if (!finder) return [];
        const options = { pageIndex: 0, pageSize: input.limit ?? 50 };
        const items = (() => {
          if (input.type === "file") {
            const found2 = finder.fileSearch(input.query.trim(), options);
            if (!found2.ok) throw found2.error;
            return found2.value.items.map((item, index) => ({
              path: item.relativePath,
              type: "file",
              score: found2.value.scores[index]?.total ?? 0
            }));
          }
          if (input.type === "directory") {
            const found2 = finder.directorySearch(input.query.trim(), options);
            if (!found2.ok) throw found2.error;
            return found2.value.items.map((item, index) => ({
              path: item.relativePath,
              type: "directory",
              score: found2.value.scores[index]?.total ?? 0
            }));
          }
          const found = finder.mixedSearch(input.query.trim(), options);
          if (!found.ok) throw found.error;
          return found.value.items.map((item, index) => ({
            path: item.item.relativePath,
            type: item.type,
            score: found.value.scores[index]?.total ?? 0
          }));
        })();
        return items.sort((a, b) => b.score - a.score || a.path.length - b.path.length).map((item) => {
          const relative = item.path.replaceAll("\\", "/").replace(/\/$/, "");
          return Entry.make({
            path: RelativePath.make(relative + (item.type === "directory" ? path__default.sep : "")),
            type: item.type
          });
        });
      })
    });
  })
);
const fffLayer = makeFffLayer(create);
const layer = (options) => unwrap(
  gen(function* () {
    const location$1 = yield* Service$2;
    const environment = yield* Service$3;
    if (!environment.local) return ripgrepLayer;
    if (options?.fff === false || options?.fff === void 0 && process.platform === "win32" || !available())
      return ripgrepLayer;
    return location$1.vcs && !isHome(location$1.directory) ? fffLayer : ripgrepLayer;
  })
);
function configured(options) {
  return makeLocationNode({
    service: Service,
    layer: layer(options),
    deps: [node$1, node$2, node$3]
  });
}
const node = configured();

export { Service, configured, fffLayer, makeFffLayer, node };
