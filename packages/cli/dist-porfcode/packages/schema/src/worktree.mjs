import * as Worktree from "./worktree.mjs";
import { ephemeral, durable, inventory } from './event.mjs';
import { optional, AbsolutePath } from './schema.mjs';
import { ID } from './project.mjs';
import { Trim, check, isNonEmpty, brand, Struct, String, Literals, TaggedError, Boolean, Array as ArraySchema } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const StrategyID = Trim.pipe(check(isNonEmpty()), brand("Worktree.StrategyID"));
const CreateInput = Struct({
  projectID: ID,
  from: optional(AbsolutePath),
  branch: optional(Trim.pipe(check(isNonEmpty()))),
  directory: optional(AbsolutePath).annotate({
    description: "Parent directory for the new worktree. Uses the project's canonical configuration, then defaults to the server's data directory under worktree/<first six project ID characters>."
  }),
  name: optional(String)
}).annotate({ identifier: "Worktree.CreateInput" });
const RemoveInput = Struct({
  projectID: ID,
  directory: AbsolutePath,
  force: Boolean
}).annotate({ identifier: "Worktree.RemoveInput" });
const Info = Struct({
  directory: AbsolutePath
}).annotate({ identifier: "Worktree.Info" });
const Directory = Struct({
  directory: AbsolutePath,
  strategy: optional(String)
}).annotate({ identifier: "Worktree.Directory" });
const ListEntry = Struct({
  directory: AbsolutePath,
  type: Literals(["root", "worktree"])
}).annotate({ identifier: "Worktree.ListEntry" });
class OperationError extends TaggedError()("Worktree.OperationError", {
  message: String,
  forceRequired: optional(Boolean)
}) {
}
const List = ArraySchema(Directory).annotate({ identifier: "Worktree.List" });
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
const Event = { Updated, Resolved, Definitions: inventory(Updated, Resolved) };
function adopt(session, event) {
  if (session.workspaceID) return;
  if (session.projectID !== event.previous && session.projectID !== ID.global && !event.adopted?.includes(session.projectID))
    return;
  if (session.projectID === event.projectID) return;
  const normalize = (value) => value.replaceAll("\\", "/").split("/").reduce((result, segment) => {
    if (!segment || segment === ".") return result;
    if (segment === "..") return result.slice(0, result.lastIndexOf("/"));
    return `${result}/${segment}`;
  }, "");
  const directory = normalize(session.directory);
  const root = normalize(event.directory);
  const windows = /^\/[a-z]:/i.test(root);
  const key = windows ? directory.toLowerCase() : directory;
  const parent = windows ? root.toLowerCase() : root;
  if (key !== parent && !key.startsWith(parent + "/")) return;
  return {
    projectID: event.projectID,
    subpath: key === parent ? void 0 : directory.slice(root.length + 1)
  };
}

export { CreateInput, Directory, Event, Info, List, ListEntry, OperationError, RemoveInput, StrategyID, adopt };
