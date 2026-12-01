import * as UsageLimits from "./usage-limits.mjs";
import { ID } from './model.mjs';
import { USD, USDPerMillionTokens } from './money.mjs';
import { ID as ID$1 } from './provider.mjs';
import { optional } from './schema.mjs';
import { Struct, Array as ArraySchema, String, Boolean, Literals, Finite, isBetween } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Percent = Finite.check(isBetween({ minimum: 0, maximum: 100 }));
const Instant = Finite.annotate({ description: "Milliseconds since the Unix epoch" });
const Meter = Struct({
  /** How much of the window's allowance is used. */
  percent: Percent,
  /** Go refuses requests until the window resets. */
  limited: Boolean,
  resetsAt: Instant
}).annotate({ identifier: "UsageLimits.Meter" });
const Go = Struct({
  rolling: Meter,
  weekly: Meter,
  monthly: Meter
}).annotate({ identifier: "UsageLimits.Go" });
const BudgetModel = Struct({
  providerID: ID$1,
  modelID: ID,
  name: String,
  /** What a per-model budget's member has spent on this model this month. */
  spent: USD.pipe(optional)
}).annotate({ identifier: "UsageLimits.BudgetModel" });
const Budget = Struct({
  id: String,
  limit: USD,
  /** The member's spend this month, or the pooled spend of a combined budget; per model, the most on one model. */
  spent: USD,
  /** `each` limits every member separately; `combined` pools everyone's spend against one limit. */
  scope: Literals(["each", "combined"]),
  /** `set` counts spend across the budget's models; `model` limits each model separately. */
  per: Literals(["set", "model"]),
  /** `all` covers every model and billable service; `models` covers only `models`. */
  coverage: Literals(["all", "models"]),
  models: ArraySchema(BudgetModel),
  /** The vendors whose models the budget counts, by name; empty when it doesn't count by vendor. */
  vendors: ArraySchema(String),
  /** The input price per 1M tokens from which the budget counts a model, when it sets one. */
  inputPriceAtLeast: USDPerMillionTokens.pipe(optional),
  /** The budget counts models picked one by one, rather than by vendor or price. */
  picked: Boolean,
  /** Everyone in the workspace pools spend against it, so reaching it pauses model use for all of them. */
  shared: Boolean,
  resetsAt: Instant
}).annotate({ identifier: "UsageLimits.Budget" });
const Info = Struct({
  workspace: Struct({
    id: String,
    name: String.pipe(optional),
    /** The member's usage page in OpenCode Console. */
    usageURL: String
  }),
  go: Go.pipe(optional),
  budgets: ArraySchema(Budget)
}).annotate({ identifier: "UsageLimits.Info" });

export { Budget, BudgetModel, Go, Info, Meter };
