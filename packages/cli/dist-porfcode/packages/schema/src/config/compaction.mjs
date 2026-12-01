import * as ConfigCompaction from "./compaction.mjs";
import { NonNegativeInt, optional } from '../schema.mjs';
import { Class, Union, Boolean, String, isPattern } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

class Keep extends Class("Config.Compaction.Keep")({
  tokens: NonNegativeInt.pipe(optional)
}) {
}
const Percent = String.check(isPattern(/^([1-9]\d?(\.\d+)?)%$/u)).annotate({
  identifier: "Config.Compaction.Percent"
});
let Info$1 = class Info extends Class("Config.Compaction")({
  auto: Boolean.pipe(optional),
  background: Boolean.pipe(optional).annotate({
    description: "Write the summary in the background as the session nears automatic compaction, so it does not wait for one (default: true). A summary that is never used still costs tokens."
  }),
  keep: Keep.pipe(optional),
  buffer: Union([Percent, NonNegativeInt]).pipe(optional).annotate({
    description: `Room kept free below the model's context window before automatic compaction, as a share of the window from "1%" to "99%", such as "20%" to compact at 80% full. A token count is also accepted.`
  })
}) {
};

export { Info$1 as Info, Keep, Percent };
