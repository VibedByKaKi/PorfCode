import { List, Info, CreateInput, RemoveInput } from '../../../schema/src/worktree.mjs';
import { ID } from '../../../schema/src/project.mjs';
import { ProjectNotFoundError } from '../errors.mjs';
import { make } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiGroup.mjs';
import { get, post, delete as del } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiEndpoint.mjs';
import { Struct, TaggedError, String, optional, Boolean, Literal } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { annotations } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/OpenApi.mjs';
import { NoContent } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiSchema.mjs';

const root = "/api/worktree";
class WorktreeError extends TaggedError()(
  "WorktreeError",
  {
    name: Literal("WorktreeError"),
    data: Struct({
      message: String,
      forceRequired: optional(Boolean)
    })
  },
  { httpApiStatus: 400 }
) {
}
const WorktreeGroup = make("server.worktree").add(
  get("worktree.list", root, {
    query: Struct({ projectID: ID }),
    success: List,
    error: ProjectNotFoundError
  }).annotateMerge(
    annotations({
      identifier: "worktree.list",
      summary: "List worktrees",
      description: "Return the project's saved worktree inventory without loading configuration or running discovery."
    })
  )
).add(
  post("worktree.create", root, {
    payload: CreateInput,
    success: Info,
    error: [WorktreeError, ProjectNotFoundError]
  }).annotateMerge(
    annotations({
      identifier: "worktree.create",
      summary: "Create worktree",
      description: "Load the project's canonical configuration, create a local worktree using its selected strategy, then run the project's setup script."
    })
  )
).add(
  del("worktree.remove", root, {
    payload: RemoveInput,
    success: NoContent,
    error: [WorktreeError, ProjectNotFoundError]
  }).annotateMerge(
    annotations({
      identifier: "worktree.remove",
      summary: "Remove worktree",
      description: "Load the project's canonical configuration and remove a saved worktree using its recorded strategy."
    })
  )
).add(
  post("worktree.refresh", `${root}/refresh`, {
    payload: Struct({ projectID: ID }),
    success: NoContent,
    error: [WorktreeError, ProjectNotFoundError]
  }).annotateMerge(
    annotations({
      identifier: "worktree.refresh",
      summary: "Refresh worktrees",
      description: "Load the project's canonical configuration, discover worktrees across known checkout roots using all available strategies, and reconcile saved state."
    })
  )
).annotateMerge(annotations({ title: "worktree", description: "Project-based worktree management routes." }));

export { WorktreeError, WorktreeGroup };
