import { Timestamps } from '../database/schema.sql.mjs';
import { sqliteTable } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sqlite-core/table.mjs';
import { index } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sqlite-core/indexes.mjs';
import { text } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sqlite-core/columns/text.mjs';

const JobTable = sqliteTable(
  "job",
  {
    notification_id: text().$type().primaryKey(),
    id: text().notNull(),
    session_id: text().$type().notNull(),
    child_session_id: text().$type(),
    kind: text().notNull(),
    title: text(),
    status: text().$type().notNull(),
    output: text(),
    error: text(),
    recovery: text({ mode: "json" }).$type().notNull(),
    ...Timestamps
  },
  (table) => [
    index("job_session_idx").on(table.session_id),
    index("job_child_session_idx").on(table.child_session_id),
    index("job_id_idx").on(table.id)
  ]
);

export { JobTable };
