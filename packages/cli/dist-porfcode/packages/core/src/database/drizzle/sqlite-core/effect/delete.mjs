import { applyEffectWrapper } from '../../../../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/effect-core/query-effect.mjs';
import { entityKind } from '../../../../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/entity.mjs';
import { SelectionProxyHandler } from '../../../../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/selection-proxy.mjs';
import { getTableColumnsRuntime, orderSelectedFields } from '../../internal/drizzle-utils.mjs';

class SQLiteEffectDeleteBase {
  constructor(table, effectSession, effectDialect) {
    this.table = table;
    this.effectSession = effectSession;
    this.effectDialect = effectDialect;
    this.config = { table };
  }
  static [entityKind] = "SQLiteEffectDelete";
  /** @internal */
  config;
  where(where) {
    this.config.where = where;
    return this;
  }
  orderBy(...columns) {
    if (typeof columns[0] === "function") {
      const orderBy = columns[0](
        new Proxy(
          getTableColumnsRuntime(this.config.table),
          new SelectionProxyHandler({ sqlAliasedBehavior: "alias", sqlBehavior: "sql" })
        )
      );
      this.config.orderBy = Array.isArray(orderBy) ? orderBy : [orderBy];
      return this;
    }
    this.config.orderBy = columns;
    return this;
  }
  limit(limit) {
    this.config.limit = limit;
    return this;
  }
  returning(fields = getTableColumnsRuntime(this.table)) {
    this.config.returning = orderSelectedFields(fields);
    return this;
  }
  /** @internal */
  getSQL() {
    return this.effectDialect.buildDeleteQuery(this.config);
  }
  toSQL() {
    return this.effectDialect.sqlToQuery(this.getSQL());
  }
  /** @internal */
  _prepare() {
    return this.effectSession.prepareQuery(
      this.effectDialect.sqlToQuery(this.getSQL()),
      this.config.returning,
      this.config.returning ? "all" : "run"
    );
  }
  prepare() {
    return this._prepare();
  }
  run = (placeholderValues) => {
    return this._prepare().run(placeholderValues);
  };
  all = (placeholderValues) => {
    return this._prepare().all(placeholderValues);
  };
  get = (placeholderValues) => {
    return this._prepare().get(placeholderValues);
  };
  values = (placeholderValues) => {
    return this._prepare().values(placeholderValues);
  };
  execute = (placeholderValues) => {
    return this._prepare().execute(placeholderValues);
  };
  $dynamic() {
    return this;
  }
}
applyEffectWrapper(SQLiteEffectDeleteBase);

export { SQLiteEffectDeleteBase };
