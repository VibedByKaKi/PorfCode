import * as LeaderLease from "./lease.mjs";
import { sql } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/sql.mjs';
import { and, eq } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/conditions.mjs';
import { Service } from '../database/database.mjs';
import { KVTable } from './sql.mjs';
import { gen, ignore, orDie, map } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const make = (options) => gen(function* () {
  const db = (yield* Service).db;
  return {
    claim: (now) => {
      const value = { owner: options.owner, until: now + options.ttl };
      return db.insert(KVTable).values({ key: options.key, value, time_created: now, time_updated: now }).onConflictDoUpdate({
        target: KVTable.key,
        set: { value, time_updated: now },
        where: sql`json_extract(${KVTable.value}, '$.owner') = ${options.owner} or json_extract(${KVTable.value}, '$.until') <= ${now}`
      }).returning({ key: KVTable.key }).get().pipe(
        orDie,
        map((row) => row !== void 0)
      );
    },
    release: db.delete(KVTable).where(and(eq(KVTable.key, options.key), sql`json_extract(${KVTable.value}, '$.owner') = ${options.owner}`)).run().pipe(ignore)
  };
});

export { make };
