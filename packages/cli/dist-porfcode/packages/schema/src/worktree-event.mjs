import * as WorktreeEvent from "./worktree-event.mjs";
import { optional } from './schema.mjs';
import { ephemeral, inventory } from './event.mjs';
import { String } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Ready = ephemeral({
  type: "worktree.ready",
  schema: {
    name: String,
    branch: optional(String)
  }
});
const Failed = ephemeral({
  type: "worktree.failed",
  schema: {
    message: String
  }
});
const Definitions = inventory(Ready, Failed);

export { Definitions, Failed, Ready };
