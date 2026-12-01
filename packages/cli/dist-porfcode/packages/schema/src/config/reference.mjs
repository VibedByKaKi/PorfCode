import * as ConfigReference from "./reference.mjs";
import { optional } from '../schema.mjs';
import { Record, String, Union, Class, Boolean } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

class Git extends Class("Config.Reference.Git")({
  repository: String,
  branch: String.pipe(optional),
  description: String.pipe(optional),
  hidden: Boolean.pipe(optional)
}) {
}
class Local extends Class("Config.Reference.Local")({
  path: String,
  description: String.pipe(optional),
  hidden: Boolean.pipe(optional)
}) {
}
const Entry = Union([String, Git, Local]);
const Info$1 = Record(String, Entry);

export { Entry, Git, Info$1 as Info, Local };
