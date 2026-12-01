import * as SessionTransfer from "./session-transfer.mjs";
import { Info } from './session.mjs';
import { Info as Info$1 } from './session-message.mjs';
import { Struct, Array as ArraySchema } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

Struct({
  info: Info,
  messages: ArraySchema(Info$1)
}).annotate({ identifier: "SessionTransfer.Data" });
