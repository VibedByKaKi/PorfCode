import { sql } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/sql.mjs';
import { Timestamps } from '../database/schema.sql.mjs';
import { sqliteTable } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sqlite-core/table.mjs';
import { index } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sqlite-core/indexes.mjs';
import { integer } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sqlite-core/columns/integer.mjs';
import { text } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sqlite-core/columns/text.mjs';

const BlobV2Table = sqliteTable(
  "blob_v2",
  {
    id: text().$type().primaryKey(),
    session_id: text().$type(),
    mime: text().notNull(),
    bytes: integer().notNull(),
    name: text(),
    width: integer(),
    height: integer(),
    duration_ms: integer(),
    metadata: text({ mode: "json" }).$type(),
    ...Timestamps
  },
  (table) => [
    index("blob_v2_session_idx").on(table.session_id, table.time_created).where(sql`${table.session_id} is not null`)
  ]
);

export { BlobV2Table };
