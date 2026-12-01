import * as ServerEvent from "./server-event.mjs";
import { ephemeral, inventory } from './event.mjs';

const Connected = ephemeral({ type: "server.connected", schema: {} });
const Disposed = ephemeral({ type: "global.disposed", schema: {} });
const Definitions = inventory(Connected, Disposed);

export { Connected, Definitions, Disposed };
