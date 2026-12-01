import * as ProjectSchema from "./schema.mjs";
import { ID as ID$1, Event as Event$1, Vcs } from '../../../schema/src/project.mjs';
import { AbsolutePath } from '../../../schema/src/schema.mjs';
import { Struct } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const ID = ID$1;
const Event = Event$1;
Struct({
  type: Vcs,
  store: AbsolutePath
});

export { Event, ID };
