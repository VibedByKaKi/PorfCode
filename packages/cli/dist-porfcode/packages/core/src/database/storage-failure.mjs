import * as StorageFailure from "./storage-failure.mjs";
import { resultCode } from './sqlite.node.mjs';
import { EffectDrizzleQueryError } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/effect-core/errors.mjs';
import { isSqlError } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/sql/SqlError.mjs';
import { isInterruptReason, isFailReason, isCause } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';

const messages = /* @__PURE__ */ new Map([
  [5, "Storage is in use by another process"],
  // SQLITE_BUSY
  [6, "Storage is in use by another process"],
  // SQLITE_LOCKED
  [8, "Storage is read-only"],
  // SQLITE_READONLY
  [10, "Storage couldn't be read or written"],
  // SQLITE_IOERR
  [11, "Storage is damaged"],
  // SQLITE_CORRUPT
  [13, "Storage is full"],
  // SQLITE_FULL
  [14, "Storage couldn't be opened"],
  // SQLITE_CANTOPEN
  [26, "Storage is damaged"]
  // SQLITE_NOTADB
]);
function message(cause) {
  return sqlErrors(cause).map(fromSqlError).find((found) => found !== void 0);
}
function fromSqlError(error) {
  const code = resultCode(error.reason.cause);
  return code === void 0 ? void 0 : messages.get(code & 255);
}
function sqlErrors(cause) {
  return cause.reasons.flatMap((reason) => {
    if (isInterruptReason(reason)) return [];
    const error = isFailReason(reason) ? reason.error : reason.defect;
    if (isSqlError(error)) return [error];
    if (error instanceof EffectDrizzleQueryError && isCause(error.cause)) return sqlErrors(error.cause);
    return [];
  });
}

export { fromSqlError, message };
