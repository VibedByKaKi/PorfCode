import * as KV from "./kv.mjs";
import { and, gt, lt, gte, eq } from '../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/conditions.mjs';
import { asc } from '../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/select.mjs';
import { node as node$1, Service as Service$1 } from './database/database.mjs';
import { makeGlobalNode } from '../../util/src/effect/app-node.mjs';
import { KVTable } from './kv/sql.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fn, orDie } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Service as Service$2 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';

class Service extends Service$2()("@opencode/KV") {
}
const scanAll = fn("KV.scanAll")(function* (kv, prefix, limit) {
  const entries = [];
  let after;
  while (true) {
    const page = yield* kv.scan({ prefix, after, limit });
    entries.push(...page.entries);
    if (page.next === void 0) return entries;
    after = page.next;
  }
});
const layer = effect(
  Service,
  gen(function* () {
    const db = (yield* Service$1).db;
    return Service.of({
      get: fn("KV.get")(function* (key) {
        return (yield* db.select({ value: KVTable.value }).from(KVTable).where(eq(KVTable.key, key)).get().pipe(orDie))?.value;
      }),
      set: fn("KV.set")(function* (key, value) {
        yield* db.insert(KVTable).values({ key, value }).onConflictDoUpdate({ target: KVTable.key, set: { value, time_updated: Date.now() } }).run().pipe(orDie);
      }),
      remove: fn("KV.remove")(function* (key) {
        yield* db.delete(KVTable).where(eq(KVTable.key, key)).run().pipe(orDie);
      }),
      scan: fn("KV.scan")(function* (options) {
        const limit = Number.isNaN(options.limit) ? 100 : Math.min(Math.max(Math.floor(options.limit ?? 100), 1), 1e3);
        const end = prefixEnd(options.prefix);
        const rows = yield* db.select({ key: KVTable.key, value: KVTable.value }).from(KVTable).where(
          and(
            options.prefix === "" ? void 0 : gte(KVTable.key, options.prefix),
            end === void 0 ? void 0 : lt(KVTable.key, end),
            options.after === void 0 ? void 0 : gt(KVTable.key, options.after)
          )
        ).orderBy(asc(KVTable.key)).limit(limit + 1).all().pipe(orDie);
        const entries = rows.slice(0, limit);
        if (rows.length <= limit) return { entries };
        return { entries, next: entries[entries.length - 1].key };
      })
    });
  })
);
function prefixEnd(prefix) {
  const points = Array.from(prefix);
  const index = points.findLastIndex((value) => value.codePointAt(0) < 1114111);
  if (index < 0) return void 0;
  return `${points.slice(0, index).join("")}${String.fromCodePoint(points[index].codePointAt(0) + 1)}`;
}
const node = makeGlobalNode({ service: Service, layer, deps: [node$1] });

export { Service, node, prefixEnd, scanAll };
