import * as ConfigInstructionPlugin from "./instruction.mjs";
import { define } from '../../../../plugin/src/effect/plugin.mjs';
import { FSUtil } from '../../../../util/src/fs-util.mjs';
import { Service as Service$3 } from '../../../../util/src/global.mjs';
import { containsDirectory } from '../../../../util/src/path.mjs';
import path__default from 'path';
import { Service as Service$1 } from '../../config.mjs';
import '../../../../util/src/process.mjs';
import '../../environment/files.mjs';
import { Service as Service$2 } from '../../environment/environment.mjs';
import { Service as Service$5 } from '../../filesystem/watcher.mjs';
import { Service, filenames, File } from '../../instruction-discovery.mjs';
import { unavailable } from '../../instructions/index.mjs';
import { Service as Service$4 } from '../../location.mjs';
import { ancestors, discoverUp, readFile, MAX_BYTES } from '../../session/instructions.mjs';
import { fn, gen, forkScoped, forEach, orElseSucceed, flatMap, timeout, map, catchCause, logWarning, as, all, logDebug, andThen, asVoid, result } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { filterStatusOk, HttpClient } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClient.mjs';
import { sliding, subscribe, publish } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/PubSub.mjs';
import { make, remove, run } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/FiberMap.mjs';
import { runForEach, fromSubscription, debounce, mkUint8Array } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { get } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientRequest.mjs';
import { makeUnsafe } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Semaphore.mjs';
import { isFailure } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Result.mjs';

