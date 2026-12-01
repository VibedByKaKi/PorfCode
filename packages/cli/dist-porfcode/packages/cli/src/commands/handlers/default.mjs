import { compile } from '../../../../util/src/effect/layer-node.mjs';
import { node } from '../../../../util/src/global.mjs';
import { run } from '../../../../tui/src/app.mjs';
import '../../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { Commands } from '../commands.mjs';
import { handler } from '../../framework/runtime.mjs';
import { Service as Service$2 } from '../../config/config.mjs';
import { resolve } from '../../services/server-connection.mjs';
import { Service as Service$1 } from '../../services/updater.mjs';
import { make as make$3 } from '../../services/update-preflight.mjs';
import { Service as Service$3 } from '../../../../util/src/npm.mjs';
import { OPENCODE_HIGHLIGHTS as highlights, OPENCODE_CHANNEL as channel, OPENCODE_VERSION as version, OPENCODE_ARTIFACT as artifact } from '../../version.mjs';
import { session } from '../../env.mjs';
import { Service } from '../../../../client/src/effect/service.mjs';
import { make } from '../../../../client/src/promise/client.mjs';
import { findSession } from '../../session-target.mjs';
import { errorMessage } from '../../util/error.mjs';
import { gen, flatMap, map, orElseSucceed, addFinalizer, promise, logInfo, forever, forkScoped, tapError, tryPromise, ensuring, sync, tap, repeat, runPromiseWith, context, logDebug, logWarning, logError, provide, runForkWith } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { getOrUndefined } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { FileSystem } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/FileSystem.mjs';
import { ShowHelp, ValidationError } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/cli/CliError.mjs';
import { unbounded, take, offerUnsafe } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Queue.mjs';
import { make as make$1 } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Semaphore.mjs';
import { spaced } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schedule.mjs';
import { make as make$2 } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';

const _default = handler(
  Commands,
  (input) => gen(function* () {
    const requestedDirectory = getOrUndefined(input.directory);
    const requestedServer = getOrUndefined(input.server);
    if (requestedDirectory !== void 0) {
      const isDirectory = yield* FileSystem.pipe(
        flatMap((fileSystem2) => fileSystem2.stat(requestedDirectory)),
        map((info) => info.type === "Directory"),
        orElseSucceed(() => false)
      );
      if (!isDirectory)
        return yield* new ShowHelp({
          commandPath: [Commands.name],
          errors: [new ValidationError({ message: `No directory or command named "${requestedDirectory}"` })]
        });
      process.chdir(requestedDirectory);
    }
    const preflight = make$3();
    yield* addFinalizer(() => promise(() => preflight.close()));
    const serviceStarts = yield* unbounded();
    yield* take(serviceStarts).pipe(
      flatMap((event) => logInfo("background service starting", event)),
      forever,
      forkScoped
    );
    const server = yield* resolve({
      server: requestedServer,
      standalone: input.standalone,
      mismatch: "replace",
      onStart: (reason, previousVersion) => {
        offerUnsafe(serviceStarts, { reason, previousVersion });
        if (reason === "version-mismatch" && preflight.begin(previousVersion)) return;
        process.stderr.write(
          reason === "version-mismatch" ? "Restarting background server (version mismatch)...\n" : "Starting background server...\n"
        );
      }
    }).pipe(
      tapError(
        () => promise(() => preflight.fail("OpenCode update could not start the new background service"))
      )
    );
    const session$1 = getOrUndefined(input.session);
    const sessionExists = session$1 !== void 0 && (yield* tryPromise({
      try: () => findSession(make({ baseUrl: server.endpoint.url, headers: Service.headers(server.endpoint) }), session$1),
      catch: (cause) => new Error(errorMessage(cause))
    })) !== void 0;
    const updater = yield* Service$1;
    let installing;
    let latest;
    const installListeners = /* @__PURE__ */ new Set();
    const resultListeners = /* @__PURE__ */ new Set();
    const checking = yield* make$1(1);
    yield* updater.run((version) => {
      installing = version;
      installListeners.forEach((notify) => notify(version));
    }).pipe(
      ensuring(sync(() => installing = void 0)),
      tap(
        (result) => sync(() => {
          if (!result || result.type === latest?.type && result.version === latest.version) return;
          latest = result;
          resultListeners.forEach((notify) => notify(result));
        })
      ),
      checking.withPermits(1),
      repeat(spaced("10 minutes")),
      forkScoped({ startImmediately: true })
    );
    preflight.loading();
    const config = yield* Service$2;
    const npm = yield* Service$3;
    const fileSystem = yield* FileSystem;
    const runServicePromise = runPromiseWith(make$2(FileSystem, fileSystem));
    const context$1 = yield* context();
    const runFork = runForkWith(context$1);
    const runPromise = runPromiseWith(context$1);
    const service = server.service;
    yield* run({
      app: {
        name: process.env.OPENCODE_CLIENT ?? artifact,
        version: version,
        channel: process.env.OPENCODE_TUI_CHANNEL ?? channel,
        highlights: highlights
      },
      server: {
        endpoint: server.endpoint,
        // Managed and standalone servers run here; an explicit --server may be on another machine.
        local: requestedServer === void 0,
        service: service ? {
          reconnect: (signal) => runServicePromise(service.reconnect(), { signal }),
          restart: () => runServicePromise(service.restart())
        } : void 0
      },
      args: {
        continue: input.continue,
        sessionID: sessionExists ? session$1 : void 0,
        newSessionID: sessionExists ? void 0 : session$1,
        prompt: getOrUndefined(input.prompt),
        auto: input.auto || input.yolo || input.dangerouslySkipPermissions
      },
      config: {
        path: config.path,
        get: () => runPromise(config.get()),
        update: (update) => runPromise(config.update(update))
      },
      updater: {
        remote: requestedServer !== void 0,
        subscribe: (notify) => {
          if (latest) notify(latest);
          resultListeners.add(notify);
          return () => resultListeners.delete(notify);
        },
        check: (signal, notify) => {
          if (installing) notify(installing);
          installListeners.add(notify);
          return runPromise(checking.withPermits(1)(updater.check()), { signal }).finally(
            () => installListeners.delete(notify)
          );
        },
        apply: (version) => runPromise(checking.withPermits(1)(updater.apply(version)))
      },
      packages: {
        prepare: (spec, install = true) => runPromise(install ? npm.add(spec) : npm.resolve(spec))
      },
      environment: requestedServer === void 0 ? session() : void 0,
      terminalHandoff: () => preflight.finish(),
      log: (level, message, tags) => {
        const effect = level === "debug" ? logDebug(message, tags) : level === "warn" ? logWarning(message, tags) : level === "error" ? logError(message, tags) : logInfo(message, tags);
        runFork(effect);
      }
    }).pipe(provide(compile(node)));
  })
);

export { _default as default };
