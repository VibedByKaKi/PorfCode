import * as ConfigPlugin from "./plugin.mjs";
import { optional } from '../schema.mjs';
import { Array as ArraySchema, Union, String, Class, Record, Unknown } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

class Entry extends Class("Config.Plugin.Entry")({
  package: String,
  options: Record(String, Unknown).pipe(optional)
}) {
}
const Plugin = Union([String, Entry]);
const Plugins = Plugin.pipe(ArraySchema);

export { Entry, Plugin, Plugins };
