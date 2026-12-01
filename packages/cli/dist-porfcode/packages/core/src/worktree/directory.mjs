import * as WorktreeDirectory from "./directory.mjs";
import '../../../util/src/fs-util.mjs';
import { AbsolutePath } from '../../../schema/src/schema.mjs';
import { TaggedError } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fnUntraced } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

class DirectoryUnavailableError extends TaggedError()(
  "Worktree.DirectoryUnavailableError",
  { directory: AbsolutePath }
) {
}
const canonical = fnUntraced(function* (fs, input) {
  const resolved = AbsolutePath.make(yield* fs.resolve(input));
  if (!(yield* fs.isDir(resolved))) return yield* new DirectoryUnavailableError({ directory: input });
  return resolved;
});

export { DirectoryUnavailableError, canonical };
