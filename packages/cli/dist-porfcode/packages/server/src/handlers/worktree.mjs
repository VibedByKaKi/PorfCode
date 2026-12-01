import { WorktreeError as WorktreeError$1 } from '../../../core/src/git.mjs';
import { Service, SourceDirectoryNotFoundError, DestinationExistsError, InvalidDirectoryError, StrategyUnavailableError } from '../../../core/src/worktree.mjs';
import '../../../core/src/project.mjs';
import { ProjectNotFoundError } from '../../../protocol/src/errors.mjs';
import { WorktreeError } from '../../../protocol/src/groups/worktree.mjs';
import { Api } from '../api.mjs';
import { group } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiBuilder.mjs';
import { gen, catchTag, as, mapError } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { NoContent } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiSchema.mjs';
import { OperationError } from '../../../schema/src/worktree.mjs';
import { DirectoryUnavailableError } from '../../../core/src/worktree/directory.mjs';

const WorktreeHandler = group(
  Api,
  "server.worktree",
  (handlers) => gen(function* () {
    const worktrees = yield* Service;
    return handlers.handle(
      "worktree.list",
      (ctx) => worktrees.list(ctx.query).pipe(catchTag("Project.NotFoundError", missingProject))
    ).handle("worktree.create", (ctx) => worktrees.create(ctx.payload).pipe(badRequest)).handle(
      "worktree.remove",
      (ctx) => worktrees.remove(ctx.payload).pipe(badRequest, as(NoContent.make()))
    ).handle(
      "worktree.refresh",
      (ctx) => worktrees.refresh(ctx.payload).pipe(badRequest, as(NoContent.make()))
    );
  })
);
function badRequest(effect) {
  return effect.pipe(
    mapError(
      (error) => error._tag === "Project.NotFoundError" ? missingProject(error) : new WorktreeError({
        name: "WorktreeError",
        data: {
          message: message(error),
          forceRequired: error instanceof WorktreeError$1 || error instanceof OperationError ? error.forceRequired : void 0
        }
      })
    )
  );
}
function missingProject(error) {
  return new ProjectNotFoundError({ projectID: error.projectID, message: `Project not found: ${error.projectID}` });
}
function message(error) {
  if (error instanceof SourceDirectoryNotFoundError)
    return error.directory ? `Cannot create a worktree from ${error.directory}: it is not a checkout of this project that supports worktrees, such as a git repository` : `Worktree source not found for project: ${error.projectID}`;
  if (error instanceof DestinationExistsError) return `Worktree destination already exists: ${error.directory}`;
  if (error instanceof DirectoryUnavailableError) return `Worktree directory unavailable: ${error.directory}`;
  if (error instanceof InvalidDirectoryError) return `Invalid worktree directory: ${error.directory}`;
  if (error instanceof StrategyUnavailableError) return `Worktree strategy unavailable: ${error.strategy}`;
  return error.message;
}

export { WorktreeHandler };
