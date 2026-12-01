import * as ConfigCommand from "./command.mjs";
import { optional } from '../schema.mjs';
import { Selection } from './model.mjs';
import { Class, String, Boolean } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

let Info$1 = class Info extends Class("Config.Command")({
  template: String,
  description: String.pipe(optional),
  agent: String.pipe(optional),
  model: Selection.pipe(optional),
  subagent: Boolean.pipe(optional),
  subtask: Boolean.annotate({ description: "Deprecated alias for subagent." }).pipe(optional)
}) {
};

export { Info$1 as Info };
