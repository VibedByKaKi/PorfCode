import * as PermissionSaved from "./permission-saved.mjs";
import { ascending } from './identifier.mjs';
import { ProjectID } from './project-id.mjs';
import { statics, DateTimeUtcFromMillis } from './schema.mjs';
import { String, brand, annotate, Struct } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const ID = String.pipe(
  brand("PermissionSaved.ID"),
  annotate({ identifier: "PermissionSaved.ID" }),
  statics((schema) => ({ create: () => schema.make("psv_" + ascending()) }))
);
const Info = Struct({
  id: ID,
  projectID: ProjectID,
  action: String,
  resource: String,
  time: Struct({
    created: DateTimeUtcFromMillis,
    updated: DateTimeUtcFromMillis
  })
}).annotate({ identifier: "PermissionSaved.Info" });

export { ID, Info };
