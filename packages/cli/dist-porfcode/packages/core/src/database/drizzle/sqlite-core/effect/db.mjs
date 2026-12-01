import { entityKind } from '../../../../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/entity.mjs';
import { sql } from '../../../../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/sql.mjs';
import { SQLiteEffectDeleteBase } from './delete.mjs';
import { SQLiteEffectInsertBuilder } from './insert.mjs';
import { SQLiteEffectRaw } from './raw.mjs';
import { SQLiteEffectSelectBuilder } from './select.mjs';
import { SQLiteEffectUpdateBuilder } from './update.mjs';

class SQLiteEffectDatabase {
  constructor(dialect, session) {
    this.dialect = dialect;
    this.session = session;
    this._ = {
      session
    };
  }
  static [entityKind] = "SQLiteEffectDatabase";
  select(fields) {
    return new SQLiteEffectSelectBuilder({ fields: fields ?? void 0, session: this.session, dialect: this.dialect });
  }
  selectDistinct(fields) {
    return new SQLiteEffectSelectBuilder({
      fields: fields ?? void 0,
      session: this.session,
      dialect: this.dialect,
      distinct: true
    });
  }
  update(table) {
    return new SQLiteEffectUpdateBuilder(table, this.session, this.dialect);
  }
  insert(into) {
    return new SQLiteEffectInsertBuilder(into, this.session, this.dialect);
  }
  delete(from) {
    return new SQLiteEffectDeleteBase(from, this.session, this.dialect);
  }
  raw(query, action, execute) {
    const sequel = typeof query === "string" ? sql.raw(query) : query.getSQL();
    return new SQLiteEffectRaw(
      () => execute(sequel),
      () => sequel,
      action,
      this.dialect,
      (result) => result
    );
  }
  run(query) {
    return this.raw(query, "run", (sequel) => this.session.run(sequel));
  }
  all(query) {
    return this.raw(query, "all", (sequel) => this.session.all(sequel));
  }
  get(query) {
    return this.raw(query, "get", (sequel) => this.session.get(sequel));
  }
  values(query) {
    return this.raw(query, "values", (sequel) => this.session.values(sequel));
  }
  transaction = (tx, config) => this.session.transaction(tx, config);
}

export { SQLiteEffectDatabase };
