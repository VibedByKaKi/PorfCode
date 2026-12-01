import * as ConfigWatcher from "./watcher.mjs";
import { optional } from '../schema.mjs';
import { Class, String, Array as ArraySchema } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

let Info$1 = class Info extends Class("Config.Watcher")({
  ignore: String.pipe(ArraySchema, optional)
}) {
};

export { Info$1 as Info };
