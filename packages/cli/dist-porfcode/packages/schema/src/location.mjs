import * as Location from "./location.mjs";
import { optional, AbsolutePath } from './schema.mjs';
import { ProjectID } from './project-id.mjs';
import { WorkspaceID } from './workspace-id.mjs';
import { Struct, Class } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { omit } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Struct.mjs';

const Ref = Struct({
  directory: AbsolutePath,
  workspaceID: optional(WorkspaceID)
}).annotate({ identifier: "Location.Ref" });
const PublicRef = Struct(omit(Ref.fields, ["workspaceID"])).annotate({
  identifier: "Location.PublicRef"
});
class Info extends Class("Location.Info")({
  directory: AbsolutePath,
  workspaceID: optional(WorkspaceID),
  project: Struct({
    id: ProjectID,
    directory: AbsolutePath,
    canonical: AbsolutePath
  })
}) {
}
const PublicInfo = Struct(omit(Info.fields, ["workspaceID"])).annotate({
  identifier: "Location.PublicInfo"
});
function response(data) {
  return Struct({ location: PublicRef, data });
}

export { Info, PublicInfo, PublicRef, Ref, response };
