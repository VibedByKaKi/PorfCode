import * as SessionFork from "./session-fork.mjs";
import { ID } from './session-message.mjs';
import { Union, Struct, Literal } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Boundary = Union([
  Struct({ type: Literal("before"), messageID: ID }),
  Struct({ type: Literal("through"), messageID: ID })
]).annotate({ identifier: "Session.ForkBoundary" });

export { Boundary };
