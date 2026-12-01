import { statics } from './schema.mjs';
import { String, brand, annotate } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const ProjectID = String.pipe(
  brand("Project.ID"),
  annotate({ identifier: "Project.ID" }),
  statics((schema) => ({ global: schema.make("global") }))
);

export { ProjectID };
