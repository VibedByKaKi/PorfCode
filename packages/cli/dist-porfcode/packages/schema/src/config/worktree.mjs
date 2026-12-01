import * as ConfigWorktree from "./worktree.mjs";
import { Struct, Trim, check, isNonEmpty } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Info$1 = Struct({
  directory: Trim.pipe(check(isNonEmpty())).annotate({
    description: "Parent directory for new worktrees, relative to the project's primary checkout when not absolute"
  })
}).annotate({ identifier: "Config.Worktree" });

export { Info$1 as Info };
