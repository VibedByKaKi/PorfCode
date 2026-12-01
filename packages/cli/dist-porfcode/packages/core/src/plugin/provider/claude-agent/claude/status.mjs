import * as ClaudeStatus from "./status.mjs";
import { run } from './probe.mjs';
import { withoutDefaultFolder, base } from './query-options.mjs';
import { fn, map, catch as catch_, logWarning, as, succeed } from '../../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { make as make$1, set } from '../../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/SubscriptionRef.mjs';
import { make as make$2 } from '../../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Semaphore.mjs';

const make = fn("ClaudeStatus.make")(function* (io, connection, configDirs = () => succeed([])) {
  const state = yield* make$1({ type: "checking" });
  const lock = yield* make$2(1);
  const refresh = fn("ClaudeStatus.refresh")(function* () {
    const executable = io.which();
    if (!executable) return yield* set(state, { type: "missing" });
    const env = withoutDefaultFolder(yield* connection(), io);
    const next = yield* run(base({ executable, io, connection: env })).pipe(
      map((probe) => ({ type: "ready", probe, configDir: env.CLAUDE_CONFIG_DIR })),
      catch_(
        (error) => logWarning("Claude Code login check failed", { cause: error.cause }).pipe(
          as({
            type: "failed",
            message: error.cause instanceof Error ? error.cause.message : String(error.cause)
          })
        )
      )
    );
    yield* set(state, next);
  }, lock.withPermit);
  const report = fn("ClaudeStatus.report")(function* (next) {
    if (next.type === "ready") {
      const own = [yield* connection(), ...(yield* configDirs()).map((dir) => ({ CLAUDE_CONFIG_DIR: dir }))].map(
        (env) => withoutDefaultFolder(env, io).CLAUDE_CONFIG_DIR
      );
      if (!own.some((dir) => dir === next.configDir)) return;
    }
    yield* set(state, next);
  });
  return { state, refresh, report };
});

export { make };
