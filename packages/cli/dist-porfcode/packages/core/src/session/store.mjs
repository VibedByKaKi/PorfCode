import * as SessionStore from "./store.mjs";
import { sql } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/sql.mjs';
import { and, eq, gt, lt, notInArray, isNotNull, isNull, or } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/conditions.mjs';
import { asc, desc } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/select.mjs';
import { ID as ID$2 } from '../../../schema/src/project.mjs';
import { ID as ID$1 } from '../../../schema/src/workspace.mjs';
import { PositiveInt, AbsolutePath, RelativePath } from '../../../schema/src/schema.mjs';
import { node as node$1, Service as Service$1 } from '../database/database.mjs';
import { makeGlobalNode } from '../../../util/src/effect/app-node.mjs';
import { decodeMessageRowsWithRefs, decodeMessageRows, load } from './history.mjs';
import './error.mjs';
import '../../../schema/src/session-message.mjs';
import { ListAnchor, ID } from '../../../schema/src/session.mjs';
import { SessionMessageTable, SessionTable } from './sql.mjs';
import { fromRow } from './info.mjs';
import { overlay } from './runner/live-tool-metadata.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fnUntraced, orDie, fn, asVoid, map } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Service as Service$2 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { optional, Boolean, NullOr, Literals, String, Struct, Union } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const ListInputBase = {
  workspaceID: ID$1.pipe(optional),
  search: String.pipe(optional),
  limit: PositiveInt.pipe(optional),
  order: Literals(["asc", "desc"]).pipe(optional),
  parentID: NullOr(ID).pipe(optional),
  archived: Boolean.pipe(optional),
  anchor: ListAnchor.pipe(optional)
};
const ListDirectoryInput = Struct({
  ...ListInputBase,
  directory: AbsolutePath
});
const ListProjectInput = Struct({
  ...ListInputBase,
  project: ID$2,
  subpath: RelativePath.pipe(optional)
});
const ListAllInput = Struct(ListInputBase);
Union([ListDirectoryInput, ListProjectInput, ListAllInput]);
class Service extends Service$2()("@opencode/SessionStore") {
}
const layer = effect(
  Service,
  gen(function* () {
    const { db } = yield* Service$1;
    const messageRows = fnUntraced(function* (input) {
      const direction = input.cursor?.direction ?? "next";
      const requestedOrder = input.order ?? "desc";
      const order = direction === "previous" ? requestedOrder === "asc" ? "desc" : "asc" : requestedOrder;
      const anchor = input.cursor ? yield* db.select({ seq: SessionMessageTable.seq }).from(SessionMessageTable).where(
        and(eq(SessionMessageTable.session_id, input.sessionID), eq(SessionMessageTable.id, input.cursor.id))
      ).get().pipe(orDie) : void 0;
      if (input.cursor && !anchor) return [];
      const boundary = anchor ? order === "asc" ? gt(SessionMessageTable.seq, anchor.seq) : lt(SessionMessageTable.seq, anchor.seq) : void 0;
      const query = db.select().from(SessionMessageTable).where(
        and(
          eq(SessionMessageTable.session_id, input.sessionID),
          boundary,
          input.type === void 0 ? void 0 : eq(SessionMessageTable.type, input.type)
        )
      ).orderBy(order === "asc" ? asc(SessionMessageTable.seq) : desc(SessionMessageTable.seq));
      const rows = yield* (input.limit === void 0 ? query.all() : query.limit(input.limit).all()).pipe(orDie);
      return direction === "previous" ? rows.toReversed() : rows;
    });
    const messageRow = (messageID) => db.select().from(SessionMessageTable).where(eq(SessionMessageTable.id, messageID)).get().pipe(orDie);
    return Service.of({
      get: fnUntraced(function* (sessionID) {
        const row = yield* db.select().from(SessionTable).where(eq(SessionTable.id, sessionID)).get().pipe(orDie);
        return row ? fromRow(row) : void 0;
      }),
      list: fn("SessionStore.list")(function* (input = {}) {
        const direction = input.anchor?.direction ?? "next";
        const requestedOrder = input.order ?? "desc";
        const order = direction === "previous" ? requestedOrder === "asc" ? "desc" : "asc" : requestedOrder;
        const sortColumn = SessionTable.time_updated;
        const conditions = [];
        if ("directory" in input) conditions.push(eq(SessionTable.directory, input.directory));
        if (input.workspaceID) conditions.push(eq(SessionTable.workspace_id, input.workspaceID));
        if ("project" in input) conditions.push(eq(SessionTable.project_id, input.project));
        if ("project" in input && input.subpath !== void 0) conditions.push(eq(SessionTable.path, input.subpath));
        if (input.search) conditions.push(sql`${SessionTable.title} GLOB ${titlePattern(input.search)}`);
        if (input.parentID !== void 0)
          conditions.push(
            input.parentID === null ? isNull(SessionTable.parent_id) : eq(SessionTable.parent_id, input.parentID)
          );
        if (input.archived !== void 0)
          conditions.push(input.archived ? isNotNull(SessionTable.time_archived) : isNull(SessionTable.time_archived));
        if (input.anchor) {
          conditions.push(
            order === "asc" ? or(
              gt(sortColumn, input.anchor.time),
              and(eq(sortColumn, input.anchor.time), gt(SessionTable.id, input.anchor.id))
            ) : or(
              lt(sortColumn, input.anchor.time),
              and(eq(sortColumn, input.anchor.time), lt(SessionTable.id, input.anchor.id))
            )
          );
        }
        const query = db.select().from(SessionTable).where(conditions.length > 0 ? and(...conditions) : void 0).orderBy(
          order === "asc" ? asc(sortColumn) : desc(sortColumn),
          order === "asc" ? asc(SessionTable.id) : desc(SessionTable.id)
        );
        const rows = yield* (input.limit === void 0 ? query.all() : query.limit(input.limit).all()).pipe(
          orDie
        );
        return (direction === "previous" ? rows.toReversed() : rows).map((row) => fromRow(row));
      }),
      messages: fn("SessionStore.messages")(function* (input) {
        return (yield* decodeMessageRows(db, yield* messageRows(input))).map(
          (message) => overlay(message)
        );
      }),
      messagesWithRefs: fn("SessionStore.messagesWithRefs")(function* (input) {
        return (yield* decodeMessageRowsWithRefs(db, yield* messageRows(input))).map(
          overlay
        );
      }),
      context: fn("SessionStore.context")((sessionID) => load(db, sessionID, "latest")),
      lastAssistantAfter: fn("SessionStore.lastAssistantAfter")(function* (input) {
        let cursorSeq;
        while (true) {
          const rows = yield* db.select().from(SessionMessageTable).where(
            and(
              eq(SessionMessageTable.session_id, input.sessionID),
              eq(SessionMessageTable.type, "assistant"),
              input.afterSeq === void 0 ? void 0 : gt(SessionMessageTable.seq, input.afterSeq),
              cursorSeq === void 0 ? void 0 : lt(SessionMessageTable.seq, cursorSeq)
            )
          ).orderBy(desc(SessionMessageTable.seq)).limit(20).all().pipe(orDie);
          for (const message of yield* decodeMessageRows(db, rows)) {
            if (message.type === "assistant" && message.time.completed !== void 0 && message.error === void 0)
              return message;
          }
          if (rows.length < 20) return void 0;
          cursorSeq = rows[rows.length - 1].seq;
        }
      }),
      message: fn("SessionStore.message")(function* (messageID) {
        const row = yield* messageRow(messageID);
        if (!row) return void 0;
        const [message] = yield* decodeMessageRows(db, [row]).pipe(orDie);
        return message && { sessionID: row.session_id, message: overlay(message) };
      }),
      messageWithRefs: fn("SessionStore.messageWithRefs")(function* (messageID) {
        const row = yield* messageRow(messageID);
        if (!row) return void 0;
        const [message] = yield* decodeMessageRowsWithRefs(db, [row]).pipe(orDie);
        return message && { sessionID: row.session_id, message: overlay(message) };
      }),
      listSuspended: fn("SessionStore.listSuspended")(function* () {
        return yield* db.select({ sessionID: SessionTable.id }).from(SessionTable).where(isNotNull(SessionTable.time_suspended)).all().pipe(
          orDie,
          map((rows) => rows.map((row) => row.sessionID))
        );
      }),
      claim: fn("SessionStore.claim")(function* (sessionID) {
        yield* db.update(SessionTable).set({ time_suspended: Date.now(), time_updated: sql`${SessionTable.time_updated}` }).where(and(eq(SessionTable.id, sessionID), isNull(SessionTable.time_suspended))).run().pipe(orDie);
      }),
      release: fn("SessionStore.release")(function* (sessionID) {
        yield* db.update(SessionTable).set({ time_suspended: null, resume_attempts: 0, time_updated: sql`${SessionTable.time_updated}` }).where(eq(SessionTable.id, sessionID)).run().pipe(orDie);
      }),
      releaseOrphanedChildClaims: fn("SessionStore.releaseOrphanedChildClaims")(
        () => db.update(SessionTable).set({ time_suspended: null, resume_attempts: 0, time_updated: sql`${SessionTable.time_updated}` }).where(
          and(
            isNotNull(SessionTable.time_suspended),
            notInArray(SessionTable.parent_id, db.select({ id: SessionTable.id }).from(SessionTable))
          )
        ).run().pipe(orDie, asVoid)
      ),
      countResume: fn("SessionStore.countResume")(function* (sessionID) {
        const row = yield* db.update(SessionTable).set({
          resume_attempts: sql`${SessionTable.resume_attempts} + 1`,
          time_updated: sql`${SessionTable.time_updated}`
        }).where(eq(SessionTable.id, sessionID)).returning({ attempts: SessionTable.resume_attempts }).get().pipe(orDie);
        return row?.attempts;
      })
    });
  })
);
const node = makeGlobalNode({ service: Service, layer, deps: [node$1] });
function titlePattern(search) {
  const chars = Array.from(search, (char) => {
    if (char === "%") return "*";
    if (char === "_") return "?";
    const cases = new Set(
      [char, char.toLowerCase(), char.toUpperCase()].filter((form) => Array.from(form).length === 1)
    );
    if (cases.size > 1) return `[${[...cases].join("")}]`;
    return "*?[".includes(char) ? `[${char}]` : char;
  });
  return `*${chars.join("")}*`;
}

export { Service, node };
