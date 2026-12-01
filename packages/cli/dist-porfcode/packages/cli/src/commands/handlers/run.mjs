import { Commands } from '../commands.mjs';
import { handler } from '../../framework/runtime.mjs';
import { resolve } from '../../services/server-connection.mjs';
import { gen, promise, tapError, logError, catch as catch_, sync, callback, void as void_ } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { getOrUndefined } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const run = handler(
  Commands.commands.run,
  (input) => gen(function* () {
    const { reportRunError, runNonInteractive } = yield* promise(() => import('../../run/run.mjs'));
    const server = yield* resolve({ autostart: false }).pipe(
      tapError((error) => logError("run could not resolve its server", { cause: error })),
      catch_((error) => sync(() => reportRunError(input, error.message)))
    );
    if (!server) return;
    yield* callback((resume) => {
      const controller = new AbortController();
      const done = runNonInteractive(
        {
          server,
          message: [...input.message],
          continue: input.continue,
          session: getOrUndefined(input.session),
          fork: input.fork,
          worktree: getOrUndefined(input.worktree),
          model: getOrUndefined(input.model),
          agent: getOrUndefined(input.agent),
          format: input.format,
          file: [...input.file],
          title: getOrUndefined(input.title),
          archived: input.archived,
          thinking: input.thinking,
          auto: input.auto || input.yolo || input.dangerouslySkipPermissions
        },
        controller.signal
      ).then(() => resume(void_));
      return promise(() => {
        controller.abort();
        return done;
      });
    });
  })
);

export { run as default };
