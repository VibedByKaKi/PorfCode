import * as VcsEvent from "./vcs-event.mjs";
import { optional } from './schema.mjs';
import { ephemeral, inventory } from './event.mjs';
import { String } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const BranchUpdated = ephemeral({
  type: "vcs.branch.updated",
  schema: {
    branch: optional(String)
  }
});
const Definitions = inventory(BranchUpdated);

export { BranchUpdated, Definitions };
