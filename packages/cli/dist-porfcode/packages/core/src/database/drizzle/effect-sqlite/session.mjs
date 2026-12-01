import { BeginTransaction } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/sql/SqlClient.mjs';
import { entityKind } from '../../../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/entity.mjs';
import { SQLiteEffectSession, SQLiteEffectPreparedQuery, SQLiteEffectTransaction } from '../sqlite-core/effect/session.mjs';
import { withTracerEnabled, map, provideService, suspend } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

function managesTransactionsNatively(client) {
  return client.transactionStatements === false;
}
class EffectSQLiteSession extends SQLiteEffectSession {
  constructor(client, dialect, options) {
    super(dialect);
    this.client = client;
    this.options = options;
  }
  static [entityKind] = "EffectSQLiteSession";
  prepareQuery(query, fields, executeMethod) {
    return new SQLiteEffectPreparedQuery(
      (params, method) => this.execute(query, params, method),
      query,
      this.options.logger,
      fields,
      executeMethod
    );
  }
  execute(query, params, method) {
    const statement = this.client.unsafe(query.sql, params);
    if (method === "values") return statement.values.pipe(withTracerEnabled(false));
    if (method === "get")
      return statement.withoutTransform.pipe(
        map((rows) => rows[0]),
        withTracerEnabled(false)
      );
    return statement.withoutTransform.pipe(withTracerEnabled(false));
  }
  // The client's own withTransaction serializes sibling savepoints on the transaction's connection, waits for that
  // connection interruptibly, and skips a rollback once SQLite has already rolled the transaction back itself. Its
  // default BEGIN is the client's: BEGIN IMMEDIATE, so a writer never fails with SQLITE_BUSY_SNAPSHOT on upgrade.
  transaction(transaction, config) {
    const body = suspend(() => transaction(new EffectSQLiteTransaction(this.dialect, this)));
    if (config?.behavior === void 0 || managesTransactionsNatively(this.client)) {
      return this.client.withTransaction(body);
    }
    return this.client.withTransaction(provideService(body, BeginTransaction, void 0)).pipe(provideService(BeginTransaction, `BEGIN ${config.behavior.toUpperCase()}`));
  }
}
class EffectSQLiteTransaction extends SQLiteEffectTransaction {
  static [entityKind] = "EffectSQLiteTransaction";
}

export { EffectSQLiteSession, EffectSQLiteTransaction, managesTransactionsNatively };
