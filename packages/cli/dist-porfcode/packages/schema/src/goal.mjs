import * as Goal from "./goal.mjs";
import { define } from './rpc.mjs';
import { optional } from './schema.mjs';
import { Literals, Struct, Number, String, toStandardSchemaV1, NullOr } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Status = Literals(["active", "paused", "complete"]);
const State = Struct({
  id: String,
  objective: String,
  status: Status,
  /** Why the goal last changed: the reviewer's reason, or what paused it. */
  reason: optional(String),
  /** Continuations sent since the goal was set or last resumed. */
  rounds: Number,
  /** A backstop for loops that stall detection misses. */
  maxRounds: Number,
  /** Rounds in a row without progress: no tool calls, or the same reason as the round before. */
  stalls: optional(Number),
  /** The server process that armed the goal. */
  boot: String,
  updatedAt: Number
}).annotate({ identifier: "Goal.State" });
const Definition = define({
  id: "opencode.goal",
  methods: {
    get: {
      input: toStandardSchemaV1(Struct({ sessionID: String })),
      output: toStandardSchemaV1(NullOr(State))
    }
  },
  events: {
    changed: {
      schema: toStandardSchemaV1(Struct({ sessionID: String, goal: NullOr(State) }))
    }
  }
});

export { Definition, State, Status };
