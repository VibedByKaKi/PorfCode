import * as Vcs from "./vcs.mjs";
import { optional, NonNegativeInt } from './schema.mjs';
import { Struct, String, Array as ArraySchema, Literals } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Branch = Struct({
  current: optional(String),
  default: optional(String)
}).annotate({ identifier: "Vcs.Branch" });
const Info = Struct({
  provider: optional(String),
  branch: Branch
}).annotate({ identifier: "Vcs.Info" });
const BranchList = ArraySchema(String).annotate({ identifier: "Vcs.BranchList" });
const Base = Struct({
  name: String,
  ref: String,
  source: Literals(["reflog", "default"])
}).annotate({ identifier: "Vcs.Base" });
const Mode = Literals(["working", "branch", "committed"]).annotate({ identifier: "Vcs.Mode" });
const Untracked = Literals(["files", "folders"]).annotate({ identifier: "Vcs.Untracked" });
const FileStatus = Struct({
  file: String,
  additions: NonNegativeInt,
  deletions: NonNegativeInt,
  status: Literals(["added", "deleted", "modified"])
}).annotate({ identifier: "Vcs.FileStatus" });

export { Base, Branch, BranchList, FileStatus, Info, Mode, Untracked };
