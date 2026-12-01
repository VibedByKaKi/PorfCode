import '../../../schema/src/workspace.mjs';
import { sqliteTable } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sqlite-core/table.mjs';
import { integer } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sqlite-core/columns/integer.mjs';
import { text } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sqlite-core/columns/text.mjs';

const WorkspaceTable = sqliteTable("workspace", {
  id: text().$type().primaryKey(),
  provider: text().notNull(),
  binding: text({ mode: "json" }).$type(),
  created_at: integer().notNull(),
  last_used_at: integer().notNull()
});

export { WorkspaceTable };
