import * as ConfigShell from "./shell.mjs";
import { Struct, Boolean, String } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Option = Struct({
  path: String,
  name: String,
  acceptable: Boolean
}).annotate({ identifier: "ConfigShell.Option" });

export { Option };
