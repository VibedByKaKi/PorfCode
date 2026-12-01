import { cancel as De, log as T, outro as Fe } from '../../../../node_modules/.bun/@clack_prompts@1.0.0-alpha.1/node_modules/@clack/prompts/dist/index.mjs';
import { errorMessage } from '../util/error.mjs';
import { isCancel as Vu } from '../../../../node_modules/.bun/@clack_core@1.0.0-alpha.1/node_modules/@clack/core/dist/index.mjs';
import { onInterrupt, sync, catchIf, catch as catch_, void as void_, fail, fn, promise, tryPromise, ignore, flatMap, succeed } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const cancelled = Symbol("cancelled");
function prompt(run) {
  return tryPromise({ try: run, catch: (cause) => cause }).pipe(
    flatMap((value) => Vu(value) ? fail(cancelled) : succeed(value))
  );
}
function requireInteractive(message) {
  if (process.stdin.isTTY && process.stdout.isTTY) return void_;
  return fail(new Error(message));
}
const openUrl = fn("cli.prompt.open-url")(function* (url) {
  const browser = yield* promise(() => import('../../../util/src/open.mjs'));
  yield* tryPromise(() => browser.openUrl(url)).pipe(ignore);
});
function handlePromptErrors(effect) {
  return effect.pipe(
    onInterrupt(() => sync(() => De("Cancelled"))),
    catchIf(
      (error) => error === cancelled,
      () => sync(() => {
        De("Cancelled");
        process.exitCode = 130;
      })
    ),
    catch_(
      (error) => sync(() => {
        T.error(errorMessage(error));
        Fe("Failed");
        process.exitCode = 1;
      })
    )
  );
}

export { handlePromptErrors, openUrl, prompt, requireInteractive };
