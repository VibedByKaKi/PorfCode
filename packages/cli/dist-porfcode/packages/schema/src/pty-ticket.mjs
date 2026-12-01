import * as PtyTicket from "./pty-ticket.mjs";
import { PositiveInt } from './schema.mjs';
import { Struct, String } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const ConnectToken = Struct({
  ticket: String,
  expires_in: PositiveInt
}).annotate({ identifier: "PtyTicket.ConnectToken" });

export { ConnectToken };
