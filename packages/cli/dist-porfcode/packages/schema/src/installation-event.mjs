import * as InstallationEvent from "./installation-event.mjs";
import { ephemeral, inventory } from './event.mjs';
import { String } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Updated = ephemeral({
  type: "installation.updated",
  schema: {
    version: String
  }
});
const UpdateAvailable = ephemeral({
  type: "installation.update-available",
  schema: {
    version: String
  }
});
const Definitions = inventory(Updated, UpdateAvailable);

export { Definitions, UpdateAvailable, Updated };
