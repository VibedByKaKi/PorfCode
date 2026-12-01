import * as InstructionState from "./instruction-state.mjs";
import { sql } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/sql.mjs';
import { eq, and, gte, inArray } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/conditions.mjs';
import { applyHashDelta, Hash, renderInitial, renderUpdate, diff, read } from '../instructions/index.mjs';
import { InstructionsUpdated } from '../../../schema/src/session-event.mjs';
import '../../../schema/src/session.mjs';
import { InstructionStateTable, InstructionBlobTable } from './sql.mjs';
import { fn, fnUntraced, orDie, forEach, die, all } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { none, some } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const observe = fn("InstructionState.observe")(function* (db, instructions, sessionID) {
  const [observed, stored] = yield* all([read(instructions), find(db, sessionID)], {
    concurrency: "unbounded"
  });
  const result = yield* observeAgainst(observed, stored?.current_values);
  return {
    sessionID,
    initial: !stored,
    previous: stored?.current_values ?? {},
    ...result
  };
});
const commit = fn("InstructionState.commit")(function* (db, bus, instructions, observation) {
  if (!observation.initial && Object.keys(observation.delta).length === 0) return;
  const text = observation.initial ? "" : yield* renderUpdateText(db, instructions, observation);
  yield* bus.publish(
    InstructionsUpdated,
    {
      sessionID: observation.sessionID,
      delta: observation.delta,
      ...text.length > 0 ? { text } : {}
    },
    {
      // Initial sync establishes the baseline; unlike later deltas it is not chronological history.
      ...observation.initial ? { metadata: { instructions: { initial: true } } } : {},
      commit: () => insertBlobs(db, observation.blobs)
    }
  );
});
const renderUpdateText = fnUntraced(function* (db, instructions, observation) {
  const replaced = Object.entries(observation.previous).filter(([key]) => Object.hasOwn(observation.delta, key));
  const blobs = yield* loadBlobs(
    db,
    replaced.map(([, hash]) => hash)
  );
  const previous = Object.fromEntries(replaced.map(([key, hash]) => [key, requireBlob(blobs, hash)]));
  const admitted = new Map(
    Object.entries(observation.blobs).map(([hash, value]) => [Hash.make(hash), value])
  );
  return renderUpdate(instructions, previous, dereferenceDelta(observation.delta, admitted));
});
const prepare = fn("InstructionState.prepare")(function* (db, bus, instructions, sessionID) {
  yield* commit(db, bus, instructions, yield* observe(db, instructions, sessionID));
});
const apply = fn("InstructionState.apply")(function* (db, sessionID, seq, delta) {
  const stored = yield* find(db, sessionID);
  const current2 = applyHashDelta(stored?.current_values ?? {}, delta);
  if (!stored) return yield* initialize(db, sessionID, seq, current2);
  yield* db.update(InstructionStateTable).set({ through_seq: seq, current_values: current2 }).where(eq(InstructionStateTable.session_id, sessionID)).run().pipe(orDie);
});
const initialize = fn("InstructionState.initialize")(function* (db, sessionID, seq, values) {
  yield* db.insert(InstructionStateTable).values({
    session_id: sessionID,
    epoch_start: seq,
    through_seq: seq,
    initial_values: values,
    current_values: values
  }).onConflictDoNothing().run().pipe(orDie);
});
const advanceEpoch = fn("InstructionState.advanceEpoch")(function* (db, sessionID, epochStart2) {
  yield* db.update(InstructionStateTable).set({
    epoch_start: epochStart2,
    through_seq: epochStart2,
    initial_values: sql`${InstructionStateTable.current_values}`
  }).where(eq(InstructionStateTable.session_id, sessionID)).run().pipe(orDie);
});
const rewind = fn("InstructionState.rewind")(function* (db, sessionID, boundary) {
  yield* db.delete(InstructionStateTable).where(and(eq(InstructionStateTable.session_id, sessionID), gte(InstructionStateTable.through_seq, boundary))).run().pipe(orDie);
});
const initial = fn("InstructionState.initial")(function* (db, sessionID, instructions) {
  const state = yield* find(db, sessionID);
  if (!state) return yield* die(new Error(`Instruction state not found during assembly: ${sessionID}`));
  const blobs = yield* loadBlobs(db, Object.values(state.initial_values));
  return renderInitial(instructions, dereference(state.initial_values, blobs));
});
const current = fn("InstructionState.current")(function* (db, sessionID) {
  return (yield* find(db, sessionID))?.current_values;
});
const epochStart = fn("InstructionState.epochStart")(function* (db, sessionID) {
  return (yield* find(db, sessionID))?.epoch_start;
});
const preview = fn("InstructionState.preview")(function* (db, sessionID, instructions, observed) {
  const state = yield* find(db, sessionID);
  const result = yield* observeAgainst(observed, state?.current_values);
  const observedBlobs = new Map(
    Object.entries(result.blobs).map(([hash, value]) => [Hash.make(hash), value])
  );
  if (!state) {
    const values = dereference(result.current, observedBlobs);
    return { initial: renderInitial(instructions, values), update: "" };
  }
  const stored = yield* loadBlobs(db, [...Object.values(state.initial_values), ...Object.values(state.current_values)]);
  return {
    initial: renderInitial(instructions, dereference(state.initial_values, stored)),
    update: renderUpdate(
      instructions,
      dereference(state.current_values, stored),
      dereferenceDelta(result.delta, observedBlobs)
    )
  };
});
const observeAgainst = fnUntraced(function* (observed, previous) {
  const admission = yield* diff(observed, previous);
  return {
    current: applyHashDelta(previous ?? {}, admission.delta),
    ...admission
  };
});
const find = fnUntraced(function* (db, sessionID) {
  return yield* db.select().from(InstructionStateTable).where(eq(InstructionStateTable.session_id, sessionID)).get().pipe(orDie);
});
const insertBlobs = fnUntraced(function* (db, blobs) {
  const rows = Object.entries(blobs).map(([hash, value]) => ({ hash: Hash.make(hash), value }));
  if (rows.length === 0) return;
  yield* db.insert(InstructionBlobTable).values(rows).onConflictDoNothing().run().pipe(orDie);
});
const loadBlobs = fnUntraced(function* (db, values) {
  const hashes = [...new Set(values)];
  const batches = Array.from(
    { length: Math.ceil(hashes.length / 500) },
    (_, index) => hashes.slice(index * 500, (index + 1) * 500)
  );
  const rows = (yield* forEach(
    batches,
    (batch) => db.select().from(InstructionBlobTable).where(inArray(InstructionBlobTable.hash, batch)).all().pipe(orDie),
    { concurrency: 4 }
  )).flat();
  const blobs = new Map(rows.map((row) => [row.hash, row.value]));
  for (const hash of hashes) {
    if (!blobs.has(hash)) return yield* die(new Error(`Instruction blob not found: ${hash}`));
  }
  return blobs;
});
function dereference(values, blobs) {
  return Object.fromEntries(Object.entries(values).map(([key, hash]) => [key, requireBlob(blobs, hash)]));
}
function dereferenceDelta(delta, blobs) {
  return Object.fromEntries(
    Object.entries(delta).map(([key, hash]) => [
      key,
      hash === "removed" ? none() : some(requireBlob(blobs, hash))
    ])
  );
}
function requireBlob(blobs, hash) {
  const value = blobs.get(hash);
  if (value === void 0) throw new Error(`Instruction blob not found: ${hash}`);
  return value;
}

export { advanceEpoch, apply, commit, current, epochStart, initial, initialize, observe, prepare, preview, rewind };
