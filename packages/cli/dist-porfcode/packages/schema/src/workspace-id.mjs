import { ascending } from './identifier.mjs';
import { statics } from './schema.mjs';
import { String, isPattern, brand, annotate } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const WorkspaceID = String.check(isPattern(/^wrk_[A-Za-z0-9_-]+$/u)).pipe(
  brand("Workspace.ID"),
  annotate({ identifier: "Workspace.ID" }),
  statics((schema) => {
    const create = () => schema.make("wrk_" + ascending());
    return {
      ascending: (id) => {
        if (!id) return create();
        return schema.make(id);
      },
      create
    };
  })
);

export { WorkspaceID };
