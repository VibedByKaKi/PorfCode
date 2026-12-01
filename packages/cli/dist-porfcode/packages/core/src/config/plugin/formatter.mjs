import * as ConfigFormatterPlugin from "./formatter.mjs";
import { define } from '../../../../plugin/src/effect/plugin.mjs';
import { FSUtil } from '../../../../util/src/fs-util.mjs';
import { Service as Service$2 } from '../../../../util/src/global.mjs';
import { Service as Service$4 } from '../../../../util/src/npm.mjs';
import { Service as Service$5 } from '../../../../util/src/process.mjs';
import { Service } from '../../config.mjs';
import { Service as Service$1 } from '../../formatter.mjs';
import { make } from '../../formatter/builtins.mjs';
import { Service as Service$3 } from '../../location.mjs';
import { observe } from './entry-observer.mjs';
import { fn, succeed } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const Plugin = define({
  id: "opencode.config.formatter",
  effect: fn(function* (ctx) {
    const config = yield* Service;
    const formatter = yield* Service$1;
    const fs = yield* FSUtil.Service;
    const global$1 = yield* Service$2;
    const location$1 = yield* Service$3;
    const npm = yield* Service$4;
    const processes = yield* Service$5;
    const loaded = yield* observe(config, ctx.event, formatter.reload());
    yield* formatter.transform((editor) => {
      const configured = resolve(loaded.entries);
      if (!configured) return;
      const builtIns = make({
        directory: location$1.directory,
        worktree: location$1.project.directory,
        fs,
        npm,
        processes,
        bin: global$1.bin
      });
      builtIns.forEach(editor.set);
      if (configured === true) return;
      for (const [name, entry] of Object.entries(configured)) {
        if (entry.disabled) {
          editor.remove(name);
          continue;
        }
        const builtIn = builtIns.find((formatter2) => formatter2.name === name);
        const current = {
          name,
          extensions: entry.extensions ?? builtIn?.extensions ?? [],
          environment: { ...builtIn?.environment, ...entry.environment },
          enabled: builtIn && !entry.command ? builtIn.enabled : succeed(entry.command ? [...entry.command] : false)
        };
        editor.set(current);
      }
    });
  })
});
function resolve(entries) {
  return entries.reduce((result, entry) => {
    if (entry.type !== "document" || entry.info.formatter === void 0) return result;
    if (typeof entry.info.formatter === "boolean") return entry.info.formatter;
    return Object.entries(entry.info.formatter).reduce(
      (merged, [name, item]) => ({
        ...merged,
        [name]: { ...merged[name], ...item, environment: { ...merged[name]?.environment, ...item.environment } }
      }),
      typeof result === "object" ? result : {}
    );
  }, void 0);
}

export { Plugin };
