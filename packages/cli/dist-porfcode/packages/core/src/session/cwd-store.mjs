import * as SessionCwdStore from "./cwd-store.mjs";
import { eq } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/conditions.mjs';
import '../../../util/src/process.mjs';
import '../environment/files.mjs';
import { Place } from '../environment/environment.mjs';
import { SessionTable } from './sql.mjs';
import { fn, orDie } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { getOrUndefined } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { decodeUnknownOption } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const metadataKey = "$opencode_experimental_cwd";
const decodePlace = decodeUnknownOption(Place);
function readStored(metadata) {
  if (!metadata) return { cwd: void 0, metadata: void 0 };
  if (!Object.hasOwn(metadata, metadataKey)) return { cwd: void 0, metadata };
  const cwd = getOrUndefined(decodePlace(metadata[metadataKey]));
  const rest = Object.fromEntries(Object.entries(metadata).filter(([key]) => key !== metadataKey));
  return { cwd, metadata: Object.keys(rest).length > 0 ? rest : void 0 };
}
function writeStored(metadata, cwd) {
  if (!cwd && (!metadata || !Object.hasOwn(metadata, metadataKey))) return metadata ?? null;
  const clean = Object.fromEntries(Object.entries(metadata ?? {}).filter(([key]) => key !== metadataKey));
  const next = cwd ? { ...clean, [metadataKey]: cwd } : clean;
  return Object.keys(next).length > 0 ? next : null;
}
const read = fn("SessionCwd.read")(function* (db, sessionID) {
  const row = yield* db.select({ metadata: SessionTable.metadata }).from(SessionTable).where(eq(SessionTable.id, sessionID)).get().pipe(orDie);
  return readStored(row?.metadata).cwd;
});
const write = fn("SessionCwd.write")(function* (db, sessionID, cwd) {
  const row = yield* db.select({ metadata: SessionTable.metadata }).from(SessionTable).where(eq(SessionTable.id, sessionID)).get().pipe(orDie);
  if (!row) return;
  const existing = readStored(row.metadata);
  if (existing.cwd?.absolute === cwd?.absolute && existing.cwd?.environment.id === cwd?.environment.id) return;
  yield* db.update(SessionTable).set({ metadata: writeStored(row.metadata, cwd) }).where(eq(SessionTable.id, sessionID)).run().pipe(orDie);
});

export { read, readStored, write, writeStored };
