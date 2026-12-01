import * as ConfigLSP from "./lsp.mjs";
import { optional } from '../schema.mjs';
import { Union, Boolean, Record, String, Struct, Literal, Class, Unknown, Array as ArraySchema } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Disabled = Struct({
  disabled: Literal(true)
});
class Server extends Class("Config.LSP.Server")({
  command: String.pipe(ArraySchema),
  extensions: String.pipe(ArraySchema, optional),
  disabled: Boolean.pipe(optional),
  env: Record(String, String).pipe(optional),
  initialization: Record(String, Unknown).pipe(optional)
}) {
}
const Entry = Union([Disabled, Server]);
const Info$1 = Union([Boolean, Record(String, Entry)]);

export { Disabled, Entry, Info$1 as Info, Server };
