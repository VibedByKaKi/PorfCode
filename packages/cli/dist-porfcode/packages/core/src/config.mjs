import * as Config from "./config.mjs";
import { makeLocationNode } from '../../util/src/effect/app-node.mjs';
import path__default from 'path';
import { isDeepStrictEqual } from 'node:util';
import { parse, applyEdits, modify } from '../../../node_modules/.bun/jsonc-parser@3.3.1/node_modules/jsonc-parser/lib/esm/main.mjs';
import { Document as Document$1, Directory, Info, Event } from '../../schema/src/config.mjs';
import { node as node$8, Service as Service$9 } from './app.mjs';
import { node as node$5, Service as Service$5, ID, Event as Event$1 } from './credential.mjs';
import { Overrides, resolve } from './flag/resolve.mjs';
import { node as node$2, Service as Service$4 } from './bus.mjs';
import { node as node$1, Service as Service$3 } from './filesystem/watcher.mjs';
import { FSUtil } from '../../util/src/fs-util.mjs';
import { node as node$3, Service as Service$6 } from '../../util/src/global.mjs';
import { node as node$4, Service as Service$2 } from './location.mjs';
import { AbsolutePath } from '../../schema/src/schema.mjs';
import { substitute, substituteEnv } from './config/variable.mjs';
import { normalize } from './config/normalize.mjs';
import { stripPreferenceMetadata, names, overlay, discover } from './config/discovery.mjs';
import { inputs, plan } from './config/watch.mjs';
import { WellKnownDocument, result } from './config/integration.mjs';
import { integrationResource, account, decision, statements } from './managed-policy.mjs';
import '../../schema/src/connection.mjs';
import { node as node$6, Service as Service$7, Event as Event$2 } from './wellknown.mjs';
import { node as node$7, Service as Service$8, requireSuccess } from '../../util/src/process.mjs';
import { Service as Service$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, context, fn, logWarning, forEach, fnUntraced, as, catch as catch_, andThen, flatMap, map, option, orDie, asVoid, catchCause, logError, forkScoped, orElseSucceed, sleep, filter, try as try_, provide, all, logDebug, suspend } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { getOrUndefined, isNone, none, map as map$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { make } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/process/ChildProcess.mjs';
import { unbounded, sliding, publish, subscribe } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/PubSub.mjs';
import { make as make$1, remove, run } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/FiberMap.mjs';
import { runForEach, fromSubscription, debounce, filterEffect, fromPubSub } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { make as make$2, run as run$1, clear } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/FiberHandle.mjs';
import { makeUnsafe } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Semaphore.mjs';
import { decodeUnknownOption, Struct, optional, String, Boolean, Union } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const decodeOptions = { errors: "all", onExcessProperty: "ignore" };
const decodeInfo = decodeUnknownOption(Info, decodeOptions);
function latest(entries, key) {
  return entries.findLast((entry) => entry.type === "document" && entry.info[key] !== void 0)?.info[key];
}
function parseInline(text) {
  const errors = [];
  const input = parse(substituteEnv(text), errors, { allowTrailingComma: true });
  if (errors.length) return none();
  const result = normalize(input);
  if (result.type === "rejected") return none();
  return map$1(decodeInfo(result.encoded), (info) => new Document$1({ type: "document", info }));
}
Struct({
  project: optional(Boolean),
  // false skips the system and global config dirs, ~/.claude, and ~/.agents;
  // wellknown, file, and content entries still load.
  global: optional(Boolean),
  system: optional(Union([Boolean, String])),
  // false skips ~/.claude and project .claude dirs.
  claude: optional(Boolean),
  file: optional(String),
  content: optional(String)
});
class Service extends Service$1()("@opencode/Config") {
}
class Test extends Service$1()("@opencode/Config/Test") {
}
const layer = (options) => effect(
  Service,
  gen(function* () {
    const fs = yield* FSUtil.Service;
    const location$1 = yield* Service$2;
    const watcher = yield* Service$3;
    const bus = yield* Service$4;
    const credentials = yield* Service$5;
    const globalService = yield* Service$6;
    const wellknown = yield* Service$7;
    const processes = yield* Service$8;
    const app = yield* Service$9;
    const overrides = yield* Overrides;
    const integrations = /* @__PURE__ */ new Map();
    const context$1 = yield* context();
    const reloadLock = makeUnsafe(1);
    const updateLock = makeUnsafe(1);
    const parseInfo = fn("Config.parseInfo")(function* (text, source) {
      const errors = [];
      const input = parse(text, errors, { allowTrailingComma: true });
      if (errors.length) {
        yield* logWarning("configuration normalization diagnostic", {
          source,
          path: "$",
          kind: "invalid",
          action: "rejected malformed JSON or JSONC document"
        });
        return;
      }
      const result = normalize(input);
      yield* forEach(result.diagnostics, (diagnostic) => {
        const warn = result.type === "rejected" || diagnostic.kind === "invalid" || diagnostic.kind === "removed";
        const log = warn ? logWarning : logDebug;
        return log("configuration normalization diagnostic", {
          source,
          path: diagnostic.path[0] === "$" ? "$" : `$.${diagnostic.path.join(".")}`,
          kind: diagnostic.kind,
          action: diagnostic.message
        });
      });
      if (result.type === "rejected") return;
      const info = getOrUndefined(decodeInfo(result.encoded));
      if (info) return info;
      yield* logWarning("configuration normalization diagnostic", {
        source,
        path: "$",
        kind: "invalid",
        action: "rejected canonical configuration after final validation"
      });
    });
    const loadFile = fnUntraced(function* (filepath, references) {
      const text = yield* fs.readFileStringSafe(filepath);
      if (text === void 0) return;
      references.add(filepath);
      const substituted = yield* substitute({ type: "path", path: filepath, text, references });
      const info = yield* parseInfo(substituted, filepath);
      if (!info) return;
      return new Document$1({ type: "document", path: AbsolutePath.make(filepath), info });
    });
    const loadWellknownEntry = fnUntraced(function* (entry, references) {
      const auth = entry.manifest.auth;
      const credential = (yield* credentials.list(entry.integrationID)).at(-1);
      const variables = auth && credential?.value.type === "key" ? { [auth.env]: credential.value.key } : void 0;
      if (!variables) return yield* wellknown.clearCached(entry.origin).pipe(as([]));
      const configs2 = yield* wellknown.resolve(entry, variables).pipe(
        catch_(
          (error) => logWarning("failed to load wellknown config", { source: entry.origin, error }).pipe(
            andThen(wellknown.cached(entry.origin))
          )
        )
      );
      return yield* forEach(
        configs2,
        (config) => substitute({
          type: "virtual",
          source: entry.origin,
          dir: entry.origin,
          text: JSON.stringify(config),
          env: variables,
          references
        }).pipe(
          flatMap((text) => parseInfo(text, entry.origin)),
          map(
            (info) => info ? new WellKnownDocument({
              type: "document",
              info,
              integrationID: entry.integrationID
            }) : void 0
          )
        )
      ).pipe(map((documents) => documents.filter((document) => document !== void 0)));
    });
    const loadWellknown = fn("Config.loadWellknown")(function* (references) {
      const entries = yield* wellknown.entries().pipe(
        catch_(
          (error) => logWarning("failed to discover wellknown config", { error }).pipe(as([]))
        )
      );
      return yield* forEach(
        entries,
        (entry) => loadWellknownEntry(entry, references).pipe(
          map((documents) => ({ integrationID: entry.integrationID, documents }))
        )
      );
    });
    const supplies = fnUntraced(function* (lockdown, integrationID, connection) {
      const stored = connection?.type === "credential" ? yield* credentials.get(ID.make(connection.id)) : void 0;
      const resource = integrationResource(
        integrationID,
        stored ? account(stored.value) : void 0
      );
      return decision(lockdown, "integration.use", resource) !== "deny";
    });
    const loadPreferences = fn("Config.loadPreferences")(function* (plist, references) {
      const result = yield* processes.run(make("plutil", ["-convert", "json", "-o", "-", plist], { stdin: "ignore" }), {
        timeout: "10 seconds"
      }).pipe(flatMap(requireSuccess), option);
      if (isNone(result)) {
        yield* logWarning("failed to convert managed preferences", { source: plist });
        return [];
      }
      references.add(plist);
      const text = yield* substitute({
        type: "virtual",
        source: plist,
        dir: path__default.dirname(plist),
        text: stripPreferenceMetadata(result.value.stdout.toString()),
        references
      });
      const info = yield* parseInfo(text, plist);
      return info ? [new Document$1({ type: "document", path: plist, info })] : [];
    });
    const loadDirectory = fnUntraced(function* (directory, references) {
      return [
        ...yield* forEach(
          names,
          (file) => loadFile(path__default.join(directory, file), references)
        ).pipe(map((configs2) => configs2.filter((config) => config !== void 0))),
        new Directory({ type: "directory", path: directory })
      ];
    });
    const load = fn("Config.load")(function* (sources2) {
      const references = /* @__PURE__ */ new Set();
      const direct = yield* forEach(sources2.direct, (filepath) => loadFile(filepath, references)).pipe(
        orDie,
        map((entries) => entries.filter((entry) => entry !== void 0))
      );
      const explicit = sources2.explicit ? yield* loadFile(sources2.explicit, references).pipe(
        map((config) => config ? [config] : []),
        orDie
      ) : [];
      const content = options?.content !== void 0 ? yield* substitute({
        type: "virtual",
        source: "OPENCODE_CONFIG_CONTENT",
        dir: location$1.directory,
        text: options.content,
        references
      }).pipe(
        flatMap((text) => parseInfo(text, "OPENCODE_CONFIG_CONTENT")),
        map((info) => info ? [new Document$1({ type: "document", info })] : []),
        orDie
      ) : [];
      const managed = [
        ...sources2.system?.present ? yield* loadDirectory(sources2.system.path, references).pipe(orDie) : [],
        ...sources2.preferences ? yield* loadPreferences(sources2.preferences, references).pipe(orDie) : []
      ];
      const managedPolicies = managed.flatMap(
        (entry) => entry.type === "document" && entry.info.policies ? [
          new Document$1({
            type: "document",
            path: entry.path,
            info: new Info({ policies: entry.info.policies })
          })
        ] : []
      ).toReversed();
      const managedSettings = managed.map(
        (entry) => entry.type === "document" ? new Document$1({ ...entry, info: new Info({ ...entry.info, policies: void 0 }) }) : entry
      );
      const globalSupplementary = sources2.global ? yield* loadDirectory(sources2.global, references).pipe(orDie) : [];
      const projectSupplementary = yield* forEach(
        sources2.project.filter((root) => root.present),
        (root) => loadDirectory(root.path, references)
      ).pipe(
        orDie,
        map((entries) => entries.flat())
      );
      const lockdown = statements(managedPolicies);
      const integrated = yield* forEach(
        integrations.values(),
        (document) => supplies(lockdown, document.integrationID, document.connection).pipe(
          map((allowed) => result(document, allowed))
        )
      );
      const wellknownDocuments = yield* forEach(
        yield* loadWellknown(references).pipe(orDie),
        (entry) => supplies(lockdown, entry.integrationID).pipe(
          map(
            (allowed) => allowed ? entry.documents : entry.documents.map(
              (document) => new WellKnownDocument({
                ...document,
                info: new Info({ policies: document.info.policies })
              })
            )
          )
        )
      );
      const below = [
        ...managedPolicies,
        ...integrated.map((result) => result.document),
        ...wellknownDocuments.flat(),
        ...globalSupplementary,
        ...explicit,
        ...direct,
        ...projectSupplementary
      ];
      const above = [...content, ...managedSettings];
      const overlay$1 = resolve({ entries: [...below, ...above], channel: app.channel, overrides }).project_overlay.enabled ? yield* overlay(options) : void 0;
      const effective = overlay$1 ? { ...sources2, project: [...sources2.project, overlay$1] } : sources2;
      return {
        integrationResults: new Map(integrated.map((result) => [result.document.integrationID, result])),
        configs: [
          ...below,
          ...overlay$1?.present ? yield* loadDirectory(overlay$1.path, references).pipe(orDie) : [],
          ...above
        ],
        sources: effective,
        isInput: yield* inputs(effective, references)
      };
    });
    const initial = yield* discover(options);
    let { configs, isInput, sources, integrationResults } = yield* load(initial);
    const updates = yield* unbounded();
    const reloads = yield* sliding(1);
    const requestReload = publish(reloads, void 0).pipe(asVoid);
    const watched = yield* make$1();
    const reconcile = fn("Config.reconcileWatches")(function* (sources2) {
      const plan$1 = plan(sources2);
      for (const key of Array.from(watched, ([key2]) => key2)) {
        if (!plan$1.has(key)) yield* remove(watched, key);
      }
      for (const [key, target] of plan$1) {
        let real = target.path;
        const ready = gen(function* () {
          real = yield* fs.resolve(target.path);
          yield* requestReload;
        });
        yield* watcher.subscribe(target, ready).pipe(
          flatMap(
            runForEach(
              (update2) => gen(function* () {
                yield* publish(updates, update2);
                if (isInput(update2.path)) return yield* requestReload;
                if (real === target.path || !FSUtil.contains(real, update2.path)) return;
                if (isInput(path__default.join(target.path, path__default.relative(real, update2.path)))) yield* requestReload;
              })
            )
          ),
          run(watched, key, { onlyIfMissing: true, startImmediately: true })
        );
      }
    });
    const reloadUnlocked = fn("Config.reload")(function* () {
      const next = yield* load(yield* discover(options));
      isInput = next.isInput;
      integrationResults = next.integrationResults;
      yield* reconcile(next.sources);
      const compatibilityChanged = !isDeepStrictEqual(sources.claude, next.sources.claude) || !isDeepStrictEqual(sources.agents, next.sources.agents);
      if (isDeepStrictEqual(configs, next.configs) && !compatibilityChanged) return;
      sources = next.sources;
      configs = next.configs;
      yield* bus.publish(Event.Updated, {});
    });
    const reload = () => reloadLock.withPermit(reloadUnlocked());
    const pendingReloads = yield* subscribe(reloads);
    yield* fromSubscription(pendingReloads).pipe(
      debounce("100 millis"),
      runForEach(
        () => reload().pipe(catchCause((cause) => logError("failed to reload config", { cause })))
      ),
      forkScoped({ startImmediately: true })
    );
    yield* bus.subscribe(Event$1.Switched).pipe(
      filterEffect(
        (event) => wellknown.entries().pipe(
          map((entries) => entries.some((entry) => entry.integrationID === event.data.integrationID)),
          orElseSucceed(() => false)
        )
      ),
      runForEach(
        () => reload().pipe(catchCause((cause) => logError("failed to reload wellknown config", { cause })))
      ),
      forkScoped({ startImmediately: true })
    );
    const wellknownPolling = yield* make$2();
    const wellknownLoop = gen(function* () {
      while (wellknown.snapshot().length > 0) {
        yield* sleep("10 minutes");
        if (!wellknown.snapshot().length) return;
        yield* gen(function* () {
          const changed = yield* wellknown.refresh().pipe(
            catch_(
              (error) => logWarning("failed to refresh wellknown manifests", { error }).pipe(as(false))
            )
          );
          if (!changed) yield* reload();
        }).pipe(catchCause((cause) => logWarning("failed to refresh wellknown config", { cause })));
      }
    });
    const syncWellknownPoll = suspend(
      () => wellknown.snapshot().length > 0 ? run$1(wellknownPolling, wellknownLoop, { onlyIfMissing: true }) : clear(wellknownPolling)
    );
    yield* bus.subscribe(Event$2.Updated).pipe(
      runForEach(
        () => reload().pipe(
          catchCause((cause) => logError("failed to reload wellknown sources", { cause })),
          andThen(syncWellknownPoll)
        )
      ),
      forkScoped({ startImmediately: true })
    );
    yield* syncWellknownPoll;
    yield* reloadLock.withPermit(reconcile(sources));
    const update = fn("Config.update")(
      function* (patch) {
        const directory = initial.global ?? AbsolutePath.make(globalService.config);
        const candidates = names.map((name) => path__default.join(directory, name));
        const filepath = (yield* filter(candidates, fs.isFile)).at(-1) ?? path__default.join(directory, "opencode.jsonc");
        const text = (yield* fs.readFileStringSafe(filepath)) ?? "{}\n";
        const updated = yield* try_({
          try: () => applyEdits(
            text,
            modify(text, ["shell"], patch.shell ?? void 0, {
              formattingOptions: { tabSize: 2, insertSpaces: true }
            })
          ),
          catch: (cause) => new FSUtil.FileSystemError({ method: "config.update", cause })
        });
        yield* fs.writeWithDirs(filepath, updated.endsWith("\n") ? updated : `${updated}
`);
        yield* requestReload;
      },
      (effect) => updateLock.withPermit(effect)
    );
    return Service.of({
      entries: fnUntraced(function* () {
        return configs;
      }),
      compatibility: () => all({
        claude: filter(sources.claude, fs.isDir),
        agents: filter(sources.agents, fs.isDir)
      }),
      changes: () => fromPubSub(updates),
      update,
      integration: fn("Config.integration")(
        function* (integrationID, document) {
          if (!isDeepStrictEqual(integrations.get(integrationID), document)) {
            const previous = integrations.get(integrationID);
            integrations.delete(integrationID);
            if (document) integrations.set(integrationID, document);
            const failed = yield* reloadUnlocked().pipe(
              provide(context$1),
              as(false),
              catchCause(
                (cause) => logError("failed to reload integration config", { integrationID, cause }).pipe(
                  as(true)
                )
              )
            );
            if (failed) {
              integrations.delete(integrationID);
              if (previous) integrations.set(integrationID, previous);
              return document ? result(document, false) : { _tag: "Cleared" };
            }
          }
          return integrationResults.get(integrationID) ?? { _tag: "Cleared" };
        },
        (effect) => reloadLock.withPermit(effect)
      )
    });
  })
);
function configured(options) {
  return makeLocationNode({
    service: Service,
    layer: layer(options),
    deps: [
      node$1,
      node$2,
      FSUtil.node,
      node$3,
      node$4,
      node$5,
      node$6,
      node$7,
      node$8
    ]
  });
}
const node = configured();

export { Service, Test, configured, latest, layer, node, parseInline };
