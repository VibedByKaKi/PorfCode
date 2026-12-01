import * as InstructionEntry from "./instruction-entry.mjs";
import { isNotNull, or, ne, isNull, eq, and } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/conditions.mjs';
import { asc } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/select.mjs';
import { ValueTooLargeError as ValueTooLargeError$1, MaxValueBytes as MaxValueBytes$1, Key as Key$2 } from '../../../schema/src/instruction-entry.mjs';
import { node as node$1, Service as Service$1 } from '../database/database.mjs';
import { makeGlobalNode } from '../../../util/src/effect/app-node.mjs';
import { combine, make, removed, Key as Key$1 } from '../instructions/index.mjs';
import '../../../schema/src/session.mjs';
import { InstructionEntryTable } from './sql.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fn, orDie, fnUntraced, succeed, forEach } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Service as Service$2 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { toCodecJson, Json } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Key = Key$2;
const MaxValueBytes = MaxValueBytes$1;
const ValueTooLargeError = ValueTooLargeError$1;
const InsertBatchSize = 10;
const snapshot = fn("InstructionEntry.snapshot")(function* (db, sessionID) {
  return yield* rows(db, sessionID, true);
});
const rows = fnUntraced(function* (db, sessionID, includeRemoved) {
  return yield* db.select({
    key: InstructionEntryTable.key,
    value: InstructionEntryTable.value,
    removed: InstructionEntryTable.removed
  }).from(InstructionEntryTable).where(
    and(
      eq(InstructionEntryTable.session_id, sessionID),
      includeRemoved ? void 0 : eq(InstructionEntryTable.removed, false)
    )
  ).orderBy(asc(InstructionEntryTable.key)).all().pipe(orDie);
});
const initialize = fn("InstructionEntry.initialize")(function* (db, sessionID, entries, created) {
  const batches = Array.from(
    { length: Math.ceil(entries.length / InsertBatchSize) },
    (_, index) => entries.slice(index * InsertBatchSize, (index + 1) * InsertBatchSize)
  );
  yield* forEach(
    batches,
    (batch) => db.insert(InstructionEntryTable).values(
      batch.map((entry) => ({
        ...entry,
        session_id: sessionID,
        time_created: created,
        time_updated: created
      }))
    ).run().pipe(orDie),
    { discard: true }
  );
});
class Service extends Service$2()("@opencode/InstructionEntry") {
}
const renderValue = (value) => typeof value === "string" ? value : JSON.stringify(value, null, 2);
const renderBlock = (key, value) => [`<context key="${key}">`, renderValue(value), "</context>"].join("\n");
const source = (entry) => make({
  key: Key$1.make(`api/${entry.key}`),
  codec: toCodecJson(Json),
  read: succeed(entry.removed ? removed : entry.value),
  render: {
    initial: (value) => renderBlock(entry.key, value),
    changed: (_previous, value) => [
      `The context under "${entry.key}" changed and supersedes the previous value:`,
      renderBlock(entry.key, value)
    ].join("\n"),
    removed: () => `The context under "${entry.key}" no longer applies. Disregard it.`
  }
});
const layer = effect(
  Service,
  gen(function* () {
    const { db } = yield* Service$1;
    const list = fn("InstructionEntry.list")(function* (sessionID) {
      return (yield* rows(db, sessionID, false)).map((row) => ({ key: row.key, value: row.value }));
    });
    const put = fn("InstructionEntry.put")(function* (input) {
      const actualBytes = Buffer.byteLength(JSON.stringify(input.value), "utf8");
      if (actualBytes > MaxValueBytes)
        yield* new ValueTooLargeError({
          actualBytes,
          maxBytes: MaxValueBytes,
          message: `Instruction entry value is ${actualBytes} bytes; the limit is ${MaxValueBytes} bytes`
        });
      const changed = input.value === null ? isNotNull(InstructionEntryTable.value) : or(isNull(InstructionEntryTable.value), ne(InstructionEntryTable.value, input.value));
      yield* db.insert(InstructionEntryTable).values({ session_id: input.sessionID, key: input.key, value: input.value, removed: false }).onConflictDoUpdate({
        target: [InstructionEntryTable.session_id, InstructionEntryTable.key],
        set: { value: input.value, removed: false, time_updated: Date.now() },
        setWhere: or(eq(InstructionEntryTable.removed, true), changed)
      }).run().pipe(orDie);
    });
    const remove = fn("InstructionEntry.remove")(function* (input) {
      yield* db.update(InstructionEntryTable).set({ value: null, removed: true, time_updated: Date.now() }).where(
        and(
          eq(InstructionEntryTable.session_id, input.sessionID),
          eq(InstructionEntryTable.key, input.key),
          eq(InstructionEntryTable.removed, false)
        )
      ).run().pipe(orDie);
    });
    const load = fn("InstructionEntry.load")(function* (sessionID) {
      return combine((yield* rows(db, sessionID, true)).map(source));
    });
    return Service.of({ list, put, remove, load });
  })
);
const node = makeGlobalNode({ service: Service, layer, deps: [node$1] });

export { Key, MaxValueBytes, Service, ValueTooLargeError, initialize, node, snapshot };