const decoder = new TextDecoder();
const Plugin = define({
  id: "opencode.config.instruction",
  effect: fn(function* (ctx) {
    const discovery = yield* Service;
    yield* gen(function* () {
      const config = yield* Service$1;
      const environment = yield* Service$2;
      const fs = yield* FSUtil.Service;
      const global$1 = yield* Service$3;
      const http = filterStatusOk(yield* HttpClient);
      const location$1 = yield* Service$4;
      const watcher = yield* Service$5;
      const changes = yield* sliding(1);
      const watches = yield* make();
      const lock = makeUnsafe(1);
      const rules = environment.path;
      const start = environment.local ? yield* fs.resolve(location$1.directory) : location$1.directory;
      const root = environment.local ? yield* fs.resolve(location$1.project.directory) : location$1.project.directory;
      const home = environment.available ? yield* fs.resolve(global$1.home) : void 0;
      const project = environment.local && discovery.project && containsDirectory(root, start);
      const stop = home !== void 0 && containsDirectory(home, start) ? home : root;
      const names = filenames(discovery);
      const globalFiles = home !== void 0 ? [
        yield* fs.resolve(path__default.join(global$1.config, "AGENTS.md")),
        ...discovery.claude ? [yield* fs.resolve(path__default.join(home, ".claude", "CLAUDE.md"))] : []
      ] : [];
      const loaded = { current: { type: "available", files: [] } };
      const configured = {
        sources: [],
        remote: /* @__PURE__ */ new Map()
      };
      const publish$1 = (update) => publish(changes, update.path).pipe(asVoid);
      const candidates = environment.local ? [
        ...discovery.global ? globalFiles : [],
        ...project ? ancestors(start, stop, rules).flatMap((directory) => names.map((name) => rules.join(directory, name))).filter((file) => discovery.global || !globalFiles.includes(file)) : []
      ] : [];
      for (const file of new Set(candidates)) {
        const updates2 = yield* watcher.subscribe({ path: file, type: "file" });
        yield* updates2.pipe(runForEach(publish$1), forkScoped({ startImmediately: true }));
      }
      const readHost = (filepath) => environment.local ? readFile(environment, filepath) : readHostFile(fs, filepath);
      const globalSource = fn("ConfigInstructionPlugin.globalSource")(function* () {
        if (!discovery.global || globalFiles.length === 0) return [];
        const outcomes = yield* forEach(globalFiles, readHost, { concurrency: "unbounded" });
        const found = outcomes.find((outcome) => outcome !== void 0);
        return found instanceof File ? [found] : found === void 0 ? [] : found;
      });
      const projectSource = fn("ConfigInstructionPlugin.projectSource")(function* () {
        if (!project) return [];
        const discovered = yield* discoverUp({
          environment,
          start,
          stop,
          names,
          exclude: discovery.global ? void 0 : new Set(globalFiles)
        });
        return discovered.unavailable ? unavailable : discovered.files;
      });
      const match = fn("ConfigInstructionPlugin.match")(function* (source) {
        const expanded = source.startsWith("~/") ? path__default.join(global$1.home, source.slice(2)) : source;
        const options = { absolute: true, include: "file", dot: true };
        if (path__default.isAbsolute(expanded)) {
          const directory = path__default.dirname(expanded);
          const hasLiteralParent = yield* fs.isDir(directory);
          return yield* fs.scan(hasLiteralParent ? path__default.basename(expanded) : expanded.replaceAll(path__default.sep, "/"), {
            ...options,
            ...hasLiteralParent ? { cwd: directory } : {}
          }).pipe(orElseSucceed(() => []));
        }
        if (project) return yield* fs.globUp(expanded, start, root);
        if (!discovery.global) return [];
        return yield* fs.scan(expanded, { ...options, cwd: global$1.config }).pipe(orElseSucceed(() => []));
      });
      const configuredSource = fn("ConfigInstructionPlugin.configuredSource")(function* () {
        const files = [];
        const watched = /* @__PURE__ */ new Set();
        let unavailable$1 = false;
        for (const source of configured.sources) {
          if (isUrl(source)) {
            const file = configured.remote.get(source);
            if (file) files.push(file);
            continue;
          }
          if (!environment.available) continue;
          for (const item of (yield* match(source)).toSorted()) {
            const resolved = yield* fs.resolve(item);
            if (watched.has(resolved)) continue;
            watched.add(resolved);
            const found = yield* readHost(resolved);
            if (found === unavailable) {
              unavailable$1 = true;
              continue;
            }
            if (found instanceof File) files.push(found);
          }
        }
        if (!environment.local) return unavailable$1 ? unavailable : files;
        for (const entry of Array.from(watches)) if (!watched.has(entry[0])) yield* remove(watches, entry[0]);
        for (const file of watched) {
          const updates2 = yield* watcher.subscribe({ path: file, type: "file" });
          yield* run(watches, file, updates2.pipe(runForEach(publish$1)), {
            onlyIfMissing: true,
            startImmediately: true
          });
        }
        return unavailable$1 ? unavailable : files;
      });
      const reconfigure = fn("ConfigInstructionPlugin.reconfigure")(
        function* () {
          const entries = yield* config.entries();
          const sources = Array.from(
            new Set(entries.flatMap((entry) => entry.type === "document" ? entry.info.instructions ?? [] : []))
          );
          const fetched = yield* forEach(
            sources.filter(isUrl),
            (url) => get(url).pipe(
              http.execute,
              flatMap((response) => response.text),
              timeout("5 seconds"),
              map((content) => new File({ path: url, content })),
              catchCause(
                (cause) => logWarning("failed to fetch instruction url", { url, cause }).pipe(
                  as(configured.remote.get(url))
                )
              )
            ),
            { concurrency: 4 }
          );
          configured.sources = sources;
          configured.remote = new Map(
            fetched.filter((file) => file !== void 0).map((file) => [file.path, file])
          );
        },
        (effect) => lock.withPermit(effect)
      );
      const isolate = (source, effect) => effect.pipe(
        catchCause(
          (cause) => logWarning("failed to load instruction source", { source, cause }).pipe(
            as(unavailable)
          )
        )
      );
      const refresh = fn("ConfigInstructionPlugin.refresh")(
        function* (file) {
          const sources = yield* all({
            global: isolate("global", globalSource()),
            project: isolate("project", projectSource()),
            configured: isolate("configured", configuredSource())
          });
          loaded.current = Array.isArray(sources.global) && Array.isArray(sources.project) && Array.isArray(sources.configured) ? { type: "available", files: [...sources.global, ...sources.project, ...sources.configured] } : { type: "unavailable" };
          if (!file) return;
          yield* logDebug("instructions rescanned", {
            file,
            instructions: loaded.current.type === "available" ? loaded.current.files.map((item) => item.path) : "unavailable"
          });
        },
        (effect, ..._args) => lock.withPermit(effect)
      );
      const updates = yield* subscribe(changes);
      yield* fromSubscription(updates).pipe(
        debounce("100 millis"),
        runForEach((file) => refresh(file).pipe(andThen(discovery.reload()))),
        forkScoped({ startImmediately: true })
      );
      yield* ctx.event.subscribe({ types: ["config.updated"] }).pipe(
        runForEach(() => reconfigure().pipe(andThen(refresh()), andThen(discovery.reload()))),
        forkScoped({ startImmediately: true })
      );
      yield* reconfigure();
      yield* refresh();
      yield* discovery.transform((editor) => {
        if (loaded.current.type === "unavailable") {
          editor.unavailable();
          return;
        }
        for (const file of loaded.current.files) editor.add(file);
      });
    }).pipe(
      catchCause(
        (cause) => logWarning("failed to activate instruction source", { cause }).pipe(
          andThen(discovery.transform((editor) => editor.unavailable())),
          asVoid
        )
      )
    );
  })
});
const readHostFile = fn("ConfigInstructionPlugin.readHostFile")(function* (fs, filepath) {
  const info = yield* result(fs.stat(filepath));
  if (isFailure(info)) return isMissingOrDenied(info.failure) ? void 0 : unavailable;
  if (info.success.type !== "File" || info.success.size > BigInt(MAX_BYTES)) return void 0;
  const bytes = yield* result(
    mkUint8Array(fs.stream(filepath, { bytesToRead: MAX_BYTES + 1 }))
  );
  if (isFailure(bytes)) return isMissingOrDenied(bytes.failure) ? void 0 : unavailable;
  if (bytes.success.byteLength > MAX_BYTES) return void 0;
  return new File({ path: filepath, content: decoder.decode(bytes.success) });
});
function isMissingOrDenied(error) {
  if (error.reason._tag === "NotFound" || FSUtil.isAccessDenied(error)) return true;
  const cause = error.reason.cause;
  return cause !== null && typeof cause === "object" && "code" in cause && (cause.code === "ENOTDIR" || cause.code === "EISDIR");
}
function isUrl(source) {
  return URL.canParse(source) && /^https?:$/.test(new URL(source).protocol);
}

export { Plugin };
