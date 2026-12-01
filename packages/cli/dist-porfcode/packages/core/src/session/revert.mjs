import * as SessionRevert from "./revert.mjs";
import { and, eq, gt } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/conditions.mjs';
import { asc } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/select.mjs';
import { Service as Service$1 } from '../database/database.mjs';
import { Service as Service$2 } from '../bus.mjs';
import { Service } from '../instance/service.mjs';
import { RelativePath } from '../../../schema/src/schema.mjs';
import { Service as Service$3 } from '../snapshot.mjs';
import { RevertEvent } from '../../../schema/src/session-event.mjs';
import { MessageNotFoundError } from './error.mjs';
import '../../../schema/src/session-message.mjs';
import '../../../schema/src/session.mjs';
import { decodeMessageRowSync } from './history.mjs';
import { SessionMessageTable } from './sql.mjs';
import { fn, gen, orDie } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const stage = fn("SessionRevert.stage")(function* (input) {
  const instances = yield* Service;
  const database = yield* Service$1;
  const bus = yield* Service$2;
  return yield* gen(function* () {
    const snapshot = yield* Service$3;
    const original = input.session.revert?.snapshot ?? (yield* snapshot.capture());
    const next = yield* plan(database.db, { sessionID: input.session.id, messageID: input.messageID });
    const restore = /* @__PURE__ */ new Map();
    if (original) {
      for (const file of input.session.revert?.files ?? []) restore.set(RelativePath.make(file.file), original);
    }
    if (input.files !== false) for (const [file, tree] of next) restore.set(file, tree);
    if (restore.size) yield* snapshot.restore({ files: restore });
    const paths = input.files === false ? [] : Array.from(next.keys());
    const files = original ? yield* snapshot.diff({ from: original, to: (yield* snapshot.capture()) ?? original, paths }) : [];
    const revert = {
      messageID: input.messageID,
      snapshot: original,
      files
    };
    yield* bus.publish(RevertEvent.Staged, {
      sessionID: input.session.id,
      revert
    });
    return revert;
  }).pipe(instances.provide(input.session));
});
const clear = fn("SessionRevert.clear")(function* (session) {
  const instances = yield* Service;
  const bus = yield* Service$2;
  yield* gen(function* () {
    const snapshot = yield* Service$3;
    if (!session.revert) return;
    const original = session.revert.snapshot;
    if (original)
      yield* snapshot.restore({
        files: new Map((session.revert.files ?? []).map((file) => [RelativePath.make(file.file), original]))
      });
    yield* bus.publish(RevertEvent.Cleared, {
      sessionID: session.id
    });
  }).pipe(instances.provide(session));
});
const commit = fn("SessionRevert.commit")(function* (bus, session) {
  if (!session.revert) return;
  yield* bus.publish(RevertEvent.Committed, {
    sessionID: session.id,
    to: session.revert.messageID
  });
});
const plan = fn("SessionRevert.plan")(function* (db, input) {
  const boundary = yield* db.select({ seq: SessionMessageTable.seq }).from(SessionMessageTable).where(and(eq(SessionMessageTable.session_id, input.sessionID), eq(SessionMessageTable.id, input.messageID))).get().pipe(orDie);
  if (!boundary) return yield* new MessageNotFoundError(input);
  const rows = yield* db.select().from(SessionMessageTable).where(
    and(
      eq(SessionMessageTable.session_id, input.sessionID),
      eq(SessionMessageTable.type, "assistant"),
      gt(SessionMessageTable.seq, boundary.seq)
    )
  ).orderBy(asc(SessionMessageTable.seq)).all().pipe(orDie);
  const files = /* @__PURE__ */ new Map();
  for (const row of rows) {
    const message = decodeMessageRowSync(row);
    if (message.type !== "assistant" || !message.snapshot?.start) continue;
    for (const file of message.snapshot.files ?? [])
      if (!files.has(file)) files.set(file, message.snapshot.start);
  }
  return files;
});

export { clear, commit, stage };
