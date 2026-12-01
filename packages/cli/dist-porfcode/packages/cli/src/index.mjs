import { ensurePluginRuntime } from '../../plugin/src/runtime.mjs';
import { getErrorReported, defaultTeardown } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Runtime.mjs';
import { Commands } from './commands/commands.mjs';
import { handlers, run } from './framework/runtime.mjs';
import { layer as layer$3 } from '../../util/src/observability.mjs';
import { layer as layer$2 } from './services/updater.mjs';
import { OPENCODE_LOCAL, OPENCODE_CHANNEL as channel, OPENCODE_VERSION as version, OPENCODE_ARTIFACT as artifact } from './version.mjs';
import { compile, group } from '../../util/src/effect/layer-node.mjs';
import { node, layerWith } from '../../util/src/global.mjs';
import { node as node$1 } from '../../util/src/process.mjs';
import { layer as layer$1 } from './config/config.mjs';
import { node as node$2 } from '../../util/src/npm.mjs';
import { EffectFlock } from '../../util/src/effect-flock.mjs';
import { listen } from './heap.mjs';
import { listen as listen$1 } from './cpu-profile.mjs';
import { install } from './shutdown-deadline.mjs';
import { runPromise, provide, gen, runForkWith, context, addFinalizer, sync, logInfo, logError, catchCause, andThen, failCause, annotateLogs, scoped, tapCause } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { layer } from '../../../node_modules/.bun/@effect_platform-node@4.1.0_cdfe17b7ee0d326d/node_modules/@effect/platform-node/dist/NodeServices.mjs';
import { hasInterruptsOnly, squash, pretty } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';
import { runMain } from '../../../node_modules/.bun/@effect_platform-node@4.1.0_cdfe17b7ee0d326d/node_modules/@effect/platform-node/dist/NodeRuntime.mjs';

