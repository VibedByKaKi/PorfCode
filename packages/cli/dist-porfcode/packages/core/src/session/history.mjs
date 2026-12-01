import * as SessionHistory from "./history.mjs";
import { sql } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/sql.mjs';
import { and, gte, eq, or, lt, inArray } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/conditions.mjs';
import { asc, desc } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/select.mjs';
import '../../../ai/src/decision.mjs';
import '../../../ai/src/embedding.mjs';
import '../../../ai/src/image.mjs';
import '../../../ai/src/route/media.mjs';
import '../../../ai/src/schema/ids.mjs';
import '../../../ai/src/schema/options.mjs';
import { Message } from '../../../ai/src/schema/messages.mjs';
import '../../../ai/src/schema/events.mjs';
import '../../../ai/src/schema/errors.mjs';
import '../../../ai/src/route/client.mjs';
import '../../../ai/src/utils/json.mjs';
import '../../../ai/src/protocols/shared.mjs';
import '../../../ai/src/speech.mjs';
import '../../../ai/src/transcription.mjs';
import '../../../ai/src/video.mjs';
import '../../../ai/src/ai.mjs';
import '../../../ai/src/route/executor.mjs';
import '../../../ai/src/media.mjs';
import '../../../ai/src/generation.mjs';
import '../../../ai/src/provider-error.mjs';
import { message, part } from '../../../schema/src/session-legacy.mjs';
import '../database/database.mjs';
import { batches } from '../database/batch.mjs';
import { MessageDecodeError } from './error.mjs';
import { MediaInfo, Info, ID, AssistantContent } from '../../../schema/src/session-message.mjs';
import { read, InitializationBlocked } from '../instructions/index.mjs';
import { preview as preview$1, epochStart, initial } from './instruction-state.mjs';
import { keepRefs, describe, hydrate } from './blob.mjs';
import { messageToText } from './recent-text.mjs';
import { SessionMessageTable, SessionPartTable } from './sql.mjs';
import { User } from './stored.mjs';
import { fn, orDie, fnUntraced, forEach, mapError, map, gen, catch as catch_, die } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { decodeUnknownEffect, is, String, encodeSync, decodeUnknownSync, decodeUnknownOption, toCodecJson, Array as ArraySchema } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { isSome } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const decode = decodeUnknownEffect(Info);
const decodeSync = decodeUnknownSync(Info);
const decodeStoredUser = decodeUnknownEffect(User);
const decodeMedia = decodeUnknownEffect(MediaInfo);
const decodePartSync = decodeUnknownSync(AssistantContent);
const encodePart = encodeSync(AssistantContent);
const isNativeCompaction = (message) => message.type === "compaction" && message.status === "completed" && message.native?.messages !== void 0;
const NativeWindow = toCodecJson(ArraySchema(Message));
const decodeNativeWindow = decodeUnknownOption(NativeWindow);
const decodesWindow = (messages) => isSome(decodeNativeWindow(messages));
const replayable = (message, boundary) => !isNativeCompaction(message) || boundary === "latest" || boundary !== "local" && message.model?.providerID === boundary.providerID && message.model.id === boundary.id && decodesWindow(message.native.messages);
const latestCompaction = fnUntraced(function* (db, sessionID, boundary, before) {
  return yield* db.select({ seq: SessionMessageTable.seq }).from(SessionMessageTable).where(
    and(
      eq(SessionMessageTable.session_id, sessionID),
      eq(SessionMessageTable.type, "compaction"),
      sql`json_extract(${SessionMessageTable.data}, '$.status') = 'completed'`,
      before === void 0 ? void 0 : lt(SessionMessageTable.seq, before),
      boundary === "latest" ? void 0 : or(
        // Rows written before v2.1 hold the window in `providerContext`.
        sql`coalesce(json_extract(${SessionMessageTable.data}, '$.native.messages'), json_extract(${SessionMessageTable.data}, '$.providerContext')) is null`,
        boundary === "local" ? void 0 : and(
          sql`json_extract(${SessionMessageTable.data}, '$.model.providerID') = ${boundary.providerID}`,
          sql`json_extract(${SessionMessageTable.data}, '$.model.id') = ${boundary.id}`
        )
      )
    )
  ).orderBy(desc(SessionMessageTable.seq)).limit(1).get().pipe(orDie);
});
const withParts = fnUntraced(function* (db, rows) {
  const assistantIDs = rows.flatMap((row) => row.type === "assistant" ? [row.id] : []);
  if (assistantIDs.length === 0) return rows;
  const partsByMessage = /* @__PURE__ */ new Map();
  for (const ids of batches(assistantIDs, 1)) {
    const partRows = yield* db.select().from(SessionPartTable).where(inArray(SessionPartTable.message_id, ids)).orderBy(asc(SessionPartTable.message_id), asc(SessionPartTable.ordinal)).all().pipe(orDie);
    for (const part of partRows) {
      const list = partsByMessage.get(part.message_id);
      if (list) list.push(part.data);
      else partsByMessage.set(part.message_id, [part.data]);
    }
  }
  if (partsByMessage.size === 0) return rows;
  return rows.map((row) => {
    const parts = partsByMessage.get(row.id);
    if (!parts) return row;
    const inline = "content" in row.data ? row.data.content : void 0;
    return { ...row, data: { ...row.data, content: Array.isArray(inline) ? [...parts, ...inline] : parts } };
  });
});
const rowInput = (row) => ({
  ...message(row.type, row.data),
  id: row.id,
  type: row.type
});
const decodePartRowSync = (row) => decodePartSync(part({ ...row.data, type: row.type }));
const decodeMessageRowSync = (row) => decodeSync(rowInput(row));
const decodeError = (row) => () => new MessageDecodeError({
  sessionID: row.session_id,
  messageID: row.id
});
const decodeMessageRow = (row) => decode(rowInput(row)).pipe(mapError(decodeError(row)));
const decodeStoredRow = (row) => row.type === "user" ? decodeStoredUser(rowInput(row)).pipe(mapError(decodeError(row))) : decodeMessageRow(row);
const decodeMessageRows = fnUntraced(function* (db, rows) {
  return yield* forEach(yield* hydrate(db, yield* withParts(db, rows)), decodeMessageRow, {
    concurrency: 1
  });
});
fnUntraced(function* (db, row) {
  const [hydrated = row] = yield* hydrate(db, yield* withParts(db, [row]));
  return yield* decodeMessageRow(hydrated);
});
const decodeMessageRowsWithRefs = fnUntraced(function* (db, rows) {
  const kept = yield* keepRefs(db, yield* withParts(db, rows));
  return yield* forEach(
    kept.rows,
    (row) => decodeMedia(rowInput(row)).pipe(
      mapError(decodeError(row)),
      map(
        (message) => message.type === "user" && message.files ? { ...message, files: describe(message.files, kept.meta) } : message
      )
    ),
    { concurrency: 1 }
  );
});
const messageEntries = fnUntraced(function* (db, sessionID, boundary, before) {
  const compaction = yield* latestCompaction(db, sessionID, boundary, before);
  const rows = yield* db.select().from(SessionMessageTable).where(
    and(
      eq(SessionMessageTable.session_id, sessionID),
      compaction ? gte(SessionMessageTable.seq, compaction.seq) : void 0
    )
  ).orderBy(asc(SessionMessageTable.seq)).all().pipe(orDie);
  const decoded = yield* forEach(
    yield* hydrate(db, yield* withParts(db, rows)),
    (row) => decodeMessageRow(row).pipe(map((message) => ({ seq: row.seq, message }))),
    { concurrency: 1 }
  );
  const start = decoded[0];
  if (compaction && start && !replayable(start.message, boundary))
    return yield* messageEntries(db, sessionID, boundary, compaction.seq);
  const entries = compaction ? yield* withRecentText(db, sessionID, decoded) : decoded;
  const native = entries.findLast((entry) => isNativeCompaction(entry.message));
  const epoch = (yield* epochStart(db, sessionID)) ?? Number.POSITIVE_INFINITY;
  return entries.filter(
    (entry) => !(entry.message.type === "system" && native && entry.seq < native.seq) && !(entry.message.type === "system" && entry.message.metadata?.notice === "instructions" && entry.seq < epoch) && replayable(entry.message, boundary)
  );
});
const withRecentText = fnUntraced(function* (db, sessionID, entries) {
  const first = entries[0];
  const compaction = first?.message;
  if (compaction?.type !== "compaction" || compaction.status !== "completed") return entries;
  const keepID = compaction.metadata?.keepID;
  if (!is(ID)(keepID)) return entries;
  const start = yield* db.select({ seq: SessionMessageTable.seq }).from(SessionMessageTable).where(and(eq(SessionMessageTable.session_id, sessionID), eq(SessionMessageTable.id, keepID))).get().pipe(orDie);
  if (!start) return entries;
  const rows = yield* db.select().from(SessionMessageTable).where(
    and(
      eq(SessionMessageTable.session_id, sessionID),
      gte(SessionMessageTable.seq, start.seq),
      lt(SessionMessageTable.seq, first.seq)
    )
  ).orderBy(asc(SessionMessageTable.seq)).all().pipe(orDie);
  const kept = yield* forEach(yield* withParts(db, rows), decodeStoredRow, { concurrency: 1 });
  const recent = kept.map(messageToText).filter(Boolean).join("\n\n");
  return [{ ...first, message: { ...compaction, metadata: { ...compaction.metadata, recent } } }, ...entries.slice(1)];
});
const load = fn("SessionHistory.load")(function* (db, sessionID, boundary) {
  return (yield* messageEntries(db, sessionID, boundary)).map((entry) => entry.message);
});
const entriesForRunner = fn("SessionHistory.entriesForRunner")(function* (db, sessionID, instructions, boundary) {
  return yield* db.transaction(
    () => gen(function* () {
      const messages = yield* messageEntries(db, sessionID, boundary);
      return {
        initial: yield* initial(db, sessionID, instructions),
        entries: messages
      };
    })
  ).pipe(orDie);
});
const preview = fn("SessionHistory.preview")(function* (db, sessionID, instructions, boundary) {
  const observed = yield* read(instructions);
  return yield* db.transaction(
    () => gen(function* () {
      const messages = yield* messageEntries(db, sessionID, boundary);
      const unsettled = messages.findIndex(
        (entry) => entry.message.type === "assistant" && entry.message.time.completed === void 0
      );
      const settled = unsettled === -1 ? messages : messages.slice(0, unsettled);
      const assembled = yield* preview$1(db, sessionID, instructions, observed);
      return {
        initial: assembled.initial,
        messages: settled.map((entry) => entry.message),
        instructionUpdate: assembled.update
      };
    })
  ).pipe(catch_((error) => error instanceof InitializationBlocked ? error : die(error)));
});
const synthetics = fn("SessionHistory.synthetics")(function* (db, sessionID) {
  const compaction = yield* latestCompaction(db, sessionID, "latest");
  const rows = yield* db.select().from(SessionMessageTable).where(
    and(
      eq(SessionMessageTable.session_id, sessionID),
      eq(SessionMessageTable.type, "synthetic"),
      compaction ? gte(SessionMessageTable.seq, compaction.seq) : void 0
    )
  ).orderBy(asc(SessionMessageTable.seq)).all().pipe(orDie);
  return yield* forEach(rows, decodeMessageRow, { concurrency: 1 });
});
const incompleteAssistants = fn("SessionHistory.incompleteAssistants")(function* (db, sessionID) {
  const compaction = yield* latestCompaction(db, sessionID, "latest");
  const rows = yield* db.select().from(SessionMessageTable).where(
    and(
      eq(SessionMessageTable.session_id, sessionID),
      eq(SessionMessageTable.type, "assistant"),
      sql`json_extract(${SessionMessageTable.data}, '$.time.completed') is null`,
      compaction ? gte(SessionMessageTable.seq, compaction.seq) : void 0
    )
  ).orderBy(asc(SessionMessageTable.seq)).all().pipe(orDie);
  return yield* decodeMessageRows(db, rows);
});
const firstUserMessage = fn("SessionHistory.firstUserMessage")(function* (db, sessionID) {
  const row = yield* db.select({
    id: SessionMessageTable.id,
    text: sql`json_extract(${SessionMessageTable.data}, '$.text')`
  }).from(SessionMessageTable).where(and(eq(SessionMessageTable.session_id, sessionID), eq(SessionMessageTable.type, "user"))).orderBy(asc(SessionMessageTable.seq)).get().pipe(orDie);
  return row && is(String)(row.text) ? { id: row.id, text: row.text } : void 0;
});

export { NativeWindow, decodeMessageRow, decodeMessageRowSync, decodeMessageRows, decodeMessageRowsWithRefs, decodePartRowSync, encodePart, entriesForRunner, firstUserMessage, incompleteAssistants, isNativeCompaction, load, preview, synthetics, withParts };
