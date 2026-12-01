import * as WorktreeGit from "./git.mjs";
import { StrategyID } from '../../../schema/src/worktree.mjs';
import { FSUtil } from '../../../util/src/fs-util.mjs';
import { Service } from '../git.mjs';
import { DirectoryUnavailableError, canonical } from './directory.mjs';
import { gen, fn, forEach, map, catchTag, undefined as undefined_ } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const make = gen(function* () {
  const fs = yield* FSUtil.Service;
  const git = yield* Service;
  return {
    id: StrategyID.make("git"),
    create: fn("Worktree.Git.create")(function* (input) {
      const repository = yield* git.repo.discover(input.sourceDirectory);
      if (!repository) return yield* new DirectoryUnavailableError({ directory: input.sourceDirectory });
      yield* git.worktree.create({ repository, directory: input.directory, ref: input.branch });
      return { directory: yield* canonical(fs, input.directory) };
    }),
    remove: fn("Worktree.Git.remove")(function* (input) {
      const repository = yield* git.repo.discover(input.directory);
      if (!repository) return yield* new DirectoryUnavailableError({ directory: input.directory });
      yield* git.worktree.remove({ repository, directory: input.directory, force: input.force });
    }),
    list: fn("Worktree.Git.list")(function* (directory) {
      const repository = yield* git.repo.discover(directory);
      if (!repository) return yield* new DirectoryUnavailableError({ directory });
      const entries = yield* git.worktree.list(repository);
      return yield* forEach(
        entries,
        (entry) => canonical(fs, entry.directory).pipe(
          map((directory2) => ({ directory: directory2, type: entry.kind === "main" ? "root" : "worktree" })),
          catchTag("Worktree.DirectoryUnavailableError", () => undefined_)
        )
      ).pipe(map((items) => items.filter((item) => item !== void 0)));
    })
  };
});

export { make };
