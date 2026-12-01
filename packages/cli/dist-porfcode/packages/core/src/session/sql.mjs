import { sql } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/sql.mjs';
import { pathColumn, directoryColumn } from '../database/path.mjs';
import { ProjectTable } from '../project/sql.mjs';
import { Timestamps } from '../database/schema.sql.mjs';
import { sqliteTable } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sqlite-core/table.mjs';
import { index, uniqueIndex } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sqlite-core/indexes.mjs';
import { blob } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sqlite-core/columns/blob.mjs';
import { integer } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sqlite-core/columns/integer.mjs';
import { real } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sqlite-core/columns/real.mjs';
import { text } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sqlite-core/columns/text.mjs';
import { primaryKey } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sqlite-core/primary-keys.mjs';

const SessionTable = sqliteTable(
  "session_v2",
  {
    id: text().$type().primaryKey(),
    project_id: text().$type().notNull().references(() => ProjectTable.id, { onDelete: "cascade" }),
    workspace_id: text().$type(),
    parent_id: text().$type(),
    fork_session_id: text().$type(),
    fork_boundary: text({ mode: "json" }).$type(),
    slug: text().notNull(),
    directory: directoryColumn().notNull(),
    path: pathColumn(),
    title: text(),
    version: text().notNull(),
    share_url: text(),
    summary_additions: integer(),
    summary_deletions: integer(),
    summary_files: integer(),
    summary_diffs: text({ mode: "json" }).$type(),
    metadata: text({ mode: "json" }).$type(),
    cost: real().notNull().default(0),
    tokens_input: integer().notNull().default(0),
    tokens_output: integer().notNull().default(0),
    tokens_reasoning: integer().notNull().default(0),
    tokens_cache_read: integer().notNull().default(0),
    tokens_cache_write: integer().notNull().default(0),
    revert: text({ mode: "json" }).$type(),
    permission: text({ mode: "json" }).$type(),
    agent: text().$type(),
    model: text({ mode: "json" }).$type(),
    ...Timestamps,
    time_busy: integer(),
    time_idle: integer(),
    time_viewed: integer(),
    idle_outcome: text().$type(),
    time_compacting: integer(),
    time_archived: integer(),
    /** The execution claim timestamp (historical column name; see SessionStore.claim). */
    time_suspended: integer(),
    resume_attempts: integer().notNull().default(0)
  },
  (table) => [
    index("session_v2_project_idx").on(table.project_id),
    index("session_v2_workspace_idx").on(table.workspace_id),
    index("session_v2_parent_idx").on(table.parent_id),
    index("session_v2_time_suspended_idx").on(table.time_suspended).where(sql`${table.time_suspended} is not null`)
  ]
);
const SessionMessageTable = sqliteTable(
  "session_message",
  {
    id: text().$type().primaryKey(),
    session_id: text().$type().notNull().references(() => SessionTable.id, { onDelete: "cascade" }),
    type: text().$type().notNull(),
    seq: integer().notNull(),
    ...Timestamps,
    data: text({ mode: "json" }).notNull().$type()
  },
  (table) => [
    uniqueIndex("session_message_session_seq_idx").on(table.session_id, table.seq),
    index("session_message_session_type_seq_idx").on(table.session_id, table.type, table.seq),
    index("session_message_session_time_created_id_idx").on(table.session_id, table.time_created, table.id),
    index("session_message_time_created_idx").on(table.time_created)
  ]
);
const SessionPartTable = sqliteTable(
  "session_part",
  {
    message_id: text().$type().notNull().references(() => SessionMessageTable.id, { onDelete: "cascade" }),
    session_id: text().$type().notNull().references(() => SessionTable.id, { onDelete: "cascade" }),
    ordinal: integer().notNull(),
    type: text().$type().notNull(),
    call_id: text(),
    ...Timestamps,
    data: text({ mode: "json" }).notNull().$type()
  },
  (table) => [
    primaryKey({ columns: [table.message_id, table.ordinal] }),
    index("session_part_session_message_idx").on(table.session_id, table.message_id, table.ordinal)
  ]
);
const SessionInboxTable = sqliteTable(
  "session_inbox",
  {
    id: text().$type().primaryKey(),
    session_id: text().$type().notNull().references(() => SessionTable.id, { onDelete: "cascade" }),
    type: text().$type().notNull(),
    payload: text({ mode: "json" }).$type().notNull(),
    delivery: text().$type().notNull(),
    enqueued_seq: integer().notNull(),
    time_created: integer().notNull().$default(() => Date.now())
  },
  (table) => [
    index("session_inbox_session_delivery_seq_idx").on(table.session_id, table.delivery, table.enqueued_seq),
    uniqueIndex("session_inbox_session_enqueued_seq_idx").on(table.session_id, table.enqueued_seq)
  ]
);
const InstructionEntryTable = sqliteTable(
  "instruction_entry",
  {
    session_id: text().$type().notNull().references(() => SessionTable.id, { onDelete: "cascade" }),
    key: text().notNull(),
    value: text({ mode: "json" }).$type(),
    removed: integer({ mode: "boolean" }).notNull().default(false),
    ...Timestamps
  },
  (table) => [primaryKey({ columns: [table.session_id, table.key] })]
);
const InstructionBlobTable = sqliteTable("instruction_blob", {
  hash: text().$type().primaryKey(),
  value: text({ mode: "json" }).$type()
});
const InstructionStateTable = sqliteTable("instruction_state", {
  session_id: text().$type().primaryKey().references(() => SessionTable.id, { onDelete: "cascade" }),
  epoch_start: integer().notNull(),
  through_seq: integer().notNull(),
  initial_values: text({ mode: "json" }).notNull().$type(),
  current_values: text({ mode: "json" }).notNull().$type()
});
const BlobTable = sqliteTable("blob", {
  hash: text().primaryKey(),
  mime: text().notNull(),
  bytes: integer().notNull(),
  width: integer(),
  height: integer(),
  data: blob({ mode: "buffer" }).notNull(),
  time_created: integer().notNull().$default(() => Date.now())
});
const BlobRefTable = sqliteTable(
  "blob_ref",
  {
    session_id: text().$type().notNull().references(() => SessionTable.id, { onDelete: "cascade" }),
    message_id: text().$type().notNull(),
    hash: text().notNull().references(() => BlobTable.hash, { onDelete: "cascade" }),
    seq: integer().notNull()
  },
  (table) => [
    primaryKey({ columns: [table.session_id, table.message_id, table.hash] }),
    index("blob_ref_hash_idx").on(table.hash),
    index("blob_ref_session_seq_idx").on(table.session_id, table.seq)
  ]
);

export { BlobRefTable, BlobTable, InstructionBlobTable, InstructionEntryTable, InstructionStateTable, SessionInboxTable, SessionMessageTable, SessionPartTable, SessionTable };
