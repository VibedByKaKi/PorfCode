import { Timestamps } from '../database/schema.sql.mjs';
import { sqliteTable } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sqlite-core/table.mjs';
import { text } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sqlite-core/columns/text.mjs';

const KVTable = sqliteTable("kv", {
  key: text().primaryKey(),
  value: text({ mode: "json" }).$type().notNull(),
  ...Timestamps
});

export { KVTable };
