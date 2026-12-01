import { provide, fn } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { SqlClient } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/sql/SqlClient.mjs';
import { entityKind } from '../../../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/entity.mjs';
import { SQLiteDialect } from '../../../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sqlite-core/dialect.mjs';
import { SQLiteEffectDatabase } from '../sqlite-core/effect/db.mjs';
import { EffectSQLiteSession } from './session.mjs';
import { EffectLogger } from '../../../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/effect-core/logger.mjs';

class EffectSQLiteDatabase extends SQLiteEffectDatabase {
  static [entityKind] = "EffectSQLiteDatabase";
}
const DefaultServices = EffectLogger.Default;
const make = fn("SQLiteDrizzle.make")(function* () {
  const client = yield* SqlClient;
  const logger = yield* EffectLogger;
  const dialect = new SQLiteDialect();
  const session = new EffectSQLiteSession(client, dialect, { logger });
  const db = new EffectSQLiteDatabase(dialect, session);
  db.$client = client;
  return db;
});
const makeWithDefaults = () => make().pipe(provide(DefaultServices));

export { DefaultServices, EffectSQLiteDatabase, make, makeWithDefaults };
