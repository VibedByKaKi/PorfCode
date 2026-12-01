import * as ConfigPluginV1 from "./plugin.mjs";
import { Union, String, mutable, Tuple, Record, Unknown } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Options = Record(String, Unknown);
const Spec = Union([String, mutable(Tuple([String, Options]))]);

export { Options, Spec };
