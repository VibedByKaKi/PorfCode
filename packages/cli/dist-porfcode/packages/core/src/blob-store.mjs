import * as BlobStore from "./blob-store.mjs";
import path__default from 'path';
import { eq, or, and, lt, gt } from '../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/conditions.mjs';
import { asc, desc } from '../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/select.mjs';
import '../../ai/src/decision.mjs';
import '../../ai/src/embedding.mjs';
import '../../ai/src/image.mjs';
import '../../ai/src/route/media.mjs';
import '../../ai/src/schema/ids.mjs';
import '../../ai/src/schema/options.mjs';
import '../../ai/src/schema/messages.mjs';
import '../../ai/src/schema/events.mjs';
import '../../ai/src/schema/errors.mjs';
import '../../ai/src/route/client.mjs';
import '../../ai/src/utils/json.mjs';
import '../../ai/src/protocols/shared.mjs';
import '../../ai/src/speech.mjs';
import '../../ai/src/transcription.mjs';
import '../../ai/src/video.mjs';
import '../../ai/src/ai.mjs';
import '../../ai/src/route/executor.mjs';
import '../../ai/src/media.mjs';
import '../../ai/src/generation.mjs';
import '../../ai/src/provider-error.mjs';
import { ListCursor as ListCursor$1, ID as ID$1, METADATA_LIMIT as METADATA_LIMIT$1 } from '../../schema/src/blob-store.mjs';
import { makeGlobalNode } from '../../util/src/effect/app-node.mjs';
import { FSUtil } from '../../util/src/fs-util.mjs';
import { node as node$2, Service as Service$1 } from '../../util/src/global.mjs';
import { node as node$1, Service as Service$2 } from './database/database.mjs';
import { BlobV2Table } from './blob-store/sql.mjs';
import { effect, succeed } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fn, orDie, mapError, orElseSucceed, ignore, fnUntraced, scoped, tap, sync, map, suspend, onError, all, withSpan, fail, succeed as succeed$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { orDie as orDie$1, runForEach, runCollect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { detectMediaType } from '../../ai/src/utils/media-type.mjs';
import { Service as Service$3 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { TaggedError, String as String$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const ID = ID$1;
const METADATA_LIMIT = METADATA_LIMIT$1;
const ListCursor = ListCursor$1;
class NotFoundError extends TaggedError()("BlobStore.NotFoundError", {
  id: String$1,
  message: String$1
}) {
}
class InvalidCursorError extends TaggedError()("BlobStore.InvalidCursorError", {
  message: String$1
}) {
}
class UnavailableError extends TaggedError()("BlobStore.UnavailableError", {
  message: String$1
}) {
}
const DIRECTORY = "blobs";
const LIST_LIMIT = 50;
class Service extends Service$3()("@opencode/BlobStore") {
}
const layer = effect(
  Service,
  gen(function* () {
    const fs = yield* FSUtil.Service;
    const global$1 = yield* Service$1;
    const db = (yield* Service$2).db;
    const directory = path__default.join(global$1.data, DIRECTORY);
    const file = (id) => path__default.join(directory, id);
    const missing = (id) => new NotFoundError({ id, message: `Blob not found: ${id}` });
    const readFile = (id, range) => fs.stream(file(id), { offset: range.offset, bytesToRead: range.length });
    const get = fn("BlobStore.get")(function* (id) {
      const row = yield* db.select().from(BlobV2Table).where(eq(BlobV2Table.id, id)).get().pipe(orDie);
      if (row === void 0) return yield* missing(id);
      return toInfo(row);
    });
    const list = fn("BlobStore.list")(function* (input = {}) {
      const anchor = input.cursor === void 0 ? void 0 : yield* ListCursor.parse(input.cursor).pipe(
        mapError(() => new InvalidCursorError({ message: "Invalid cursor" }))
      );
      const sessionID = anchor ? anchor.sessionID : input.sessionID;
      const previous = anchor?.direction === "previous";
      const after = anchor === void 0 ? void 0 : previous ? or(
        gt(BlobV2Table.time_created, anchor.time),
        and(eq(BlobV2Table.time_created, anchor.time), lt(BlobV2Table.id, anchor.id))
      ) : or(
        lt(BlobV2Table.time_created, anchor.time),
        and(eq(BlobV2Table.time_created, anchor.time), gt(BlobV2Table.id, anchor.id))
      );
      const rows = yield* db.select().from(BlobV2Table).where(and(sessionID === void 0 ? void 0 : eq(BlobV2Table.session_id, sessionID), after)).orderBy(
        ...previous ? [asc(BlobV2Table.time_created), desc(BlobV2Table.id)] : [desc(BlobV2Table.time_created), asc(BlobV2Table.id)]
      ).limit(input.limit ?? LIST_LIMIT).all().pipe(orDie);
      const data = (previous ? rows.toReversed() : rows).map(toInfo);
      const first = data[0];
      const last = data.at(-1);
      return {
        data,
        cursor: {
          previous: first ? ListCursor.make({ sessionID, time: first.time.created, id: first.id, direction: "previous" }) : void 0,
          next: last ? ListCursor.make({ sessionID, time: last.time.created, id: last.id, direction: "next" }) : void 0
        }
      };
    });
    const content = fn("BlobStore.content")(function* (id, range) {
      const info = yield* get(id);
      const wanted = range ?? { offset: 0, length: info.bytes };
      if (!(yield* fs.exists(file(id)).pipe(orElseSucceed(() => false)))) return yield* missing(id);
      return readFile(id, wanted).pipe(orDie$1);
    });
    const update = fn("BlobStore.update")(function* (id, patch) {
      if (patch.name === void 0 && patch.metadata === void 0) return yield* get(id);
      const row = yield* db.update(BlobV2Table).set({ name: patch.name, metadata: patch.metadata }).where(eq(BlobV2Table.id, id)).returning().get().pipe(orDie);
      if (row === void 0) return yield* missing(id);
      return toInfo(row);
    });
    const remove = fn("BlobStore.remove")(function* (id) {
      const removed = yield* db.delete(BlobV2Table).where(eq(BlobV2Table.id, id)).returning({ id: BlobV2Table.id }).get().pipe(orDie);
      if (removed === void 0) return yield* missing(id);
      yield* fs.remove(file(id), { force: true }).pipe(ignore);
    });
    const store = fnUntraced(function* (id, stream, options) {
      const part = file(id) + ".part";
      const unavailable = (cause) => new UnavailableError({ message: `Could not store blob ${id}: ${String(cause)}` });
      const bytes = yield* scoped(
        gen(function* () {
          yield* fs.makeDirectory(directory, { recursive: true }).pipe(mapError(unavailable));
          const handle = yield* fs.open(part, { flag: "w", mode: 384 }).pipe(mapError(unavailable));
          const written = { bytes: 0 };
          yield* stream.pipe(
            runForEach(
              (chunk) => handle.writeAll(chunk).pipe(
                mapError(unavailable),
                tap(() => sync(() => written.bytes += chunk.length))
              )
            )
          );
          yield* handle.sync.pipe(mapError(unavailable));
          return written.bytes;
        })
      );
      yield* fs.rename(part, file(id)).pipe(mapError(unavailable));
      const head = yield* readFile(id, { offset: 0, length: 64 }).pipe(
        runCollect,
        map((chunks) => Buffer.concat([...chunks])),
        mapError(unavailable)
      );
      const mime = detectMediaType(head) ?? options.mime ?? "application/octet-stream";
      const now = Date.now();
      const row = {
        id,
        session_id: options.sessionID ?? null,
        mime,
        bytes,
        name: options.name ?? null,
        // Read from the bytes in a follow-up; empty until then.
        width: null,
        height: null,
        duration_ms: null,
        metadata: null,
        time_created: now,
        time_updated: now
      };
      yield* db.insert(BlobV2Table).values(row).run().pipe(mapError(unavailable));
      return toInfo(row);
    });
    const write = (stream, options = {}) => suspend(() => {
      const id = ID.create();
      return store(id, stream, options).pipe(
        onError(
          () => all(
            [fs.remove(file(id) + ".part", { force: true }), fs.remove(file(id), { force: true })],
            { discard: true }
          ).pipe(ignore)
        )
      );
    }).pipe(withSpan("BlobStore.write"));
    return Service.of({ write, get, list, content, update, remove });
  })
);
function toInfo(row) {
  const base = {
    id: row.id,
    ...row.session_id === null ? {} : { sessionID: row.session_id },
    mime: row.mime,
    bytes: row.bytes,
    ...row.name === null ? {} : { name: row.name },
    ...row.metadata === null ? {} : { metadata: row.metadata },
    time: { created: row.time_created, updated: row.time_updated }
  };
  const size = row.width === null || row.height === null ? {} : { size: { width: row.width, height: row.height } };
  const duration = row.duration_ms === null ? {} : { durationMs: row.duration_ms };
  if (row.mime.startsWith("image/")) return { type: "image", ...base, ...size };
  if (row.mime.startsWith("video/")) return { type: "video", ...base, ...size, ...duration };
  if (row.mime.startsWith("audio/")) return { type: "audio", ...base, ...duration };
  return { type: "file", ...base };
}
succeed(
  Service,
  Service.of({
    write: () => fail(new UnavailableError({ message: "Blob storage is not supported in this runtime" })),
    get: (id) => fail(new NotFoundError({ id, message: `Blob not found: ${id}` })),
    list: () => succeed$1({ data: [], cursor: {} }),
    content: (id) => fail(new NotFoundError({ id, message: `Blob not found: ${id}` })),
    update: (id) => fail(new NotFoundError({ id, message: `Blob not found: ${id}` })),
    remove: (id) => fail(new NotFoundError({ id, message: `Blob not found: ${id}` }))
  })
);
const node = makeGlobalNode({
  service: Service,
  layer,
  deps: [node$1, FSUtil.node, node$2]
});

export { DIRECTORY, ID, InvalidCursorError, ListCursor, METADATA_LIMIT, NotFoundError, Service, UnavailableError, node };
