import { intro as Ge, log as T, outro as Fe, spinner as J } from '../../../../../node_modules/.bun/@clack_prompts@1.0.0-alpha.1/node_modules/@clack/prompts/dist/index.mjs';
import { Commands } from '../commands.mjs';
import { handler } from '../../framework/runtime.mjs';
import { Service, UpgradeError } from '../../services/updater.mjs';
import { handlePromptErrors } from '../../ui/prompt.mjs';
import { OPENCODE_VERSION as version } from '../../version.mjs';
import { stripVTControlCharacters } from 'node:util';
import { fn, fail, tap, sync, tapCause, mapError } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { getOrUndefined } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const upgrade = handler(
  Commands.commands.upgrade,
  fn("cli.upgrade")(
    function* (input) {
      Ge("Upgrade");
      const updater = yield* Service;
      const method = getOrUndefined(input.method) ?? (yield* updater.method());
      if (!method)
        return yield* fail(
          (yield* updater.managed(getOrUndefined(input.target))) ?? new Error("Could not detect the installation method. Pass --method to choose how to upgrade OpenCode.")
        );
      T.info(`Using method: ${method}`);
      const target = getOrUndefined(input.target) ?? (yield* updater.latest(method));
      const version$1 = target.trim().replace(/^v/, "");
      if (version$1 === version) {
        T.warn(`OpenCode upgrade skipped: ${version$1} is already installed`);
        Fe("Done");
        return;
      }
      T.info(`From ${version} → ${version$1}`);
      const progress = J();
      progress.start("Upgrading...");
      yield* updater.upgrade(method, target).pipe(
        tap(() => sync(() => progress.stop("Upgrade complete"))),
        tapCause(() => sync(() => progress.stop("Upgrade failed", 1)))
      );
      Fe("Done");
    },
    (effect) => handlePromptErrors(
      effect.pipe(
        mapError(
          (error) => error instanceof UpgradeError ? new Error(formatUpgradeError(error), { cause: error }) : error
        )
      )
    )
  )
);
function formatUpgradeError(error) {
  const clean = (value) => stripVTControlCharacters(value).replaceAll("\r", "").trim();
  const line = (value) => clean(value).replace(/\s+/g, " ");
  const detail = wrap(clean(error.detail), Math.max(24, (process.stdout.columns ?? 80) - 7)).join("\n");
  return [
    line(error.title),
    "",
    detail,
    ...error.command ? ["", field("Command", line(error.command))] : [],
    field("Retry", line(error.retry))
  ].join("\n");
}
function field(label, value) {
  const prefix = label.padEnd(9);
  const width = Math.max(24, Math.min(61, (process.stdout.columns ?? 80) - prefix.length - 10));
  const lines = wrap(value, width);
  return lines.map((line, index) => `${index === 0 ? prefix : " ".repeat(prefix.length)}${line}`).join("\n");
}
function wrap(value, width) {
  return value.split("\n").flatMap((source) => {
    if (source.length <= width) return [source];
    return source.split(/\s+/).reduce((result, word) => {
      const index = result.length - 1;
      if (index < 0 || result[index].length + word.length + 1 > width) result.push(word);
      else result[index] += ` ${word}`;
      return result;
    }, []);
  });
}

export { upgrade as default };
