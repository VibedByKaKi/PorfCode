import * as SessionStats from "./session-stats.mjs";
import { Ref } from './model.mjs';
import { USD } from './money.mjs';
import { NonNegativeInt, DateTimeUtcFromMillis, optional } from './schema.mjs';
import { Info as Info$1 } from './token-usage.mjs';
import { Struct, Array as ArraySchema, Literals, Union, Literal, String, Finite } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Activity = Struct({
  date: String,
  steps: NonNegativeInt
}).annotate({ identifier: "SessionStats.Activity" });
const ModelUsage = Struct({
  model: Ref,
  steps: NonNegativeInt,
  tokens: Info$1,
  cost: USD
}).annotate({ identifier: "SessionStats.ModelUsage" });
const ToolUsage = Struct({
  name: String,
  calls: NonNegativeInt,
  succeeded: NonNegativeInt,
  failed: NonNegativeInt,
  unfinished: NonNegativeInt,
  durationP50: Finite.pipe(optional)
}).annotate({ identifier: "SessionStats.ToolUsage" });
const ToolMode = Literals(["none", "summary", "detail"]);
const ToolTotals = Struct({
  calls: NonNegativeInt,
  succeeded: NonNegativeInt,
  failed: NonNegativeInt,
  unfinished: NonNegativeInt
}).annotate({ identifier: "SessionStats.ToolTotals" });
const Tools = Union([
  Struct({ mode: Literal("none") }),
  Struct({ mode: Literal("summary"), totals: ToolTotals }),
  Struct({ mode: Literal("detail"), totals: ToolTotals, usage: ArraySchema(ToolUsage) })
]).annotate({ identifier: "SessionStats.Tools" });
const Info = Struct({
  range: Struct({
    from: DateTimeUtcFromMillis,
    to: DateTimeUtcFromMillis
  }),
  sessions: NonNegativeInt,
  subagents: NonNegativeInt,
  prompts: NonNegativeInt,
  steps: NonNegativeInt,
  tokens: Info$1,
  cost: USD,
  tools: Tools,
  activeDays: NonNegativeInt,
  streak: NonNegativeInt,
  activity: ArraySchema(Activity),
  models: ArraySchema(ModelUsage)
}).annotate({ identifier: "SessionStats.Info" });

export { Activity, Info, ModelUsage, ToolMode, ToolTotals, ToolUsage, Tools };
