import * as LspEvent from "./lsp-event.mjs";
import { ephemeral, inventory } from './event.mjs';

const Updated = ephemeral({ type: "lsp.updated", schema: {} });
const Definitions = inventory(Updated);

export { Definitions, Updated };
