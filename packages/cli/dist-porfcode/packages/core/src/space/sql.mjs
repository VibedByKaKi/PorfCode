import { sql } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/sql.mjs';
import { sqliteTable } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sqlite-core/table.mjs';
import { index } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sqlite-core/indexes.mjs';
import { integer } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sqlite-core/columns/integer.mjs';
import { text } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sqlite-core/columns/text.mjs';
import { primaryKey } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sqlite-core/primary-keys.mjs';

const SpaceTable = sqliteTable(
  "space",
  {
    space: text().$type().notNull(),
    key: text().$type().notNull(),
    value: text().$type(),
    revision: integer().$type().notNull()
  },
  (table) => [
    primaryKey({ columns: [table.space, table.key] }),
    index("space_revision_idx").on(table.space, table.revision),
    index("space_live_idx").on(table.space, table.revision).where(sql`${table.value} is not null`),
    // `value` makes counting and purging a space's tombstones read the index alone.
    index("space_tombstone_idx").on(table.space, table.revision, table.value).where(sql`${table.value} is null`)
  ]
);

export { SpaceTable };
