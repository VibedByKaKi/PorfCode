import * as FileSystemV1 from "./filesystem.mjs";
import { ephemeral, inventory } from '../event.mjs';
import { String } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Edited = ephemeral({
  type: "file.edited",
  schema: { file: String }
});
const Event = { Definitions: inventory(Edited) };

export { Event };
