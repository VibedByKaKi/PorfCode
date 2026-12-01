import { or, ne, isNull, isNotNull } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/conditions.mjs';
import { absoluteArrayColumn, absoluteColumn } from '../database/path.mjs';
import { Timestamps } from '../database/schema.sql.mjs';
import './schema.mjs';
import { sqliteTable } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sqlite-core/table.mjs';
import { integer } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sqlite-core/columns/integer.mjs';
import { text } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sqlite-core/columns/text.mjs';
import { primaryKey } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sqlite-core/primary-keys.mjs';

const ProjectTable = sqliteTable("project", {
  id: text().$type().primaryKey(),
  worktree: absoluteColumn().notNull(),
  vcs: text().$type(),
  name: text(),
  icon_url: text(),
  icon_url_override: text(),
  icon_color: text(),
  ...Timestamps,
  time_initialized: integer(),
  time_active: integer().notNull().default(0).$defaultFn(() => Date.now()),
  time_archived: integer(),
  sandboxes: absoluteArrayColumn().notNull(),
  commands: text({ mode: "json" }).$type()
});
sqliteTable(
  "project_directory",
  {
    project_id: text().$type().notNull().references(() => ProjectTable.id, { onDelete: "cascade" }),
    directory: absoluteColumn().notNull(),
    type: text().$type(),
    strategy: text(),
    time_created: integer().notNull().$default(() => Date.now())
  },
  (table) => [primaryKey({ columns: [table.project_id, table.directory] })]
);
function upsertProject(db, project) {
  const vcs = project.vcs?.type;
  return db.insert(ProjectTable).values({ id: project.id, worktree: project.canonical, vcs, sandboxes: [] }).onConflictDoUpdate({
    target: ProjectTable.id,
    set: { vcs: vcs ?? null },
    setWhere: vcs ? or(isNull(ProjectTable.vcs), ne(ProjectTable.vcs, vcs)) : isNotNull(ProjectTable.vcs)
  }).run();
}

export { ProjectTable, upsertProject };
