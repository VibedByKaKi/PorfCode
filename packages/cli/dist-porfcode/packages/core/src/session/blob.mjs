import * as SessionBlob from "./blob.mjs";
import { createHash } from 'node:crypto';
import { sql } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/sql.mjs';
import { inArray, eq, gte, and, exists, notExists } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/conditions.mjs';
import { map } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Array.mjs';
import { insertBatches, batches } from '../database/batch.mjs';
import { enabled as enabled$1, Service } from '../flag.mjs';
import { BlobTable, BlobRefTable } from './sql.mjs';
import { refHash, FileRef, ref, ToolFileRef } from './stored.mjs';
import { Reference } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { catchCause, failCause, logWarning, as, fnUntraced, orDie, gen, serviceOption } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { hasInterrupts, fromReasons, isInterruptReason } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';
import { is } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { isNone } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const isFileRef = is(FileRef);
const isToolFileRef = is(ToolFileRef);
const toolItems = (part) => part.type === "tool" && (part.state.status === "completed" || part.state.status === "error") ? part.state.content ?? [] : [];
function collect(data, hashes) {
  if ("files" in data) {
    for (const file of data.files ?? []) if (isFileRef(file)) hashes.add(refHash(file.uri));
  }
  if ("content" in data && Array.isArray(data.content)) {
    for (const part of data.content)
      for (const item of toolItems(part)) if (isToolFileRef(item)) hashes.add(refHash(item.uri));
  }
  if ("type" in data && data.type === "tool") {
    for (const item of toolItems(data)) if (isToolFileRef(item)) hashes.add(refHash(item.uri));
  }
}
const unavailable = (mime, name) => `[media unavailable: ${name === void 0 ? mime : `${name} (${mime})`}]`;
function unavailableFile(file) {
  const { uri: _, ...rest } = file;
  return { ...rest, data: Buffer.from(unavailable(file.mime, file.name)).toString("base64"), mime: "text/plain" };
}
const unavailableToolItem = (item) => ({
  type: "text",
  text: unavailable(item.mime, item.name)
});
function inlineFile(file, blobs) {
  if (!isFileRef(file)) return file;
  const data = blobs.get(refHash(file.uri));
  if (data === void 0) return unavailableFile(file);
  const { uri: _, ...rest } = file;
  return { ...rest, data };
}
function inlineToolItem(item, blobs) {
  if (!isToolFileRef(item)) return item;
  const data = blobs.get(refHash(item.uri));
  if (data === void 0) return unavailableToolItem(item);
  return { ...item, uri: `data:${item.mime};base64,${data}` };
}
function rewriteMessage(row, file, item) {
  const data = row.data;
  if ("files" in data && data.files?.some(isFileRef)) return { ...row, data: { ...data, files: data.files.map(file) } };
  if ("content" in data && data.content.some((part) => toolItems(part).some(isToolFileRef)))
    return {
      ...row,
      data: {
        ...data,
        content: data.content.map((part) => {
          if (part.type !== "tool" || part.state.status !== "completed" && part.state.status !== "error") return part;
          const content = part.state.content;
          if (!content?.some(isToolFileRef)) return part;
          return { ...part, state: { ...part.state, content: map(content, item) } };
        })
      }
    };
  return row;
}
function rewriteInbox(row, file) {
  const payload = row.payload;
  if (!("files" in payload) || !payload.files?.some(isFileRef)) return row;
  return { ...row, payload: { ...payload, files: payload.files.map(file) } };
}
const load = fnUntraced(function* (db, hashes) {
  const blobs = /* @__PURE__ */ new Map();
  for (const batch of batches([...hashes], 1)) {
    const found = yield* db.select({ hash: BlobTable.hash, data: BlobTable.data }).from(BlobTable).where(inArray(BlobTable.hash, batch)).all().pipe(orDie);
    for (const blob of found) blobs.set(blob.hash, view(blob.data).toString("base64"));
  }
  return blobs;
});
const view = (data) => Buffer.isBuffer(data) ? data : Buffer.from(data.buffer, data.byteOffset, data.byteLength);
const hydrate = fnUntraced(function* (db, rows) {
  const hashes = /* @__PURE__ */ new Set();
  for (const row of rows) collect(row.data, hashes);
  if (hashes.size === 0) return rows;
  const blobs = yield* load(db, hashes);
  return rows.map(
    (row) => rewriteMessage(
      row,
      (file) => inlineFile(file, blobs),
      (item) => inlineToolItem(item, blobs)
    )
  );
});
const hydrateInbox = fnUntraced(function* (db, rows) {
  const hashes = /* @__PURE__ */ new Set();
  for (const row of rows) collect(row.payload, hashes);
  if (hashes.size === 0) return rows;
  const blobs = yield* load(db, hashes);
  return rows.map((row) => rewriteInbox(row, (file) => inlineFile(file, blobs)));
});
const keepRefs = fnUntraced(function* (db, rows) {
  const hashes = /* @__PURE__ */ new Set();
  for (const row of rows) collect(row.data, hashes);
  const meta = yield* loadMeta(db, hashes);
  return { rows: rows.map((row) => rewriteMessage(row, keepFile(meta), keepToolItem(meta))), meta };
});
const keepInboxRefs = fnUntraced(function* (db, rows) {
  const hashes = /* @__PURE__ */ new Set();
  for (const row of rows) collect(row.payload, hashes);
  const meta = yield* loadMeta(db, hashes);
  return { rows: rows.map((row) => rewriteInbox(row, keepFile(meta))), meta };
});
const loadMeta = fnUntraced(function* (db, hashes) {
  const meta = /* @__PURE__ */ new Map();
  for (const batch of batches([...hashes], 1)) {
    const found = yield* db.select({ hash: BlobTable.hash, bytes: BlobTable.bytes, width: BlobTable.width, height: BlobTable.height }).from(BlobTable).where(
      and(
        inArray(BlobTable.hash, batch),
        exists(
          db.select({ one: sql`1` }).from(BlobRefTable).where(eq(BlobRefTable.hash, BlobTable.hash))
        )
      )
    ).all().pipe(orDie);
    for (const { hash, ...rest } of found) meta.set(hash, rest);
  }
  return meta;
});
const keepFile = (meta) => (file) => isFileRef(file) && !meta.has(refHash(file.uri)) ? unavailableFile(file) : file;
const keepToolItem = (meta) => (item) => isToolFileRef(item) && !meta.has(refHash(item.uri)) ? unavailableToolItem(item) : item;
function describe(files, meta) {
  return files.map((file) => {
    if (!("uri" in file)) return file;
    const blob = meta.get(refHash(file.uri));
    if (!blob) return file;
    return {
      ...file,
      bytes: blob.bytes,
      ...blob.width === null ? {} : { width: blob.width },
      ...blob.height === null ? {} : { height: blob.height }
    };
  });
}
const read = fnUntraced(function* (db, hash) {
  const blob = yield* db.select({ mime: BlobTable.mime, data: BlobTable.data }).from(BlobTable).where(
    and(
      eq(BlobTable.hash, hash),
      exists(
        db.select({ one: sql`1` }).from(BlobRefTable).where(eq(BlobRefTable.hash, BlobTable.hash))
      )
    )
  ).get().pipe(orDie);
  return blob && { mime: blob.mime, data: view(blob.data) };
});
const hashBytes = (raw) => createHash("sha256").update(raw).digest("hex");
const enabled = gen(function* () {
  const flag = yield* serviceOption(Service);
  if (isNone(flag)) return false;
  return yield* flag.value.enabled("media_blob");
});
const enabledFor = (instances, session) => enabled$1("media_blob").pipe(
  instances.provide(session),
  catchCause(
    (cause) => hasInterrupts(cause) ? failCause(fromReasons(cause.reasons.filter(isInterruptReason))) : logWarning("could not resolve experimental.media_blob; keeping media inline", { cause }).pipe(
      as(false)
    )
  )
);
const ForkMedia = Reference("@opencode/SessionBlob/ForkMedia", { defaultValue: () => false });
const DATA_URI = /^data:[^,]*;base64,(.*)$/s;
function take(pending, raw, mime) {
  const hash = hashBytes(raw);
  if (!pending.has(hash)) pending.set(hash, { hash, mime, bytes: raw.byteLength, data: raw });
  return ref(hash);
}
function fileRef(pending, file) {
  if (isFileRef(file)) return file;
  const { data, ...rest } = file;
  return { ...rest, uri: take(pending, Buffer.from(data, "base64"), file.mime) };
}
function toolRef(pending, item) {
  if (item.type !== "file") return item;
  const data = DATA_URI.exec(item.uri)?.[1];
  return data === void 0 ? item : { ...item, uri: take(pending, Buffer.from(data, "base64"), item.mime) };
}
function toolPartRefs(pending, part) {
  if (part.type !== "tool" || part.state.status !== "completed" && part.state.status !== "error") return part;
  const content = part.state.content;
  if (!content) return part;
  return { ...part, state: { ...part.state, content: map(content, (item) => toolRef(pending, item)) } };
}
const save = fnUntraced(function* (db, blobs) {
  for (const batch of insertBatches(BlobTable, blobs))
    yield* db.insert(BlobTable).values(batch).onConflictDoNothing().run().pipe(orDie);
});
const externalizePayload = fnUntraced(function* (db, input) {
  if (input.files === void 0 || !(yield* enabled)) return input;
  const pending = /* @__PURE__ */ new Map();
  const files = input.files.map((file) => fileRef(pending, file));
  if (pending.size === 0) return input;
  yield* save(db, [...pending.values()]);
  return { ...input, files };
});
const externalize = fnUntraced(function* (db, message) {
  if (message.type === "user") return yield* externalizePayload(db, message);
  if (message.type !== "assistant" || !(yield* enabled)) return message;
  const pending = /* @__PURE__ */ new Map();
  const content = message.content.map((part) => toolPartRefs(pending, part));
  if (pending.size === 0) return message;
  yield* save(db, [...pending.values()]);
  return { ...message, content };
});
const externalizePart = fnUntraced(function* (db, part) {
  if (!(yield* enabled)) return part;
  const pending = /* @__PURE__ */ new Map();
  const stored = toolPartRefs(pending, part);
  if (pending.size === 0) return part;
  yield* save(db, [...pending.values()]);
  return stored;
});
const hashesOf = (data) => {
  const hashes = /* @__PURE__ */ new Set();
  collect(data, hashes);
  return hashes;
};
function storedPartRefs(pending, part) {
  if (part.type !== "tool" || part.state.status !== "completed" && part.state.status !== "error") return part;
  const content = part.state.content;
  if (!content?.some((item) => item.type === "file" && DATA_URI.test(item.uri))) return part;
  return { ...part, state: { ...part.state, content: map(content, (item) => toolRef(pending, item)) } };
}
function split(data) {
  const pending = /* @__PURE__ */ new Map();
  const stored = "files" in data && data.files?.some((file) => !isFileRef(file)) ? { ...data, files: data.files.map((file) => fileRef(pending, file)) } : "content" in data ? { ...data, content: data.content.map((part) => storedPartRefs(pending, part)) } : "type" in data && data.type === "tool" ? storedPartRefs(pending, data) : data;
  const result = pending.size > 0 ? stored : data;
  return { data: result, moved: pending.size > 0, blobs: [...pending.values()], hashes: hashesOf(result) };
}
const externalizeRow = fnUntraced(function* (db, data) {
  const result = split(data);
  if (!result.moved) return data;
  yield* save(db, result.blobs);
  return result.data;
});
const recordRefs = fnUntraced(function* (db, owner, data) {
  yield* recordHashes(db, owner, hashesOf(data));
});
const recordHashes = fnUntraced(function* (db, owner, hashes) {
  const found = [];
  for (const batch of batches([...hashes], 1))
    found.push(
      ...yield* db.select({ hash: BlobTable.hash }).from(BlobTable).where(inArray(BlobTable.hash, batch)).all().pipe(orDie)
    );
  const refs = found.map(({ hash }) => ({
    session_id: owner.sessionID,
    message_id: owner.messageID,
    hash,
    seq: owner.seq
  }));
  for (const batch of insertBatches(BlobRefTable, refs, 1))
    yield* db.insert(BlobRefTable).values(batch).onConflictDoUpdate({
      target: [BlobRefTable.session_id, BlobRefTable.message_id, BlobRefTable.hash],
      set: { seq: owner.seq }
    }).run().pipe(orDie);
});
const syncRefs = fnUntraced(function* (db, owner, data) {
  yield* recordRefs(db, owner, data);
  const present = hashesOf(data);
  const own = [eq(BlobRefTable.session_id, owner.sessionID), eq(BlobRefTable.message_id, owner.messageID)];
  if (present.size === 0) return yield* release(db, ...own);
  const stale = (yield* db.select({ hash: BlobRefTable.hash }).from(BlobRefTable).where(and(...own)).all().pipe(orDie)).flatMap((ref) => present.has(ref.hash) ? [] : [ref.hash]);
  for (const batch of batches(stale, 1, own.length))
    yield* release(db, ...own, inArray(BlobRefTable.hash, batch));
});
const release = fnUntraced(function* (db, ...where) {
  const released = yield* db.delete(BlobRefTable).where(and(...where)).returning({ hash: BlobRefTable.hash }).all().pipe(orDie);
  for (const batch of batches([...new Set(released.map((ref) => ref.hash))], 1))
    yield* db.delete(BlobTable).where(
      and(
        inArray(BlobTable.hash, batch),
        notExists(
          db.select({ one: sql`1` }).from(BlobRefTable).where(eq(BlobRefTable.hash, BlobTable.hash))
        )
      )
    ).run().pipe(orDie);
});
const releaseMessage = (db, sessionID, messageID) => release(db, eq(BlobRefTable.session_id, sessionID), eq(BlobRefTable.message_id, messageID));
const releaseFrom = (db, sessionID, seq) => release(db, eq(BlobRefTable.session_id, sessionID), gte(BlobRefTable.seq, seq));
const releaseSession = (db, sessionID) => release(db, eq(BlobRefTable.session_id, sessionID));

export { ForkMedia, describe, enabled, enabledFor, externalize, externalizePart, externalizePayload, externalizeRow, hashBytes, hydrate, hydrateInbox, keepInboxRefs, keepRefs, read, recordHashes, recordRefs, releaseFrom, releaseMessage, releaseSession, save, split, syncRefs };
