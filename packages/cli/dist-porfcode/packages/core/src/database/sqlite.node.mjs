import { orDie } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { layer } from '../../../../node_modules/.bun/@effect_sql-sqlite-node@4.1.0_2155bb14b3e64f80/node_modules/@effect/sql-sqlite-node/dist/SqliteClient.mjs';
import { decodeUnknownOption, Struct, Number, Literal } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { map, getOrUndefined } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const sqliteLayer = (config) => orDie(layer(config));
const decodeDriverError = decodeUnknownOption(
  Struct({ code: Literal("ERR_SQLITE_ERROR"), errcode: Number })
);
const resultCode = (cause) => decodeDriverError(cause).pipe(
  map((error) => error.errcode),
  getOrUndefined
);

export { resultCode, sqliteLayer };