const noProxy = [
  ...new Set(
    [process.env.NO_PROXY, process.env.no_proxy, "127.0.0.1,localhost,::1"].flatMap(
      (value) => (value ?? "").split(",").flatMap((entry) => entry.trim() || [])
    )
  )
].join(",");
process.env.NO_PROXY = noProxy;
process.env.no_proxy = noProxy;
ensurePluginRuntime();
if (process.env.OPENCODE_SSH_ASKPASS_PORT) {
  const { askpass } = await import('./ssh-askpass.mjs');
  process.exit(await runPromise(askpass.pipe(provide(layer))));
}
let terminated = false;
const args = process.argv.slice(2);
const set = args.findIndex((arg, index) => arg === "service" && args[index + 1] === "set");
const kept = set === -1 ? args.length : set + (args[set + 2] === "env" ? 4 : 3);
const loggedArgs = args.map((arg, index) => index < kept ? arg : "<redacted>");
const Handlers = handlers(Commands, {
  $: () => import('./commands/handlers/default.mjs'),
  upgrade: () => import('./commands/handlers/upgrade.mjs'),
  uninstall: () => import('./commands/handlers/uninstall.mjs'),
  acp: () => import('./commands/handlers/acp.mjs'),
  api: () => import('./commands/handlers/api.mjs'),
  auth: {
    list: () => import('./commands/handlers/auth/list.mjs'),
    login: () => import('./commands/handlers/auth/login.mjs'),
    logout: () => import('./commands/handlers/auth/logout.mjs'),
    export: () => import('./commands/handlers/auth/export.mjs'),
    import: () => import('./commands/handlers/auth/import.mjs'),
    switch: () => import('./commands/handlers/auth/switch.mjs')
  },
  login: () => import('./commands/handlers/auth/login.mjs'),
  debug: {
    agents: () => import('./commands/handlers/debug/agents.mjs'),
    config: () => import('./commands/handlers/debug/config.mjs'),
    "heap-dump": () => import('./commands/handlers/debug/heap-dump.mjs'),
    paths: () => import('./commands/handlers/debug/paths.mjs')
  },
  mcp: {
    list: () => import('./commands/handlers/mcp/list.mjs'),
    add: () => import('./commands/handlers/mcp/add.mjs'),
    auth: () => import('./commands/handlers/mcp/auth.mjs'),
    logout: () => import('./commands/handlers/mcp/logout.mjs')
  },
  plugin: {
    list: () => import('./commands/handlers/plugin/list.mjs'),
    add: () => import('./commands/handlers/plugin/add.mjs'),
    check: () => import('./commands/handlers/plugin/check.mjs'),
    update: () => import('./commands/handlers/plugin/update.mjs'),
    remove: () => import('./commands/handlers/plugin/remove.mjs')
  },
  models: () => import('./commands/handlers/models.mjs'),
  stats: () => import('./commands/handlers/stats.mjs'),
  mini: () => import('./commands/handlers/mini.mjs'),
  run: () => import('./commands/handlers/run.mjs'),
  machine: {
    add: () => import('./commands/handlers/machine/add.mjs'),
    list: () => import('./commands/handlers/machine/list.mjs'),
    remove: () => import('./commands/handlers/machine/remove.mjs')
  },
  pair: () => import('./commands/handlers/pair.mjs'),
  reload: () => import('./commands/handlers/reload.mjs'),
  session: {
    list: () => import('./commands/handlers/session/list.mjs'),
    delete: () => import('./commands/handlers/session/delete.mjs'),
    export: () => import('./commands/handlers/session/export.mjs'),
    import: () => import('./commands/handlers/session/import.mjs')
  },
  service: {
    start: () => import('./commands/handlers/service/start.mjs'),
    restart: () => import('./commands/handlers/service/restart.mjs'),
    status: () => import('./commands/handlers/service/status.mjs'),
    stop: () => import('./commands/handlers/service/stop.mjs'),
    get: () => import('./commands/handlers/service/get.mjs'),
    set: () => import('./commands/handlers/service/set.mjs'),
    unset: () => import('./commands/handlers/service/unset.mjs')
  },
  serve: () => import('./commands/handlers/serve.mjs')
});
gen(function* () {
  yield* listen;
  yield* listen$1;
  yield* install();
  process.once("SIGTERM", () => {
    terminated = true;
  });
  const runFork = runForkWith(yield* context());
  const uncaughtException = (cause, origin) => {
    runFork(logError("uncaught exception", { cause, origin }));
  };
  const unhandledRejection = (cause) => {
    runFork(logError("unhandled rejection", { cause }));
  };
  process.on("uncaughtException", uncaughtException);
  process.on("unhandledRejection", unhandledRejection);
  yield* addFinalizer(
    () => sync(() => {
      process.off("uncaughtException", uncaughtException);
      process.off("unhandledRejection", unhandledRejection);
    })
  );
  yield* logInfo("cli starting", {
    version: version,
    channel: channel,
    local: OPENCODE_LOCAL,
    args: loggedArgs
  });
  return yield* run(Commands, Handlers, { version: version });
}).pipe(
  catchCause(
    (cause) => logError("cli process failed", {
      cause,
      args: loggedArgs
    }).pipe(andThen(failCause(cause)))
  ),
  annotateLogs({ role: "cli" }),
  provide(layer$1),
  provide(layer$2),
  provide(
    compile(group([node, node$1, node$2, EffectFlock.node]), {
      replacements: [
        node.replace(
          layerWith(process.env.OPENCODE_CONFIG_DIR ? { config: process.env.OPENCODE_CONFIG_DIR } : {})
        )
      ]
    })
  ),
  provide(
    layer$3({
      endpoint: process.env.OTEL_EXPORTER_OTLP_ENDPOINT,
      headers: process.env.OTEL_EXPORTER_OTLP_HEADERS,
      client: process.env.OPENCODE_CLIENT ?? artifact,
      version: version,
      channel: channel
    })
  ),
  provide(layer),
  scoped,
  // runMain's default reporter logs the fatal cause to stdout. Write it to stderr instead: the
  // desktop and `Service.ensure` only capture stderr from `serve --service`, so this is the only
  // channel through which a startup failure's reason reaches the user.
  tapCause(
    (cause) => sync(() => {
      if (hasInterruptsOnly(cause)) return;
      if (!getErrorReported(squash(cause))) return;
      process.stderr.write(pretty(cause) + "\n");
    })
  ),
  runMain({
    disableErrorReporting: true,
    teardown: (exit) => defaultTeardown(exit, (code) => {
      const status = code === 0 ? process.exitCode ?? 0 : code === 130 && terminated ? 143 : code;
      void Promise.all(
        [process.stdout, process.stderr].map((stream) => new Promise((resolve) => stream.end(() => resolve())))
      ).then(() => process.exit(status));
    })
  })
);
