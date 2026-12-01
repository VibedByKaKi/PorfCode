import { VariantID, ID as ID$1 } from '../../../schema/src/model.mjs';
import { ID } from '../../../schema/src/provider.mjs';
import { RelativePath, AbsolutePath } from '../../../schema/src/schema.mjs';
import { readStored } from './cwd-store.mjs';
import { Info } from '../../../schema/src/session.mjs';
import { PersistedRevert } from '../../../schema/src/session-revert.mjs';
import { USD } from '../../../schema/src/money.mjs';
import { makeUnsafe } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/DateTime.mjs';
import { decodeUnknownSync } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const decodeRevert = decodeUnknownSync(PersistedRevert);
function fromRow(row) {
  return Info.make({
    id: row.id,
    projectID: row.project_id,
    title: row.title ?? void 0,
    parentID: row.parent_id ?? void 0,
    fork: row.fork_session_id && row.fork_boundary ? {
      sessionID: row.fork_session_id,
      boundary: row.fork_boundary
    } : void 0,
    agent: row.agent ?? void 0,
    model: row.model ? {
      id: ID$1.make(row.model.id),
      providerID: ID.make(row.model.providerID),
      variant: VariantID.make(row.model.variant ?? "default")
    } : void 0,
    cost: USD.make(row.cost),
    tokens: {
      input: row.tokens_input,
      output: row.tokens_output,
      reasoning: row.tokens_reasoning,
      cache: {
        read: row.tokens_cache_read,
        write: row.tokens_cache_write
      }
    },
    location: {
      directory: AbsolutePath.make(row.directory),
      workspaceID: row.workspace_id ?? void 0
    },
    subpath: row.path ? RelativePath.make(row.path) : void 0,
    metadata: readStored(row.metadata).metadata,
    permissions: row.permission ?? void 0,
    revert: row.revert ? decodeRevert(row.revert) : void 0,
    outcome: row.idle_outcome ?? void 0,
    time: {
      created: makeUnsafe(row.time_created),
      updated: makeUnsafe(row.time_updated),
      busy: row.time_busy === null ? void 0 : makeUnsafe(row.time_busy),
      idle: row.time_idle === null ? void 0 : makeUnsafe(row.time_idle),
      viewed: row.time_viewed === null ? void 0 : makeUnsafe(row.time_viewed),
      archived: row.time_archived === null ? void 0 : makeUnsafe(row.time_archived)
    }
  });
}

export { fromRow };
