import * as ConfigSessionSearchPlugin from "./session-search.mjs";
import { define } from '../../../../plugin/src/effect/plugin.mjs';
import { Service as Service$1 } from '../../flag.mjs';
import { Service } from '../../session/search-build.mjs';
import { fn, flatMap, void as void_, forkScoped } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { filter, runForEach } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';

const Plugin = define({
  id: "opencode.config.session-search",
  effect: fn(function* () {
    const build = yield* Service;
    const flags = yield* Service$1;
    const apply = flags.enabled("sqlite_fts").pipe(flatMap((on) => on ? build.start : void_));
    yield* flags.changes().pipe(
      filter((keys) => keys.has("sqlite_fts")),
      runForEach(() => apply),
      forkScoped({ startImmediately: true })
    );
    yield* apply;
  })
});

export { Plugin };
