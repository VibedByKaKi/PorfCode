import * as ModelsDev from "./models-dev.mjs";
import { inventory, ephemeral } from './event.mjs';

const Refreshed = ephemeral({
  type: "models-dev.refreshed",
  schema: {}
});
const Event = { Refreshed, Definitions: inventory(Refreshed) };

export { Event };
