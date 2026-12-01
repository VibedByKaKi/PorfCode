import * as LegacyEventV1 from "./legacy-event.mjs";
import { ephemeral, inventory } from '../event.mjs';
import { SessionID } from '../session-id.mjs';
import { MessageID } from './session.mjs';
import { String } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const CommandExecuted = ephemeral({
  type: "command.executed",
  schema: {
    name: String,
    sessionID: SessionID,
    arguments: String,
    messageID: MessageID
  }
});
const Definitions = inventory(CommandExecuted);

export { CommandExecuted, Definitions };
