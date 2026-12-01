import * as ConfigAgent from "./agent.mjs";
import { Ruleset } from '../permission.mjs';
import { optional, PositiveInt } from '../schema.mjs';
import { Selection } from './model.mjs';
import { Request } from './provider.mjs';
import { Class, Boolean, catchDecoding, Literals, String, isPattern } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { succeedNone } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const Color = String.check(isPattern(/^#[0-9a-fA-F]{6}$/u));
let Info$1 = class Info extends Class("Config.Agent")({
  model: Selection.pipe(optional),
  request: Request.pipe(optional),
  system: String.pipe(optional),
  description: String.pipe(optional),
  mode: Literals(["subagent", "primary", "all"]).pipe(optional),
  hidden: Boolean.pipe(optional),
  // An unsupported color, such as a V1 theme name, should not drop the whole agent.
  color: Color.pipe(
    catchDecoding(() => succeedNone),
    optional
  ),
  steps: PositiveInt.pipe(optional),
  disabled: Boolean.pipe(optional),
  permissions: Ruleset.pipe(optional)
}) {
};

export { Color, Info$1 as Info };
