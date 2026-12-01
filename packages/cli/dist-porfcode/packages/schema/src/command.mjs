import * as Command from "./command.mjs";
import { ephemeral, inventory } from './event.mjs';
import { optional } from './schema.mjs';
import { Struct, String } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Updated = ephemeral({ type: "command.updated", schema: {} });
const Info = Struct({
  name: String,
  description: String.pipe(optional)
}).annotate({ identifier: "Command.Info" });
const Event = {
  Updated,
  Definitions: inventory(Updated)
};

export { Command, Event, Info };
