import * as TokenUsage from "./token-usage.mjs";
import { Struct, Finite } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Info = Struct({
  input: Finite,
  output: Finite,
  reasoning: Finite,
  cache: Struct({
    read: Finite,
    write: Finite
  })
}).annotate({ identifier: "TokenUsage.Info" });

export { Info };
