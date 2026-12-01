import * as SessionInbox from "./inbox.mjs";
import { and, eq, or } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/conditions.mjs';
import { asc } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/select.mjs';
import { makeGlobalNode } from '../../../util/src/effect/app-node.mjs';
import { MediaUser, Info, MediaUserPayload, User, UserPayload, Synthetic, SyntheticPayload, Item, CompactionPayload, MovePayload } from '../../../schema/src/session-inbox.mjs';
export { Compaction, Delivery, Move } from '../../../schema/src/session-inbox.mjs';
import { node as node$1, Service as Service$2 } from '../database/database.mjs';
import { node as node$2, Service as Service$3 } from '../bus.mjs';
import { makeUnsafe as makeUnsafe$1 } from '../effect/keyed-mutex.mjs';
import { InboxEnqueued, InboxCancelled, InboxDeliveryChanged, InboxDelivered } from '../../../schema/src/session-event.mjs';
import { keepInboxRefs, describe, hydrateInbox, releaseMessage, externalizePayload, recordRefs } from './blob.mjs';
import { ID } from '../../../schema/src/session-message.mjs';
import '../../../schema/src/session.mjs';
import { UserPayload as UserPayload$1 } from './stored.mjs';
import { SessionInboxTable, SessionMessageTable } from './sql.mjs';
import { decodeMessageRows } from './history.mjs';
import { absurd } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Function.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { Service as Service$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { fn, map, catchDefect, flatMap, fail, succeed, die, gen, orDie, asVoid, forEach, void as void_ } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { makeUnsafe } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/DateTime.mjs';
import { decodeUnknownSync, TaggedError, encodeSync } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { takeWhile, isReadonlyArrayNonEmpty, map as map$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Array.mjs';

const decodeItem = decodeUnknownSync(Item);
const decodeMediaUser = decodeUnknownSync(MediaUserPayload);
const decodeStoredUser = decodeUnknownSync(UserPayload$1);
const encodeStoredUser = encodeSync(UserPayload$1);
const decodeSynthetic = decodeUnknownSync(SyntheticPayload);
const encodeSynthetic = encodeSync(SyntheticPayload);
const encodeCompaction = encodeSync(CompactionPayload);
const decodeMove = decodeUnknownSync(MovePayload);
const encodeMove = encodeSync(MovePayload);
class LifecycleConflict extends TaggedError()("SessionInbox.LifecycleConflict", {
  id: ID
}) {
}
function matches(stored, request) {
  return stored.sessionID === request.sessionID && stored.type === request.type;
}
const fromRow = (row) => ({
  id: row.id,
  sessionID: row.session_id,
  time: { created: makeUnsafe(row.time_created) },
  ...decodeItem(row)
});
const find = fn("SessionInbox.find")(function* (db, id) {
  const row = yield* db.select().from(SessionInboxTable).where(eq(SessionInboxTable.id, id)).get().pipe(orDie);
  if (row === void 0) return void 0;
  const [hydrated] = yield* hydrateInbox(db, [row]);
  return hydrated && fromRow(hydrated);
});
const promotedFromMessage = fn("SessionInbox.promotedFromMessage")(function* (db, sessionID, id, delivery) {
  const row = yield* db.select().from(SessionMessageTable).where(eq(SessionMessageTable.id, id)).get().pipe(orDie);
  if (row === void 0) return void 0;
  if (row.session_id !== sessionID || row.type !== "user" && row.type !== "synthetic")
    return yield* new LifecycleConflict({ id });
  const [message] = yield* decodeMessageRows(db, [row]).pipe(orDie);
  if (!message) return void 0;
  const base = { id, sessionID, time: { created: message.time.created }, delivery };
  if (message.type === "user")
    return User.make({
      ...base,
      type: "user",
      payload: UserPayload.make({
        text: message.text,
        files: message.files,
        agents: message.agents,
        skills: message.skills,
        metadata: message.metadata
      })
    });
  if (message.type === "synthetic")
    return Synthetic.make({
      ...base,
      type: "synthetic",
      payload: SyntheticPayload.make({
        text: message.text,
        description: message.description,
        metadata: message.metadata
      })
    });
});
class Service extends Service$1()("@opencode/SessionInbox") {
}
const make = fn("SessionInbox.make")(function* () {
  const database = yield* Service$2;
  const db = database.db;
  const bus = yield* Service$3;
  const locks = makeUnsafe$1();
  const serialized = (sessionID, effect) => locks.withLock(sessionID)(effect);
  const publishMutation = (input, effect) => serialized(input.sessionID, effect).pipe(
    asVoid,
    // Bus projectors abort their transaction through the defect channel.
    catchDefect((defect) => defect instanceof LifecycleConflict ? fail(defect) : die(defect))
  );
  const reconcile = fn("SessionInbox.reconcile")(function* (request) {
    const existing = (yield* find(db, request.id)) ?? (yield* promotedFromMessage(db, request.sessionID, request.id, request.delivery));
    if (existing === void 0) return void 0;
    if (existing.type === "compaction" || !matches(existing, request))
      return yield* new LifecycleConflict({ id: request.id });
    return existing;
  });
  const admit = fn("SessionInbox.admit")(function* (request) {
    const existing = yield* reconcile({ ...request, type: request.item.type, delivery: request.item.delivery });
    if (existing !== void 0) return existing;
    const admitted = yield* bus.publish(InboxEnqueued, {
      inboxID: request.id,
      sessionID: request.sessionID,
      item: request.item
    }).pipe(
      map(
        (event) => Info.make({
          id: request.id,
          sessionID: request.sessionID,
          time: { created: makeUnsafe(event.created) },
          ...request.item
        })
      ),
      catchDefect(
        (defect) => defect instanceof LifecycleConflict ? find(db, request.id).pipe(
          flatMap((stored) => stored === void 0 ? fail(defect) : succeed(stored))
        ) : die(defect)
      )
    );
    if (!matches(admitted, { ...request, type: request.item.type }))
      return yield* new LifecycleConflict({ id: request.id });
    return admitted;
  });
  const admitCompaction = fn("SessionInbox.admitCompaction")(function* (input) {
    return yield* serialized(
      input.sessionID,
      gen(function* () {
        const exact = yield* find(db, input.id);
        if (exact) {
          if (exact.type === "compaction" && exact.sessionID === input.sessionID) return exact;
          return yield* new LifecycleConflict({ id: input.id });
        }
        if (yield* promotedFromMessage(db, input.sessionID, input.id, input.delivery))
          return yield* new LifecycleConflict({ id: input.id });
        const pending2 = yield* db.select().from(SessionInboxTable).where(and(eq(SessionInboxTable.session_id, input.sessionID), eq(SessionInboxTable.type, "compaction"))).orderBy(asc(SessionInboxTable.enqueued_seq)).limit(1).get().pipe(orDie);
        if (pending2) {
          const item = fromRow(pending2);
          if (item.type === "compaction") return item;
          return yield* die(new Error(`Expected pending compaction ${pending2.id}`));
        }
        return yield* admit({
          id: input.id,
          sessionID: input.sessionID,
          item: { type: "compaction", payload: {}, delivery: input.delivery }
        });
      })
    );
  });
  const cancel = fn("SessionInbox.cancel")(
    (input) => publishMutation(
      input,
      bus.publish(InboxCancelled, {
        sessionID: input.sessionID,
        inboxID: input.id
      })
    )
  );
  const steer = fn("SessionInbox.steer")(
    (input) => publishMutation(
      input,
      bus.publish(InboxDeliveryChanged, {
        sessionID: input.sessionID,
        inboxID: input.id,
        delivery: "steer"
      })
    )
  );
  const queue = fn("SessionInbox.queue")(
    (input) => publishMutation(
      input,
      bus.publish(InboxDeliveryChanged, {
        sessionID: input.sessionID,
        inboxID: input.id,
        delivery: "queue"
      })
    )
  );
  const promote2 = fn("SessionInbox.promote")(
    (sessionID, scope) => serialized(sessionID, promoteUnlocked(db, bus, sessionID, scope))
  );
  return {
    list: (sessionID) => list(db, sessionID),
    serialized,
    promote: promote2,
    reconcile,
    admit,
    admitCompaction,
    cancel,
    steer,
    queue
  };
});
const layer = effect(Service, make());
const node = makeGlobalNode({ service: Service, layer, deps: [node$1, node$2] });
const projectAdmitted = fn("SessionInbox.projectAdmitted")(function* (db, request) {
  const message = yield* db.select({ id: SessionMessageTable.id }).from(SessionMessageTable).where(eq(SessionMessageTable.id, request.id)).get().pipe(orDie);
  if (message !== void 0) return yield* die(new LifecycleConflict({ id: request.id }));
  const payload = request.item.type === "user" ? encodeStoredUser(yield* externalizePayload(db, request.item.payload)) : request.item.type === "synthetic" ? encodeSynthetic(request.item.payload) : request.item.type === "compaction" ? encodeCompaction(request.item.payload) : encodeMove(request.item.payload);
  const stored = yield* db.insert(SessionInboxTable).values({
    id: request.id,
    session_id: request.sessionID,
    type: request.item.type,
    payload,
    delivery: request.item.delivery,
    enqueued_seq: request.enqueuedSeq,
    time_created: request.timeCreated
  }).onConflictDoNothing().returning({ id: SessionInboxTable.id }).get().pipe(orDie);
  if (!stored) return yield* die(new LifecycleConflict({ id: request.id }));
  yield* recordRefs(
    db,
    { sessionID: request.sessionID, messageID: request.id, seq: request.enqueuedSeq },
    payload
  );
});
const projectDelivered = fn("SessionInbox.projectDelivered")(function* (db, input) {
  const deleted = yield* db.delete(SessionInboxTable).where(and(eq(SessionInboxTable.id, input.id), eq(SessionInboxTable.session_id, input.sessionID))).returning().get().pipe(orDie);
  if (!deleted) return yield* die(new LifecycleConflict({ id: input.id }));
  return delivered(deleted);
});
const delivered = (row) => {
  if (row.type === "user") return { id: row.id, type: "user", payload: decodeStoredUser(row.payload) };
  if (row.type === "synthetic") return { id: row.id, type: "synthetic", payload: decodeSynthetic(row.payload) };
  return { id: row.id, type: row.type };
};
const projectCancelled = fn("SessionInbox.projectCancelled")(function* (db, input) {
  const deleted = yield* db.delete(SessionInboxTable).where(
    and(
      eq(SessionInboxTable.id, input.id),
      eq(SessionInboxTable.session_id, input.sessionID),
      or(eq(SessionInboxTable.delivery, "queue"), eq(SessionInboxTable.delivery, "steer"))
    )
  ).returning({ id: SessionInboxTable.id }).get().pipe(orDie);
  if (!deleted) return yield* die(new LifecycleConflict({ id: input.id }));
  yield* releaseMessage(db, input.sessionID, input.id);
});
const projectDeliveryChanged = fn("SessionInbox.projectDeliveryChanged")(function* (db, input) {
  const updated = yield* db.update(SessionInboxTable).set({ delivery: input.delivery }).where(
    and(
      eq(SessionInboxTable.id, input.id),
      eq(SessionInboxTable.session_id, input.sessionID),
      eq(SessionInboxTable.delivery, input.delivery === "steer" ? "queue" : "steer")
    )
  ).returning({ id: SessionInboxTable.id }).get().pipe(orDie);
  if (!updated) return yield* die(new LifecycleConflict({ id: input.id }));
});
const listRows = (db, sessionID) => db.select().from(SessionInboxTable).where(eq(SessionInboxTable.session_id, sessionID)).orderBy(asc(SessionInboxTable.enqueued_seq)).all().pipe(orDie);
const list = fn("SessionInbox.list")(function* (db, sessionID) {
  return (yield* hydrateInbox(db, yield* listRows(db, sessionID))).map(fromRow);
});
const listWithRefs = fn("SessionInbox.listWithRefs")(function* (db, sessionID) {
  const kept = yield* keepInboxRefs(db, yield* listRows(db, sessionID));
  return kept.rows.map((row) => {
    if (row.type !== "user") return fromRow(row);
    const payload = decodeMediaUser(row.payload);
    return MediaUser.make({
      id: row.id,
      sessionID: row.session_id,
      time: { created: makeUnsafe(row.time_created) },
      type: "user",
      payload: payload.files ? { ...payload, files: describe(payload.files, kept.meta) } : payload,
      delivery: row.delivery
    });
  });
});
const moveIDs = fn("SessionInbox.moveIDs")(function* (db, sessionID) {
  return yield* db.select({ id: SessionInboxTable.id }).from(SessionInboxTable).where(and(eq(SessionInboxTable.session_id, sessionID), eq(SessionInboxTable.type, "move"))).orderBy(asc(SessionInboxTable.enqueued_seq)).all().pipe(orDie);
});
function plan(pending2, reach) {
  const steers = pending2.filter((item) => item.delivery === "steer");
  const prompts = takeWhile(steers, isPrompt);
  const control = steers.find(isControl);
  if (control && (prompts.length === 0 || control.type === "compaction")) return { _tag: "Control", item: control };
  if (isReadonlyArrayNonEmpty(prompts)) return { _tag: "Promote", items: prompts };
  const queued = pending2.find((item) => item.delivery === "queue");
  if (!queued) return { _tag: "Empty" };
  if (isPrompt(queued)) return reach === "input" ? { _tag: "Promote", items: [queued] } : { _tag: "Parked" };
  return reach === "steer" ? { _tag: "Parked" } : { _tag: "Control", item: queued };
}
const kind = (type) => {
  switch (type) {
    case "user":
    case "synthetic":
      return "prompt";
    case "compaction":
    case "move":
      return "control";
    default:
      return absurd();
  }
};
const isPrompt = (item) => kind(item.type) === "prompt";
const isControl = (item) => kind(item.type) === "control";
const boundary = fn("SessionInbox.boundary")(function* (db, sessionID, reach) {
  return plan(yield* pending(db, sessionID), reach);
});
const has = fn("SessionInbox.has")(function* (db, sessionID, scope) {
  const row = yield* db.select({ id: SessionInboxTable.id }).from(SessionInboxTable).where(
    and(
      eq(SessionInboxTable.session_id, sessionID),
      scope === "input" ? or(eq(SessionInboxTable.delivery, "steer"), eq(SessionInboxTable.delivery, "queue")) : eq(SessionInboxTable.delivery, scope)
    )
  ).limit(1).get().pipe(orDie);
  return row !== void 0;
});
const publish = fn("SessionInbox.publish")(function* (db, bus, sessionID, items) {
  yield* forEach(
    items,
    (item) => bus.publish(InboxDelivered, {
      sessionID,
      inboxID: item.id
    }).pipe(
      catchDefect(
        (defect) => defect instanceof LifecycleConflict ? promotedFromMessage(db, sessionID, item.id, item.delivery).pipe(
          flatMap((stored) => stored !== void 0 ? void_ : die(defect)),
          orDie
        ) : die(defect)
      )
    ),
    { discard: true }
  );
  return items.length;
});
const promoteUnlocked = (db, bus, sessionID, scope) => gen(function* () {
  const next = plan(yield* pending(db, sessionID), scope);
  if (next._tag === "Control") return void 0;
  if (next._tag !== "Promote") return 0;
  const promoted = yield* publish(db, bus, sessionID, next.items);
  if (next.items[0].delivery === "steer") return promoted;
  const joined = plan(yield* pending(db, sessionID), "steer");
  return promoted + (joined._tag === "Promote" ? yield* publish(db, bus, sessionID, joined.items) : 0);
});
fn("SessionInbox.promote")(function* (db, bus, sessionID, scope) {
  const inbox = yield* Service;
  return yield* inbox.serialized(sessionID, promoteUnlocked(db, bus, sessionID, scope));
});
const pending = (db, sessionID) => db.select({
  id: SessionInboxTable.id,
  type: SessionInboxTable.type,
  delivery: SessionInboxTable.delivery,
  payload: SessionInboxTable.payload
}).from(SessionInboxTable).where(eq(SessionInboxTable.session_id, sessionID)).orderBy(asc(SessionInboxTable.enqueued_seq)).all().pipe(orDie, map(map$1(promotion)));
const promotion = (row) => {
  if (row.type === "move") return { id: row.id, type: "move", delivery: row.delivery, payload: decodeMove(row.payload) };
  if (row.type === "compaction") return { id: row.id, type: "compaction", delivery: row.delivery };
  return { id: row.id, type: row.type, delivery: row.delivery };
};

export { CompactionPayload, Info, Item, LifecycleConflict, MediaUser, MediaUserPayload, MovePayload, Service, Synthetic, SyntheticPayload, User, UserPayload, boundary, find, has, layer, list, listWithRefs, make, moveIDs, node, plan, projectAdmitted, projectCancelled, projectDelivered, projectDeliveryChanged };
