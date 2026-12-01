import { applyEffectWrapper } from '../../../../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/effect-core/query-effect.mjs';
import { entityKind } from '../../../../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/entity.mjs';

class SQLiteEffectRaw {
  constructor(execute, getSQL, action, dialect, mapBatchResult) {
    this.execute = execute;
    this.getSQL = getSQL;
    this.action = action;
    this.dialect = dialect;
    this.mapBatchResult = mapBatchResult;
  }
  static [entityKind] = "SQLiteEffectRaw";
  getQuery() {
    return { ...this.dialect.sqlToQuery(this.getSQL()), method: this.action };
  }
  mapResult(result, isFromBatch) {
    return isFromBatch ? this.mapBatchResult(result) : result;
  }
  _prepare() {
    return this;
  }
}
applyEffectWrapper(SQLiteEffectRaw);

export { SQLiteEffectRaw };
