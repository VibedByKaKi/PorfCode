import * as DatabaseBatch from "./batch.mjs";
import { getTableColumns } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/utils.mjs';

const MaxBoundParameters = 100;
const batches = (items, perItem, fixed = 0) => {
  const size = Math.max(1, Math.floor((MaxBoundParameters - fixed) / perItem));
  return Array.from(
    { length: Math.ceil(items.length / size) },
    (_, index) => items.slice(index * size, (index + 1) * size)
  );
};
const insertBatches = (table, rows, fixed = 0) => batches(rows, Object.keys(getTableColumns(table)).length, fixed);

export { MaxBoundParameters, batches, insertBatches };
