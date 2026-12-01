import * as ConfigSkillPlugin from "./skill.mjs";
import { define } from '../../../../plugin/src/effect/plugin.mjs';
import { FSUtil } from '../../../../util/src/fs-util.mjs';
import { Service as Service$3 } from '../../../../util/src/global.mjs';
import path__default from 'path';
import { isDeepStrictEqual } from 'node:util';
import { Service as Service$1 } from '../../config.mjs';
import { Service } from '../../filesystem/watcher.mjs';
import { Service as Service$4 } from '../../location.mjs';
import { AbsolutePath } from '../../../../schema/src/schema.mjs';
import { Source, DirectorySource, UrlSource } from '../../skill.mjs';
import { Service as Service$2 } from '../../skill/discovery.mjs';
import { parse } from './skill-file.mjs';
import { ignore, scan } from './skill-scan.mjs';
import { fnUntraced, fn, asVoid, flatMap, forkScoped, orElseSucceed, as, catchCause, logWarning, forEach, logDebug, logInfo, andThen, void as void_, undefined as undefined_, succeed, map } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { make, run, clear, remove } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/FiberMap.mjs';
import { sliding, publish, subscribe } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/PubSub.mjs';
import { runForEach, fromSubscription, debounce, filterEffect } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { makeUnsafe } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Semaphore.mjs';

