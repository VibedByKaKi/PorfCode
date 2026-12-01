import * as LocationEvent from "./location-event.mjs";
import { ephemeral, inventory } from './event.mjs';

const Shutdown = ephemeral({ type: "location.shutdown", schema: {} });
const Definitions = inventory(Shutdown);

export { Definitions, Shutdown };
