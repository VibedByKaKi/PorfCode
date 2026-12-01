import * as ConfigCommandV1 from "./command.mjs";
import { Struct, String, optional, Boolean } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Info = Struct({
  template: String,
  description: optional(String),
  agent: optional(String),
  model: optional(String),
  variant: optional(String),
  subtask: optional(Boolean)
});

export { Info };
