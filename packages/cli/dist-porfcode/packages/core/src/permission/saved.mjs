import * as PermissionSaved from "./saved.mjs";
import { eq } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/conditions.mjs';
import { isSqlError } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/sql/SqlError.mjs';
import { node as node$1, Service as Service$1 } from '../database/database.mjs';
import { makeGlobalNode } from '../../../util/src/effect/app-node.mjs';
import { PermissionTable } from './sql.mjs';
import { ID as ID$1 } from '../../../schema/src/permission-saved.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fnUntraced, orDie, fn, catchIf, catchTag, die } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Service as Service$2 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { makeUnsafe } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/DateTime.mjs';
import { TaggedError, String } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { isCause, squash } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';

const ID = ID$1;
class NotFoundError extends TaggedError()("PermissionSaved.NotFoundError", {
  id: ID
}) {
}
class ConflictError extends TaggedError()("PermissionSaved.ConflictError", {
  id: ID,
  action: String,
  resource: String
}) {
}
class Service extends Service$2()("@opencode/PermissionSaved") {
}
const layer = effect(
  Service,
  gen(function* () {
    const db = (yield* Service$1).db;
    const list = fnUntraced(function* (input) {
      const rows = yield* db.select().from(PermissionTable).where(input?.projectID ? eq(PermissionTable.project_id, input.projectID) : void 0).all().pipe(orDie);
      return rows.map(info);
    });
    const add = fn("PermissionSaved.add")(function* (input) {
      if (!input.resources.length) return;
      yield* db.insert(PermissionTable).values(
        input.resources.map((resource) => ({
          id: ID.create(),
          project_id: input.projectID,
          action: input.action,
          resource
        }))
      ).onConflictDoNothing().run().pipe(orDie);
    });
    const update = fn("PermissionSaved.update")(function* (input) {
      const current = yield* db.select().from(PermissionTable).where(eq(PermissionTable.id, input.id)).get().pipe(orDie);
      if (!current) return yield* new NotFoundError({ id: input.id });
      const action = input.action ?? current.action;
      const resource = input.resource ?? current.resource;
      const updated = yield* db.update(PermissionTable).set({ action, resource }).where(eq(PermissionTable.id, input.id)).returning().get().pipe(
        catchIf(isUniqueViolation, () => new ConflictError({ id: input.id, action, resource })),
        catchTag("EffectDrizzleQueryError", (error) => die(error))
      );
      if (!updated) return yield* new NotFoundError({ id: input.id });
      return info(updated);
    });
    const remove = fn("PermissionSaved.remove")(function* (id) {
      yield* db.delete(PermissionTable).where(eq(PermissionTable.id, id)).run().pipe(orDie);
    });
    return Service.of({ list, add, update, remove });
  })
);
const isUniqueViolation = (error) => {
  const sql = isCause(error.cause) ? squash(error.cause) : error.cause;
  if (!isSqlError(sql)) return false;
  return sql.reason._tag === "UniqueViolation" || sql.reason.cause instanceof Error && sql.reason.cause.message.includes("SQLITE_CONSTRAINT_UNIQUE");
};
const info = (row) => ({
  id: row.id,
  projectID: row.project_id,
  action: row.action,
  resource: row.resource,
  time: {
    created: makeUnsafe(row.time_created),
    updated: makeUnsafe(row.time_updated)
  }
});
const node = makeGlobalNode({ service: Service, layer, deps: [node$1] });

export { ConflictError, ID, NotFoundError, Service, node };
