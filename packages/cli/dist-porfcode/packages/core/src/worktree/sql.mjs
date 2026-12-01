import { absoluteColumn } from '../database/path.mjs';
import '../project/schema.mjs';
import { ProjectTable } from '../project/sql.mjs';
import { sqliteTable } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sqlite-core/table.mjs';
import { integer } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sqlite-core/columns/integer.mjs';
import { text } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sqlite-core/columns/text.mjs';
import { primaryKey } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sqlite-core/primary-keys.mjs';

const WorktreeTable = sqliteTable(
  "worktree",
  {
    project_id: text().$type().notNull().references(() => ProjectTable.id, { onDelete: "cascade" }),
    directory: absoluteColumn().notNull(),
    strategy: text().$type(),
    time_created: integer().notNull().$default(() => Date.now())
  },
  (table) => [primaryKey({ columns: [table.project_id, table.directory] })]
);

export { WorktreeTable };
