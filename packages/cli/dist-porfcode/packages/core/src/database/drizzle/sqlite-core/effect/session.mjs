import { fail } from '../../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';
import { gen, suspend, flatMap, mapError, succeed, try as try_ } from '../../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { EffectDrizzleQueryError, EffectTransactionRollbackError } from '../../../../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/effect-core/errors.mjs';
import { entityKind } from '../../../../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/entity.mjs';
import { fillPlaceholders } from '../../../../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/sql.mjs';
import { mapResultRow } from '../../internal/drizzle-utils.mjs';
import { SQLiteEffectDatabase } from './db.mjs';

class SQLiteEffectPreparedQuery {
  constructor(executor, query, logger, fields, executeMethod) {
    this.executor = executor;
    this.query = query;
    this.logger = logger;
    this.fields = fields;
    this.effectExecuteMethod = executeMethod;
  }
  static [entityKind] = "SQLiteEffectPreparedQuery";
  /** @internal */
  joinsNotNullableMap;
  effectExecuteMethod;
  run(placeholderValues) {
    return this.executeQuery(placeholderValues, "run");
  }
  all(placeholderValues) {
    if (!this.fields) {
      return this.executeQuery(placeholderValues, "all");
    }
    return this.executeQuery(
      placeholderValues,
      "values",
      (rows) => this.mapAllResult(rows)
    );
  }
  get(placeholderValues) {
    if (!this.fields) {
      return this.executeQuery(placeholderValues, "get");
    }
    return this.executeQuery(
      placeholderValues,
      "values",
      (rows) => this.mapGetResult(rows)
    );
  }
  values(placeholderValues) {
    return this.executeQuery(placeholderValues, "values");
  }
  execute(placeholderValues) {
    return this[this.effectExecuteMethod](placeholderValues);
  }
  mapRunResult(result, _isFromBatch) {
    return result;
  }
  mapAllResult(rows, isFromBatch) {
    if (isFromBatch) {
      rows = Array.isArray(rows) ? rows : [];
    }
    if (!this.fields) {
      return rows;
    }
    return rows.map((row) => mapResultRow(this.fields, row, this.joinsNotNullableMap));
  }
  mapGetResult(rows, isFromBatch) {
    if (isFromBatch) {
      rows = Array.isArray(rows) ? rows : [];
    }
    if (!this.fields) {
      return Array.isArray(rows) ? rows[0] : rows;
    }
    const row = Array.isArray(rows) ? rows[0] : rows;
    if (!row) return void 0;
    return mapResultRow(this.fields, row, this.joinsNotNullableMap);
  }
  executeQuery(placeholderValues, executeMethod, mapResult) {
    return gen({ self: this }, function* () {
      const params = fillPlaceholders(this.query.params, placeholderValues ?? {});
      yield* this.logger.logQuery(this.query.sql, params);
      return yield* suspend(
        () => this.executor(params, executeMethod)
      ).pipe(
        flatMap((result) => this.mapQueryResult(result, mapResult)),
        mapError(
          (e) => new EffectDrizzleQueryError({
            query: this.query.sql,
            params: params.map(() => "[redacted]"),
            cause: fail(e)
          })
        )
      );
    });
  }
  mapQueryResult(result, mapResult) {
    if (!mapResult) return succeed(result);
    return try_({
      try: () => mapResult(result),
      catch: (cause) => cause
    });
  }
  getQuery() {
    return this.query;
  }
  mapResult(response, isFromBatch) {
    switch (this.effectExecuteMethod) {
      case "run": {
        return this.mapRunResult(response, isFromBatch);
      }
      case "all": {
        return this.mapAllResult(response, isFromBatch);
      }
      case "get": {
        return this.mapGetResult(response, isFromBatch);
      }
    }
  }
}
class SQLiteEffectSession {
  constructor(dialect) {
    this.dialect = dialect;
  }
  static [entityKind] = "SQLiteEffectSession";
  run(query) {
    return this.prepareQuery(
      this.dialect.sqlToQuery(query),
      void 0,
      "run"
    ).run();
  }
  all(query) {
    return this.prepareQuery(
      this.dialect.sqlToQuery(query),
      void 0,
      "all"
    ).all();
  }
  get(query) {
    return this.prepareQuery(
      this.dialect.sqlToQuery(query),
      void 0,
      "get"
    ).get();
  }
  values(query) {
    return this.prepareQuery(
      this.dialect.sqlToQuery(query),
      void 0,
      "all"
    ).values();
  }
}
class SQLiteEffectTransaction extends SQLiteEffectDatabase {
  static [entityKind] = "SQLiteEffectTransaction";
  rollback() {
    return new EffectTransactionRollbackError();
  }
}

export { SQLiteEffectPreparedQuery, SQLiteEffectSession, SQLiteEffectTransaction };
