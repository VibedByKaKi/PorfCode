import * as SubagentDepth from "./subagent-depth.mjs";
import { latest } from '../config.mjs';
import { fnUntraced } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const reached = fnUntraced(function* (parent, sessions, config) {
  const limit = latest(yield* config.entries(), "experimental")?.subagent_depth ?? 1;
  let current = parent;
  for (let depth = 0; depth < limit; depth++) {
    if (!current.parentID) return void 0;
    current = yield* sessions.get(current.parentID);
  }
  return limit;
});

export { reached };
