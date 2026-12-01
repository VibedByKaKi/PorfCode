import * as Worktree from "./worktree.mjs";
import { ephemeral, durable, inventory } from './event.mjs';
import { optional, AbsolutePath } from './schema.mjs';
import { ID } from './project.mjs';
import { Trim, check, isNonEmpty, brand, Struct, String, Literals, TaggedError, Boolean, Array as ArraySchema } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

Trim.pipe(check(isNonEmpty()), brand("Worktree.StrategyID"));
Struct({
  projectID: ID,
  from: optional(AbsolutePath),
  branch: optional(Trim.pipe(check(isNonEmpty()))),
  directory: optional(AbsolutePath).annotate({
    description: "Parent directory for the new worktree. Uses the project's canonical configuration, then defaults to the server's data directory under worktree/<first six project ID characters>."
  }),
  name: optional(String)
}).annotate({ identifier: "Worktree.CreateInput" });
Struct({
  projectID: ID,
  directory: AbsolutePath,
  force: Boolean
}).annotate({ identifier: "Worktree.RemoveInput" });
Struct({
  directory: AbsolutePath
}).annotate({ identifier: "Worktree.Info" });
const Directory = Struct({
  directory: AbsolutePath,
  strategy: optional(String)
}).annotate({ identifier: "Worktree.Directory" });
Struct({
  directory: AbsolutePath,
  type: Literals(["root", "worktree"])
}).annotate({ identifier: "Worktree.ListEntry" });
class OperationError extends TaggedError()("Worktree.OperationError", {
  message: String,
  forceRequired: optional(Boolean)
}) {
}
ArraySchema(Directory).annotate({ identifier: "Worktree.List" });
const Updated = ephemeral({
  type: "worktree.updated",
  schema: { projectID: ID }
});
const Resolved = durable({
  type: "worktree.resolved",
  durable: { aggregate: "projectID", version: 1 },
  schema: {
    projectID: ID,
    directory: AbsolutePath,
    previous: ID,
    adopted: optional(ArraySchema(ID))
  }
});
({ Definitions: inventory(Updated, Resolved) });

export { Directory, OperationError };