const sourceWatches = fnUntraced(function* () {
  const watcher = yield* Service;
  const watches = yield* make();
  const changes = yield* sliding(1);
  const lock = makeUnsafe(1);
  const key = (type, target) => `${type}:${path__default.resolve(target)}`;
  const watch = fn("ConfigSkillPlugin.watch")(function* (target, type) {
    const resolved = path__default.resolve(target);
    const updates = yield* watcher.subscribe(
      type === "directory" ? { path: resolved, type, ignore: ignore } : { path: resolved, type }
    );
    yield* run(
      watches,
      key(type, resolved),
      updates.pipe(runForEach((update) => publish(changes, update.path).pipe(asVoid))),
      { onlyIfMissing: true, startImmediately: true }
    );
  });
  return {
    watch,
    /** Drops a watch for a target that disappeared, so its re-creation is watched again. */
    forget: (type, target) => remove(watches, key(type, target)),
    clear: clear(watches),
    /** Feeds one change into the rescan pipeline. */
    publish: (file) => publish(changes, file).pipe(asVoid),
    /** Serializes rescans so two config updates cannot interleave their watch sets. */
    serialized: (effect) => lock.withPermit(effect),
    /**
     * Runs `rescan` once per burst. Subscribing before debouncing keeps updates that arrive
     * while the debounce starts its pull.
     */
    rescan: (rescan) => subscribe(changes).pipe(
      flatMap(
        (updates) => fromSubscription(updates).pipe(
          debounce("100 millis"),
          runForEach(rescan),
          forkScoped({ startImmediately: true })
        )
      )
    )
  };
});
const Plugin = define({
  id: "opencode.config.skill",
  effect: fn(function* (ctx) {
    const config = yield* Service$1;
    const discovery = yield* Service$2;
    const fs = yield* FSUtil.Service;
    const global$1 = yield* Service$3;
    const location$1 = yield* Service$4;
    const loaded = {
      sources: [],
      skills: [],
      complete: false
    };
    const sources = yield* sourceWatches();
    function firstMissing(target) {
      const parent = path__default.dirname(target);
      if (parent === target) return undefined_;
      return fs.isDir(parent).pipe(flatMap((exists) => exists ? succeed(target) : firstMissing(parent)));
    }
    const watchDirectory = fn(
      "ConfigSkillPlugin.watchDirectory"
    )(function* (directory) {
      const target = path__default.resolve(directory);
      const resolved = yield* fs.realPath(directory).pipe(orElseSucceed(() => void 0));
      if (resolved) {
        yield* sources.watch(resolved, "directory");
        if (resolved !== target) yield* sources.watch(target, "file");
        return resolved === target ? [target] : [target, resolved];
      }
      const missing = yield* firstMissing(target);
      if (missing) yield* sources.watch(missing, "file");
      if (yield* fs.realPath(directory).pipe(
        as(true),
        orElseSucceed(() => false)
      )) {
        if (missing) yield* sources.forget("file", missing);
        return yield* watchDirectory(directory);
      }
      return [target];
    });
    function resolve(entries) {
      const result = [];
      const add = (source) => {
        if (result.some((item) => Source.equals(item, source))) return;
        result.push(source);
      };
      const directories = entries.flatMap((entry) => entry.type === "directory" ? [entry.path] : []);
      const items = entries.flatMap((entry) => entry.type === "document" ? entry.info.skills ?? [] : []);
      for (const directory of directories) {
        add(DirectorySource.make({ type: "directory", path: AbsolutePath.make(path__default.join(directory, "skill")) }));
        add(DirectorySource.make({ type: "directory", path: AbsolutePath.make(path__default.join(directory, "skills")) }));
      }
      for (const item of items) {
        if (URL.canParse(item) && /^(https?:)$/.test(new URL(item).protocol)) {
          add(UrlSource.make({ type: "url", url: item }));
          continue;
        }
        const expanded = item.startsWith("~/") ? path__default.join(global$1.home, item.slice(2)) : item;
        add(
          DirectorySource.make({
            type: "directory",
            path: AbsolutePath.make(path__default.isAbsolute(expanded) ? expanded : path__default.join(location$1.directory, expanded))
          })
        );
      }
      return result;
    }
    const load = fn("ConfigSkillPlugin.load")(function* (source) {
      const directories = source.type === "directory" ? [source.path] : yield* discovery.pull(source.url).pipe(
        catchCause(
          (cause) => logWarning("failed to load skill source", {
            source: Source.key(source),
            cause
          }).pipe(as([]))
        )
      );
      if (source.type === "url" && directories.length === 0) loaded.complete = false;
      const roots = (yield* forEach(directories, watchDirectory)).flat();
      const skills = [];
      for (const directory of directories) {
        for (const filepath of yield* scan(directory)) {
          const resolved = yield* fs.realPath(filepath).pipe(orElseSucceed(() => filepath));
          if (!roots.some((root) => FSUtil.contains(root, resolved))) yield* sources.watch(resolved, "file");
          const content = yield* fs.readFileStringSafe(filepath).pipe(orElseSucceed(() => void 0));
          if (!content) continue;
          const parsed = parse(directory, filepath, content);
          if (parsed._tag === "Skipped") {
            yield* logDebug("skill file skipped", {
              filepath,
              reason: parsed.reason,
              ...parsed.reason === "frontmatter" ? { issue: parsed.issue } : {}
            });
            continue;
          }
          skills.push(parsed.skill);
        }
      }
      yield* logDebug("skill source loaded", {
        source: Source.key(source),
        type: source.type,
        directories,
        skills: skills.map((skill) => skill.id)
      });
      return skills;
    });
    const refresh = fn("ConfigSkillPlugin.refresh")(
      function* (file) {
        if (!file) {
          const next = resolve(yield* config.entries());
          if (loaded.complete && isDeepStrictEqual(loaded.sources, next)) return false;
          loaded.sources = next;
        }
        yield* sources.clear;
        loaded.complete = true;
        const skills = /* @__PURE__ */ new Map();
        const current = loaded.sources;
        for (const source of current) {
          for (const skill of yield* load(source)) skills.set(skill.id, skill);
        }
        loaded.skills = Array.from(skills.values());
        if (file) {
          yield* logInfo("skills rescanned", {
            file,
            sources: current.map(Source.key),
            skills: loaded.skills.map((skill) => skill.id)
          });
        }
        return true;
      },
      (effect, ..._args) => sources.serialized(effect)
    );
    yield* sources.rescan((file) => refresh(file).pipe(andThen(ctx.skill.reload())));
    yield* ctx.event.subscribe({ types: ["config.updated"] }).pipe(
      runForEach(
        () => refresh().pipe(flatMap((rescanned) => rescanned ? ctx.skill.reload() : void_))
      ),
      forkScoped({ startImmediately: true })
    );
    yield* refresh();
    yield* ctx.skill.transform((editor) => {
      for (const skill of loaded.skills) editor.add(skill);
    });
  })
});
const CompatibilityPlugin = define({
  id: "opencode.config.compatibility",
  effect: fn(function* (ctx) {
    const config = yield* Service$1;
    const fs = yield* FSUtil.Service;
    const sources = yield* sourceWatches();
    const skills = [];
    const compatibility = () => config.compatibility ? config.compatibility() : succeed({ claude: [], agents: [] });
    const refresh = fn("ConfigCompatibilityPlugin.refresh")(
      function* () {
        yield* sources.clear;
        const roots = yield* compatibility();
        const directories = [...roots.claude, ...roots.agents].map((root) => path__default.join(root, "skills"));
        const loaded = /* @__PURE__ */ new Map();
        for (const directory of directories) {
          const resolved = yield* fs.realPath(directory).pipe(orElseSucceed(() => void 0));
          if (!resolved) continue;
          yield* sources.watch(resolved, "directory");
          for (const filepath of yield* scan(resolved)) {
            const content = yield* fs.readFileStringSafe(filepath).pipe(orElseSucceed(() => void 0));
            if (!content) continue;
            const parsed = parse(resolved, filepath, content);
            if (parsed._tag === "Parsed") loaded.set(parsed.skill.id, parsed.skill);
          }
        }
        skills.splice(0, skills.length, ...loaded.values());
      },
      (effect) => sources.serialized(effect)
    );
    yield* sources.rescan(() => refresh().pipe(andThen(ctx.skill.reload())));
    yield* config.changes().pipe(
      filterEffect(
        (update) => map(compatibility(), (roots) => isCompatibilitySource(roots, update.path))
      ),
      runForEach((update) => sources.publish(update.path)),
      forkScoped({ startImmediately: true })
    );
    yield* refresh();
    yield* ctx.skill.transform((editor) => {
      for (const skill of skills) editor.add(skill);
    });
  })
});
const sourceDirectories = [".claude", ".agents"];
function isCompatibilitySource(roots, file) {
  return sourceDirectories.some((name) => path__default.basename(file) === name) || [...roots.claude, ...roots.agents].some((root) => FSUtil.contains(root, file));
}

export { CompatibilityPlugin, Plugin };
