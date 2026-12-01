import { Timestamps } from '../database/schema.sql.mjs';
import { ProjectTable } from '../project/sql.mjs';
import { sqliteTable } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sqlite-core/table.mjs';
import { uniqueIndex } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sqlite-core/indexes.mjs';
import { text } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sqlite-core/columns/text.mjs';

const PermissionTable = sqliteTable(
  "permission",
  {
    id: text().$type().primaryKey(),
    project_id: text().$type().notNull().references(() => ProjectTable.id, { onDelete: "cascade" }),
    action: text().notNull(),
    resource: text().notNull(),
    ...Timestamps
  },
  (table) => [uniqueIndex("permission_project_action_resource_idx").on(table.project_id, table.action, table.resource)]
);

export { PermissionTable };
