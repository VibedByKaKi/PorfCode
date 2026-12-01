import * as ConfigToolOutput from "./tool-output.mjs";
import { PositiveInt, optional } from '../schema.mjs';
import { Class } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

let Info$1 = class Info extends Class("Config.ToolOutput")({
  max_lines: PositiveInt.pipe(optional),
  max_bytes: PositiveInt.pipe(optional)
}) {
};

export { Info$1 as Info };
