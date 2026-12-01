import { sqliteTable } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sqlite-core/table.mjs';
import { uniqueIndex } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sqlite-core/indexes.mjs';
import { integer } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sqlite-core/columns/integer.mjs';
import { text } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sqlite-core/columns/text.mjs';

const MachineTable = sqliteTable(
  "machine",
  {
    id: text().$type().primaryKey(),
    /** The machine's public key, base64url, once it has joined. Null until then. */
    key: text(),
    time_created: integer().notNull()
  },
  (table) => [uniqueIndex("machine_key_idx").on(table.key)]
);

export { MachineTable };
