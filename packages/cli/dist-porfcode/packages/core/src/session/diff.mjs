import * as SessionDiff from "./diff.mjs";
import { sql } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/sql.mjs';
import { and, eq, lt, gt } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/conditions.mjs';
import { desc, asc } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/select.mjs';
import { Ref } from '../../../schema/src/location.mjs';
import '../database/database.mjs';
import '../location-service-map.mjs';
import { Service } from '../snapshot.mjs';
import { PATCH_CONTEXT_LINES } from '../vcs/patch.mjs';
import { MessageNotFoundError } from './error.mjs';
import '../../../schema/src/session-message.mjs';
import { ID as ID$1 } from '../../../schema/src/session.mjs';
import { SessionMessageTable } from './sql.mjs';
import { fn, orDie, gen, provide, map } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { ID } from '../../../schema/src/snapshot.mjs';
import { TaggedError, String, Literals, decodeUnknownSync, fromJsonString } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

class TurnRangeError extends TaggedError()("Session.TurnRangeError", {
  sessionID: ID$1,
  field: Literals(["from", "to"]),
  message: String
}) {
}
const decodeLocation = decodeUnknownSync(fromJsonString(Ref));
const turn = fn("SessionDiff.turn")(function* (db, locations, input) {
  const sessionID = input.session.id;
  const boundaries = (type) => db.select({ seq: SessionMessageTable.seq }).from(SessionMessageTable).where(and(eq(SessionMessageTable.session_id, sessionID), eq(SessionMessageTable.type, type))).orderBy(asc(SessionMessageTable.seq)).all().pipe(
    map((rows) => rows.map((row) => row.seq)),
    orDie
  );
  const users = yield* boundaries("user");
  const markers = yield* boundaries("idle");
  const resolve = fn(function* (field, id) {
    const row = yield* db.select({ id: SessionMessageTable.id, type: SessionMessageTable.type, seq: SessionMessageTable.seq }).from(SessionMessageTable).where(and(eq(SessionMessageTable.id, id), eq(SessionMessageTable.session_id, sessionID))).get().pipe(orDie);
    if (!row) return yield* new MessageNotFoundError({ sessionID, messageID: id });
    if (row.type !== "user")
      return yield* new TurnRangeError({ sessionID, field, message: `Message ${id} is not a user message` });
    return row;
  });
  const anchor = input.from ? yield* resolve("from", input.from) : yield* db.select({ id: SessionMessageTable.id, seq: SessionMessageTable.seq }).from(SessionMessageTable).where(and(eq(SessionMessageTable.session_id, sessionID), eq(SessionMessageTable.type, "user"))).orderBy(desc(SessionMessageTable.seq)).limit(1).get().pipe(orDie);
  if (!anchor) return [];
  const last = input.to ? yield* resolve("to", input.to) : anchor;
  if (last.seq < anchor.seq)
    return yield* new TurnRangeError({ sessionID, field: "to", message: `Message ${last.id} precedes ${anchor.id}` });
  const legacy = markers.length === 0;
  const opened = markers.findLast((seq) => seq < anchor.seq) ?? -1;
  const start = legacy ? anchor.seq : users.find((seq) => seq > opened) ?? anchor.seq;
  const end = legacy ? users.find((seq) => seq > last.seq) : markers.find((seq) => seq > last.seq);
  const steps = yield* db.select({
    seq: SessionMessageTable.seq,
    start: sql`json_extract(${SessionMessageTable.data}, '$.snapshot.start')`,
    end: sql`json_extract(${SessionMessageTable.data}, '$.snapshot.end')`,
    completed: sql`json_extract(${SessionMessageTable.data}, '$.time.completed')`
  }).from(SessionMessageTable).where(
    and(
      eq(SessionMessageTable.session_id, sessionID),
      eq(SessionMessageTable.type, "assistant"),
      gt(SessionMessageTable.seq, start),
      end === void 0 ? void 0 : lt(SessionMessageTable.seq, end)
    )
  ).orderBy(asc(SessionMessageTable.seq)).all().pipe(orDie);
  const first = steps[0];
  const final = steps[steps.length - 1];
  const from = steps.find((step) => step.start)?.start;
  if (!first || !final || !from) return [];
  const switches = yield* db.select({
    seq: SessionMessageTable.seq,
    location: sql`json_extract(${SessionMessageTable.data}, '$.location')`,
    previous: sql`json_extract(${SessionMessageTable.data}, '$.previous.location')`
  }).from(SessionMessageTable).where(and(eq(SessionMessageTable.session_id, sessionID), eq(SessionMessageTable.type, "location-switched"))).orderBy(asc(SessionMessageTable.seq)).all().pipe(orDie);
  if (switches.some((row) => row.seq > first.seq && row.seq < final.seq))
    return yield* new TurnRangeError({ sessionID, field: "to", message: "Turn range spans a location change" });
  const before = switches.findLast((row) => row.seq < first.seq)?.location;
  const after = switches.find((row) => row.seq > first.seq)?.previous;
  const location = before ? decodeLocation(before) : after ? decodeLocation(after) : input.session.location;
  const recorded = steps.findLast((step) => step.end)?.end;
  return yield* gen(function* () {
    const snapshot = yield* Service;
    const running = input.active && final.completed === null;
    const to = running ? (yield* snapshot.capture()) ?? recorded : recorded;
    if (!to) return [];
    return yield* snapshot.diff({
      from: ID.make(from),
      to: ID.make(to),
      context: input.context ?? PATCH_CONTEXT_LINES
    });
  }).pipe(provide(locations.get(location)));
});

export { TurnRangeError, turn };
