import * as DatabaseMigration from "./migration.mjs";
import { sql } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/sql.mjs';
import './sqlite.node.mjs';
import './drizzle/effect-sqlite/driver.mjs';
import { managesTransactionsNatively } from './drizzle/effect-sqlite/session.mjs';
import { migrations } from './migration.gen.mjs';
import migration from './migration/20260805200742_import_legacy_credentials.mjs';
import schema from './schema.gen.mjs';
import '../../../util/src/global.mjs';
import { gen, die, logInfo, forEach, asVoid, void as void_, ensuring, orDie, tapError, logError } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

function execute(migration, tx) {
  if ("statements" in migration)
    return gen(function* () {
      for (const statement of migration.statements) yield* tx.run(statement);
    });
  return migration.up(tx);
}
function apply(db, options = { legacyCredentials: true }) {
  return gen(function* () {
    const tables = yield* db.all(
      sql`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND substr(name, 1, 1) <> '_'`
    );
    if (tables.some((table) => table.name === "session" || table.name === "session_v2"))
      return yield* applyOnly(db, migrations);
    if (tables.length > 0) return yield* die(new Error("Database is not empty and has no session table"));
    const started = Date.now();
    yield* logInfo("database schema bootstrap started", { migrations: migrations.length });
    yield* db.transaction(
      (tx) => gen(function* () {
        yield* schema.up(tx);
        if (options.legacyCredentials) yield* execute(migration, tx);
        yield* tx.run(
          sql`CREATE TABLE ${sql.identifier("migration")} (id TEXT PRIMARY KEY, time_completed INTEGER NOT NULL)`
        );
        yield* forEach(
          migrations,
          (migration) => tx.run(
            sql`INSERT INTO ${sql.identifier("migration")} (id, time_completed) VALUES (${migration.id}, ${Date.now()})`
          )
        );
      })
    );
    yield* logInfo("database schema bootstrap completed", {
      migrations: migrations.length,
      durationMs: Date.now() - started
    });
  });
}
function applyOnly(db, input) {
  return gen(function* () {
    yield* db.run(
      sql`CREATE TABLE IF NOT EXISTS ${sql.identifier("migration")} (id TEXT PRIMARY KEY, time_completed INTEGER NOT NULL)`
    );
    let completed = new Set(
      (yield* db.all(sql`SELECT id FROM ${sql.identifier("migration")}`)).map((row) => row.id)
    );
    if (completed.size === 0) {
      if (yield* db.get(sql`SELECT name FROM sqlite_master WHERE type = 'table' AND name = ${"__drizzle_migrations"}`)) {
        const named = (yield* db.all(
          sql`SELECT name FROM pragma_table_info('__drizzle_migrations')`
        )).some((column) => column.name === "name");
        if (named) {
          yield* db.run(sql`
            INSERT OR IGNORE INTO ${sql.identifier("migration")} (id, time_completed)
            SELECT name, ${Date.now()}
            FROM ${sql.identifier("__drizzle_migrations")}
            WHERE name IS NOT NULL
          `);
        }
        if (!named) {
          const entries = yield* db.all(sql`
            SELECT created_at, strftime('%Y%m%d%H%M%S', created_at / 1000, 'unixepoch') AS prefix
            FROM ${sql.identifier("__drizzle_migrations")}
            WHERE created_at IS NOT NULL
          `);
          for (const entry of entries) {
            const migration = input.find((item) => item.id.startsWith(`${entry.prefix}_`));
            if (!migration) {
              return yield* die(
                new Error(`Legacy migration timestamp ${entry.created_at} does not match any known migration`)
              );
            }
            yield* db.run(sql`
              INSERT OR IGNORE INTO ${sql.identifier("migration")} (id, time_completed)
              VALUES (${migration.id}, ${Date.now()})
            `);
          }
        }
        completed = new Set(
          (yield* db.all(sql`SELECT id FROM ${sql.identifier("migration")}`)).map((row) => row.id)
        );
      }
    }
    for (const migration of input) {
      if (completed.has(migration.id)) continue;
      const started = Date.now();
      yield* logInfo("database migration started", { migration: migration.id });
      const apply2 = db.transaction(
        (tx) => gen(function* () {
          yield* execute(migration, tx);
          yield* tx.run(
            sql`INSERT INTO ${sql.identifier("migration")} (id, time_completed) VALUES (${migration.id}, ${Date.now()})`
          );
        })
      );
      const run = migration.foreignKeys !== false ? apply2 : gen(function* () {
        const toggleForeignKeys = !(db.$client !== void 0 && managesTransactionsNatively(db.$client));
        const relaxForeignKeys = toggleForeignKeys ? db.run(sql`PRAGMA foreign_keys = OFF`) : db.run(sql`PRAGMA defer_foreign_keys = ON`);
        const restoreForeignKeys = toggleForeignKeys ? asVoid(db.run(sql`PRAGMA foreign_keys = ON`)) : void_;
        yield* relaxForeignKeys;
        yield* apply2.pipe(ensuring(restoreForeignKeys.pipe(orDie)));
      });
      yield* run.pipe(
        tapError(
          (error) => logError("database migration failed", {
            migration: migration.id,
            durationMs: Date.now() - started,
            error
          })
        )
      );
      yield* logInfo("database migration completed", {
        migration: migration.id,
        durationMs: Date.now() - started
      });
    }
  });
}

export { apply, applyOnly, execute };
