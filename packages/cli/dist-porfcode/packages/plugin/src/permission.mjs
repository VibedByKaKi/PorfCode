import { ID } from '../../schema/src/agent.mjs';
import { Request } from '../../schema/src/permission.mjs';
import { Struct, optional } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const AssertInput = Struct({
  sessionID: Request.fields.sessionID,
  agent: ID.pipe(optional),
  action: Request.fields.action,
  resources: Request.fields.resources,
  save: Request.fields.save,
  metadata: Request.fields.metadata,
  source: Request.fields.source
});

export { AssertInput };
