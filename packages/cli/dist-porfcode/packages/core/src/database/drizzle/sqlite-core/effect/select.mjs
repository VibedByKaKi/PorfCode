import { applyEffectWrapper } from '../../../../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/effect-core/query-effect.mjs';
import { entityKind, is } from '../../../../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/entity.mjs';
import { SQL } from '../../../../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/sql.mjs';
import { SQLiteSelectBase } from '../../../../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sqlite-core/query-builders/select.mjs';
import { SQLiteViewBase } from '../../../../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sqlite-core/view-base.mjs';
import { Subquery } from '../../../../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/subquery.mjs';
import { getTableColumns } from '../../../../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/utils.mjs';
import { getViewSelectedFieldsRuntime, orderSelectedFields } from '../../internal/drizzle-utils.mjs';

class SQLiteEffectSelectBuilder {
  static [entityKind] = "SQLiteEffectSelectBuilder";
  fields;
  session;
  dialect;
  distinct;
  constructor(config) {
    this.fields = config.fields;
    this.session = config.session;
    this.dialect = config.dialect;
    this.distinct = config.distinct;
  }
  from(source) {
    const isPartialSelect = !!this.fields;
    let fields;
    if (this.fields) {
      fields = this.fields;
    } else if (is(source, Subquery)) {
      fields = Object.fromEntries(
        Object.keys(source._.selectedFields).map((key) => [
          key,
          source[key]
        ])
      );
    } else if (is(source, SQLiteViewBase)) {
      fields = getViewSelectedFieldsRuntime(source).selectedFields;
    } else if (is(source, SQL)) {
      fields = {};
    } else {
      fields = getTableColumns(source);
    }
    return new SQLiteEffectSelectBase({
      table: source,
      fields,
      isPartialSelect,
      session: this.session,
      dialect: this.dialect,
      withList: void 0,
      distinct: this.distinct
    });
  }
}
class SQLiteEffectSelectBase extends SQLiteSelectBase {
  static [entityKind] = "SQLiteEffectSelect";
  get effectConfig() {
    return this.config;
  }
  /** @internal */
  getSQL() {
    return this.dialect.buildSelectQuery(this.effectConfig);
  }
  /** @internal */
  _prepare() {
    if (!this.session) {
      throw new Error("Cannot execute a query on a query builder. Please use a database instance instead.");
    }
    const session = this.session;
    const query = session.prepareQuery(
      this.dialect.sqlToQuery(this.getSQL()),
      orderSelectedFields(this.effectConfig.fields),
      "all"
    );
    query.joinsNotNullableMap = this.joinsNotNullableMap;
    return query;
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
}
applyEffectWrapper(SQLiteEffectSelectBase);

export { SQLiteEffectSelectBase, SQLiteEffectSelectBuilder };
