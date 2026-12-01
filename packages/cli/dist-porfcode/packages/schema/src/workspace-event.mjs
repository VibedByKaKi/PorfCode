import * as WorkspaceEvent from "./workspace-event.mjs";
import { ephemeral, inventory } from './event.mjs';
import { WorkspaceID } from './workspace-id.mjs';
import { Struct, Literals, String } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const ConnectionStatus = Struct({
  workspaceID: WorkspaceID,
  status: Literals(["connected", "connecting", "disconnected", "error"])
}).annotate({ identifier: "WorkspaceEvent.ConnectionStatus" });
const Ready = ephemeral({
  type: "workspace.ready",
  schema: {
    name: String
  }
});
const Failed = ephemeral({
  type: "workspace.failed",
  schema: {
    message: String
  }
});
const Status = ephemeral({
  type: "workspace.status",
  schema: ConnectionStatus.fields
});
const Definitions = inventory(Ready, Failed, Status);

export { ConnectionStatus, Definitions, Failed, Ready, Status };
