import { Column, getColumnTable } from '../../../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/column.mjs';
import { is } from '../../../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/entity.mjs';
import { SQL, Param } from '../../../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/sql.mjs';
import { SQLiteViewBase } from '../../../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sqlite-core/view-base.mjs';
import { Subquery } from '../../../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/subquery.mjs';
import { getTableName, Table } from '../../../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/table.mjs';
import { ViewBaseConfig } from '../../../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/view-common.mjs';

const TableSymbol = Table.Symbol;
function getTableColumnsRuntime(table) {
  return table[TableSymbol.Columns];
}
function getViewSelectedFieldsRuntime(view) {
  return view[ViewBaseConfig];
}
function orderSelectedFields(fields, pathPrefix) {
  return Object.entries(fields).flatMap(([name, field]) => {
    const path = pathPrefix ? [...pathPrefix, name] : [name];
    if (is(field, Column)) return [{ path, field, fieldType: "Column", column: field }];
    if (is(field, SQL)) return [{ path, field, fieldType: "SQL" }];
    if (is(field, SQL.Aliased)) return [{ path, field, fieldType: "SQL.Aliased" }];
    if (is(field, Subquery)) return [{ path, field, fieldType: "Subquery" }];
    if (is(field, Table)) return orderSelectedFields(getTableColumnsRuntime(field), path);
    return orderSelectedFields(field, path);
  });
}
function mapUpdateSet(table, values) {
  const entries = Object.entries(values).filter(([, value]) => value !== void 0);
  if (entries.length === 0) throw new Error("No values to set");
  return Object.fromEntries(
    entries.map(([key, value]) => [
      key,
      is(value, SQL) || is(value, Column) ? value : new Param(value, getTableColumnsRuntime(table)[key])
    ])
  );
}
function mapResultRow(columns, row, joinsNotNullableMap) {
  const nullifyMap = {};
  const result = {};
  columns.forEach((column, columnIndex) => {
    const decoder = is(column.field, Column) ? column.field : is(column.field, SQL) ? column.field.decoder : is(column.field, Subquery) ? column.field._.sql.decoder : column.field.sql.decoder;
    const rawValue = row[columnIndex];
    const value = rawValue === null ? null : decoder.mapFromDriverValue(rawValue);
    const objectName = column.path[0];
    let node = result;
    column.path.forEach((pathChunk, pathChunkIndex) => {
      if (pathChunkIndex === column.path.length - 1) {
        node[pathChunk] = value;
        return;
      }
      node[pathChunk] = node[pathChunk] ?? {};
      node = node[pathChunk];
    });
    if (joinsNotNullableMap && is(column.field, Column) && column.path.length === 2 && objectName) {
      const tableName = getTableName(getColumnTable(column.field));
      nullifyMap[objectName] = !(objectName in nullifyMap) && value === null ? tableName : typeof nullifyMap[objectName] === "string" && nullifyMap[objectName] !== tableName ? false : nullifyMap[objectName];
    }
  });
  Object.entries(nullifyMap).forEach(([objectName, tableName]) => {
    if (typeof tableName === "string" && !joinsNotNullableMap?.[tableName]) result[objectName] = null;
  });
  return result;
}
function getTableLikeName(table) {
  if (is(table, Subquery)) return table._.alias;
  if (is(table, SQLiteViewBase)) return getViewSelectedFieldsRuntime(table).name;
  if (is(table, SQL)) return void 0;
  return table[table[TableSymbol.IsAlias] ? TableSymbol.Name : TableSymbol.BaseName];
}

export { getTableColumnsRuntime, getTableLikeName, getViewSelectedFieldsRuntime, mapResultRow, mapUpdateSet, orderSelectedFields };
