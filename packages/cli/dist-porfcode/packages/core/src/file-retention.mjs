import * as FileRetention from "./file-retention.mjs";
import '../../util/src/fs-util.mjs';
import { fn, forEach, gen, orElseSucceed, ignore } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { toMillis } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';
import { getOrUndefined } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const cleanup = fn("FileRetention.cleanup")(function* (fs, files, retention) {
  const cutoff = Date.now() - toMillis(retention);
  yield* forEach(
    files,
    (file) => gen(function* () {
      const info = yield* fs.stat(file).pipe(orElseSucceed(() => void 0));
      const mtime = info && getOrUndefined(info.mtime);
      if (!mtime || mtime.getTime() >= cutoff) return;
      yield* fs.remove(file).pipe(ignore);
    }),
    { concurrency: 8, discard: true }
  );
});

export { cleanup };
