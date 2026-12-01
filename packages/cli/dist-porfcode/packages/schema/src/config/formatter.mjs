import * as ConfigFormatter from "./formatter.mjs";
import { optional } from '../schema.mjs';
import { Union, Boolean, Record, String, Class, Array as ArraySchema } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

class Entry extends Class("Config.Formatter.Entry")({
  disabled: Boolean.pipe(optional),
  command: String.pipe(ArraySchema, optional),
  environment: Record(String, String).pipe(optional),
  extensions: String.pipe(ArraySchema, optional)
}) {
}
const Info$1 = Union([Boolean, Record(String, Entry)]);

export { Entry, Info$1 as Info };
