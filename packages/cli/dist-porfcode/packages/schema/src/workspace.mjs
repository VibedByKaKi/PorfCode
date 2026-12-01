import * as Workspace from "./workspace.mjs";
import './workspace-event.mjs';
import { WorkspaceID } from './workspace-id.mjs';
import { Struct, Boolean } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const ID = WorkspaceID;
Struct({
  destroyed: Boolean.annotate({
    description: "True when this request transitioned the workspace from existing to destroyed."
  })
}).annotate({
  identifier: "WorkspaceDestroyResult",
  description: "Reports whether this request destroyed an existing workspace."
});

export { ID };
