import { sql } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/sql.mjs';
import { Timestamps } from '../database/schema.sql.mjs';
import { sqliteTable } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sqlite-core/table.mjs';
import { index } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sqlite-core/indexes.mjs';
import { integer } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sqlite-core/columns/integer.mjs';
import { text } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sqlite-core/columns/text.mjs';

const AutomationTable = sqliteTable(
  "automation",
  {
    id: text().$type().primaryKey(),
    project_id: text().$type().notNull(),
    /** The Session that created it. No foreign key: deleting that Session keeps the automation. */
    session_id: text().$type(),
    /** Where it runs, recorded at creation. */
    directory: text().notNull(),
    name: text().notNull(),
    trigger: text({ mode: "json" }).$type().notNull(),
    tz: text().notNull(),
    action: text({ mode: "json" }).$type().notNull(),
    status: text().$type().notNull().default("active"),
    next_due_at: integer(),
    expires_at: integer(),
    run_count: integer().notNull().default(0),
    failures: integer().notNull().default(0),
    last_run_at: integer(),
    last_message_id: text().$type(),
    last_outcome: text().$type(),
    last_output: text(),
    /** The loop leaves a due row alone until then, e.g. while its location has automations turned off. */
    retry_at: integer(),
    /** Code action state persisted across runs. */
    state: text({ mode: "json" }).$type(),
    /** The authorizing agent and resume point. No cursor before the first open; null means no replay. */
    event_position: text({ mode: "json" }).$type(),
    ...Timestamps
  },
  (table) => [
    index("automation_project_idx").on(table.project_id),
    index("automation_session_idx").on(table.session_id),
    // Active watches have no due time; both they and timers belong in the scheduler's index.
    index("automation_active_idx").on(table.next_due_at).where(sql`${table.status} = 'active'`)
  ]
);

export { AutomationTable };
