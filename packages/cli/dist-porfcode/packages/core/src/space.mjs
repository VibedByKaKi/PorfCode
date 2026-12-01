import * as SpaceRows from "./space.mjs";
import { sql } from '../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/sql.mjs';
import { and, eq, isNull, lte, isNotNull } from '../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/conditions.mjs';
import { asc } from '../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/select.mjs';
import { count, max } from '../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/functions/aggregate.mjs';
import { SpaceTable } from './space/sql.mjs';
import { andThen, orDie, flatMap, succeed, die, as, gen, forEach, map } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const Meta = "";
const floorKey = (space) => `floor:${space}`;
const next = (space) => sql`(SELECT coalesce(max(${SpaceTable.revision}), 0) + 1 FROM ${SpaceTable} WHERE ${SpaceTable.space} = ${space})`;
const set = (db, space, key, value) => db.insert(SpaceTable).values({ space, key, value, revision: next(space) }).onConflictDoUpdate({
  target: [SpaceTable.space, SpaceTable.key],
  set: { value, revision: sql`excluded.${sql.identifier("revision")}` }
}).returning({ revision: SpaceTable.revision }).get().pipe(
  orDie,
  flatMap((row) => row ? succeed(row.revision) : die(new Error("Upsert returned no row")))
);
const remove = (db, space, key) => db.update(SpaceTable).set({ value: null, revision: next(space) }).where(and(eq(SpaceTable.space, space), eq(SpaceTable.key, key), isNotNull(SpaceTable.value))).returning({ revision: SpaceTable.revision }).get().pipe(
  orDie,
  map((row) => row?.revision)
);
const write = (db, changes) => db.transaction(
  (tx) => gen(function* () {
    const written = yield* forEach(
      changes,
      (change) => change.value === null ? remove(tx, change.space, change.key).pipe(
        map(
          (revision) => revision === void 0 ? [] : [{ space: change.space, key: change.key, value: null, revision }]
        )
      ) : set(tx, change.space, change.key, change.value).pipe(
        map((revision) => [{ space: change.space, key: change.key, value: change.value, revision }])
      )
    ).pipe(map((rows) => rows.flat()));
    const last = new Map(written.map((row) => [row.space, row.revision]));
    const heads = yield* forEach(new Set(changes.map((change) => change.space)), (space) => {
      const revision = last.get(space);
      if (revision !== void 0) return succeed({ space, revision });
      return head(tx, space).pipe(map((revision2) => ({ space, revision: revision2 })));
    });
    return { written, heads };
  })
).pipe(orDie);
const TombstoneLimit = 1e4;
const purge = (db, space, limit = TombstoneLimit) => db.transaction(
  (tx) => gen(function* () {
    const tombstones = and(eq(SpaceTable.space, space), isNull(SpaceTable.value));
    const stored = (yield* tx.select({ count: count() }).from(SpaceTable).where(tombstones).get())?.count ?? 0;
    if (stored <= limit) return;
    const purged = yield* tx.select({ revision: SpaceTable.revision }).from(SpaceTable).where(tombstones).orderBy(asc(SpaceTable.revision)).limit(1).offset(stored - limit - 1).get();
    if (!purged) return yield* die(new Error("Space tombstones changed inside their transaction"));
    yield* tx.delete(SpaceTable).where(and(tombstones, lte(SpaceTable.revision, purged.revision))).run();
    yield* tx.insert(SpaceTable).values({ space: Meta, key: floorKey(space), value: String(purged.revision), revision: 0 }).onConflictDoUpdate({ target: [SpaceTable.space, SpaceTable.key], set: { value: String(purged.revision) } }).run();
  })
).pipe(orDie);
const head = (db, space) => db.select({ revision: max(SpaceTable.revision) }).from(SpaceTable).where(eq(SpaceTable.space, space)).get().pipe(
  orDie,
  map((row) => row?.revision ?? 0)
);
const read = (db, space, from, limit) => {
  const continued = from.type === "delta" ? sql`head >= ${from.since} AND coalesce((
          SELECT CAST("value" AS INTEGER) FROM "space" WHERE "space" = ${Meta} AND "key" = ${floorKey(space)}
        ), 0) <= ${from.since}` : from.until === void 0 ? sql`0` : sql`head >= ${from.until}`;
  const live = (since, until) => sql`
    SELECT "key", "value", "revision" FROM "space"
    WHERE "space" = ${space} AND "value" IS NOT NULL AND "revision" > ${since} AND "revision" <= ${until}
    ORDER BY "revision" LIMIT ${limit}`;
  const delta = sql`
    SELECT "key", "value", "revision" FROM "space"
    WHERE "space" = ${space} AND "revision" > (SELECT CASE WHEN continued THEN ${from.since} ELSE head END FROM meta)
    ORDER BY "revision" LIMIT ${limit}`;
  const rows = from.type === "snapshot" ? live(
    sql`(SELECT CASE WHEN continued THEN ${from.since} ELSE 0 END FROM meta)`,
    sql`(SELECT CASE WHEN continued THEN ${from.until ?? 0} ELSE head END FROM meta)`
  ) : from.snapshot ? sql`SELECT * FROM (${delta}) UNION ALL SELECT * FROM (${live(sql`0`, sql`(SELECT CASE WHEN continued THEN 0 ELSE head END FROM meta)`)})` : delta;
  return db.all(
    sql`
        WITH meta AS MATERIALIZED (
          SELECT head, ${continued} AS continued
          FROM (SELECT coalesce((SELECT max("revision") FROM "space" WHERE "space" = ${space}), 0) AS head)
        )
        SELECT meta.head, meta.continued, page."key", page."value", page."revision"
        FROM meta LEFT JOIN (${rows}) AS page
        ORDER BY page."revision"`
  ).pipe(
    orDie,
    map((result) => ({
      head: result[0]?.head ?? 0,
      continued: result[0]?.continued === 1,
      rows: result.flatMap(
        (row) => row.key === null || row.revision === null ? [] : [{ key: row.key, value: row.value, revision: row.revision }]
      )
    }))
  );
};
const epoch = (db) => db.insert(SpaceTable).values({ space: Meta, key: "epoch", value: crypto.randomUUID(), revision: 0 }).onConflictDoNothing().run().pipe(
  andThen(
    db.select({ value: SpaceTable.value }).from(SpaceTable).where(and(eq(SpaceTable.space, Meta), eq(SpaceTable.key, "epoch"))).get()
  ),
  orDie,
  flatMap(
    (row) => typeof row?.value === "string" ? succeed(row.value) : die(new Error("Space epoch is missing"))
  )
);
const resetEpoch = (db) => {
  const value = crypto.randomUUID();
  return db.insert(SpaceTable).values({ space: Meta, key: "epoch", value, revision: 0 }).onConflictDoUpdate({ target: [SpaceTable.space, SpaceTable.key], set: { value } }).run().pipe(orDie, as(value));
};

export { TombstoneLimit, epoch, head, purge, read, remove, resetEpoch, set, write };
