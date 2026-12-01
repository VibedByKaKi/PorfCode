import * as SessionSearchIndex from "./search-index.mjs";
import { sql } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/sql.mjs';
import { eq } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/conditions.mjs';
import { isSqlError } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/sql/SqlError.mjs';
import { KVTable } from '../kv/sql.mjs';
import '../../../schema/src/session-message.mjs';
import { orDie, fn, gen, map, fnUntraced, as, catch as catch_, die, succeed } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { squash, isCause } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';
import { getOrUndefined } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { encodeSync, decodeUnknownOption, Struct, Number, optional, String as String$1, Literals } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { hasProperty } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Predicate.mjs';

const Version = 1;
const MessageTypes = {
  user: true,
  assistant: true,
  compaction: true,
  "agent-switched": false,
  "model-switched": false,
  "location-switched": false,
  synthetic: false,
  system: false,
  skill: false,
  shell: false,
  idle: false
};
const MaxText = 64 * 1024;
const MaxChunkBytes = 1024 * 1024;
const ChunkLimit = 50;
const State = Struct({
  version: Number,
  layout: Literals(["compact", "text"]),
  status: Literals(["building", "done", "failed"]),
  /** Titles go first, ascending ID (newest first); then messages, descending ID (newest first). */
  phase: Literals(["titles", "messages"]),
  after: optional(String$1),
  /** Sessions and messages visited, of `total` counted when the build started. */
  processed: Number,
  total: Number,
  skipped: Number,
  error: optional(String$1)
});
const ensure = fn("SessionSearchIndex.ensure")(function* (db) {
  const objects = yield* db.all(
    sql`SELECT name FROM sqlite_master WHERE name GLOB 'session_search*' AND type IN ('table', 'view', 'trigger')`
  ).pipe(orDie);
  const names = new Set(objects.map((object) => object.name));
  const unsupported = yield* probe(db, names.has("session_search"));
  if (unsupported) return { status: "unsupported", reason: unsupported };
  const before = yield* readState(db).pipe(orDie);
  if (before && before.version > Version) return { status: "newer" };
  if (current(before) && expected(before.layout).every((name) => names.has(name)))
    return { status: "ready", state: before };
  const kept = current(before) && (yield* creatable(db, before.layout)) === void 0 ? before.layout : void 0;
  const layout = kept ?? (yield* pick(db));
  if (typeof layout !== "string") return { status: "unsupported", reason: layout.reason };
  return yield* immediate(
    db,
    gen(function* () {
      const state2 = yield* readState(db);
      if (state2 && state2.version > Version) return { status: "newer" };
      const present = new Set(
        (yield* db.all(sql`SELECT name FROM sqlite_master WHERE name GLOB 'session_search*'`)).map(
          (row) => row.name
        )
      );
      if (state2 && current(state2) && state2.layout === layout && expected(layout).every((name) => present.has(name)))
        return { status: "ready", state: state2 };
      yield* reset(db, layout);
      const next = {
        version: Version,
        layout,
        status: "building",
        phase: "titles",
        processed: 0,
        total: yield* total(db),
        skipped: 0
      };
      yield* writeState(db, next);
      return { status: "ready", state: next };
    })
  );
});
const buildChunk = fn("SessionSearchIndex.buildChunk")(function* (db, options = {}) {
  const limit = options.limit ?? ChunkLimit;
  return yield* immediate(
    db,
    gen(function* () {
      const state2 = yield* readState(db);
      if (!current(state2) || state2.status !== "building") return { done: true };
      const counted = (visited) => options.skip ? { processed: state2.processed + visited, skipped: state2.skipped + visited } : { processed: state2.processed + visited };
      if (state2.phase === "titles") {
        const after = state2.after === void 0 ? sql`1 = 1` : sql`id > ${state2.after}`;
        const rows = yield* db.all(
          sql`SELECT id FROM session_v2 WHERE ${after} ORDER BY id LIMIT ${limit}`
        );
        const last2 = rows.at(-1)?.id;
        if (rows.length > 0 && !options.skip)
          yield* reindexBatch(
            db,
            state2.layout,
            rows.map((row) => ({ id: row.id, session: row.id }))
          );
        yield* writeState(db, {
          ...state2,
          ...counted(rows.length),
          ...rows.length < limit ? { phase: "messages", after: void 0 } : { after: last2 }
        });
        return { done: false };
      }
      const size = sql.raw(state2.layout === "compact" ? "octet_length" : "length");
      const before = state2.after === void 0 ? sql`1 = 1` : sql`id < ${state2.after}`;
      const candidates = yield* db.all(sql`
        SELECT message.id, message.session_id AS session,
          CASE WHEN message.type IN (${sql.raw(Indexed)}) THEN 1 ELSE 0 END AS indexed,
          CASE WHEN message.type IN (${sql.raw(Indexed)}) THEN ${size}(message.data) + coalesce((
            SELECT sum(${size}(part.data)) FROM session_part AS part WHERE part.message_id = message.id
          ), 0) ELSE 0 END AS bytes
        FROM session_message AS message WHERE ${before}
        ORDER BY message.id DESC LIMIT ${limit}
      `);
      const picked = budget(candidates);
      const last = picked.at(-1)?.id;
      const indexed = picked.filter((row) => row.indexed === 1);
      if (indexed.length > 0 && !options.skip) yield* reindexBatch(db, state2.layout, indexed);
      const done = last === void 0 || candidates.length < limit && picked.length === candidates.length;
      yield* writeState(db, { ...state2, ...counted(picked.length), ...done ? { status: "done" } : { after: last } });
      return { done };
    })
  );
});
const fail = (db, error) => update(db, (state2) => state2.status === "building" ? { ...state2, status: "failed", error } : void 0);
const retry = (db) => update(
  db,
  (state2) => state2.status === "failed" ? { ...state2, status: "building", phase: "titles", after: void 0, processed: 0, skipped: 0, error: void 0 } : void 0
);
const state = (db) => readState(db).pipe(orDie);
const isBusy = (cause) => {
  const code = primaryCode(sqlError(squash(cause))?.reason);
  return code === 5 || code === 6;
};
const Columns = "title, summary, user_text, assistant_text";
const Tokenizer = "tokenize='porter unicode61 remove_diacritics 2'";
const Indexed = Object.entries(MessageTypes).filter((entry) => entry[1]).map((entry) => `'${entry[0]}'`).join(", ");
const Folds = [
  ["đ", "d"],
  ["Đ", "D"],
  ["ð", "d"],
  ["Ð", "D"],
  ["ł", "l"],
  ["Ł", "L"],
  ["ø", "o"],
  ["Ø", "O"],
  ["ħ", "h"],
  ["Ħ", "H"],
  ["ı", "i"],
  ["ŋ", "n"],
  ["Ŋ", "N"],
  ["ß", "ss"],
  ["æ", "ae"],
  ["Æ", "AE"],
  ["œ", "oe"],
  ["Œ", "OE"],
  ["þ", "th"],
  ["Þ", "TH"]
];
const fold = (column) => `${Folds.reduce((text, [from, to]) => `replace(${text}, '${from}', '${to}')`, column)} AS ${column}`;
const foldText = (value) => Folds.reduce((text, [from, to]) => text.replaceAll(from, to), value);
const SourceView = `CREATE VIEW session_search_source AS
SELECT source_id, session_id, ${fold("title")}, ${fold("summary")}, ${fold("user_text")}, ${fold("assistant_text")} FROM (
  SELECT id AS source_id, id AS session_id, substr(title, 1, ${MaxText}) AS title, NULL AS summary, NULL AS user_text, NULL AS assistant_text
  FROM session_v2 WHERE trim(coalesce(title, '')) <> ''
  UNION ALL
  SELECT m.id, m.session_id, NULL,
    CASE WHEN m.type = 'compaction' AND json_extract(m.data, '$.status') = 'completed'
      THEN nullif(substr(json_extract(m.data, '$.summary'), 1, ${MaxText}), '') END,
    CASE WHEN m.type = 'user' THEN nullif(substr(json_extract(m.data, '$.text'), 1, ${MaxText}), '') END,
    CASE WHEN m.type = 'assistant' AND json_extract(m.data, '$.time.completed') IS NOT NULL THEN substr((
      SELECT group_concat(t, char(10) || char(10)) FROM (
        SELECT 0 AS o, p.ordinal AS k, substr(json_extract(p.data, '$.text'), 1, ${MaxText}) AS t
        FROM session_part AS p WHERE p.message_id = m.id AND p.type = 'text' AND json_valid(p.data)
        UNION ALL
        SELECT 1, c.key, substr(json_extract(m.data, c.fullkey || '.text'), 1, ${MaxText})
        FROM json_each(m.data, '$.content') AS c WHERE json_extract(m.data, c.fullkey || '.type') = 'text'
        ORDER BY 1, 2
      ) WHERE trim(t) <> ''
    ), 1, ${MaxText}) END
  FROM session_message AS m
  WHERE m.type IN (${Indexed}) AND json_valid(m.data) AND json_type(m.data) = 'object'
) WHERE coalesce(title, summary, user_text, assistant_text) IS NOT NULL`;
const finished = (row) => `(${row}.type <> 'assistant' OR NOT json_valid(${row}.data) OR json_extract(${row}.data, '$.time.completed') IS NOT NULL)`;
const parentFinished = (row) => `EXISTS (SELECT 1 FROM session_message AS m WHERE m.id = ${row}.message_id AND m.type = 'assistant' AND json_valid(m.data) AND json_extract(m.data, '$.time.completed') IS NOT NULL)`;
const remove = (layout, id) => layout === "compact" ? `DELETE FROM session_search WHERE rowid = (SELECT id FROM session_search_document WHERE source_id = ${id});
       DELETE FROM session_search_document WHERE source_id = ${id};` : `DELETE FROM session_search_document WHERE source_id = ${id};`;
const reindex = (layout, id, session) => layout === "compact" ? `${remove("compact", id)}
       INSERT INTO session_search_document (source_id, session_id) VALUES (${id}, ${session});
       INSERT INTO session_search (rowid, ${Columns})
         SELECT document.id, source.title, source.summary, source.user_text, source.assistant_text
         FROM session_search_source AS source, session_search_document AS document
         WHERE source.source_id = ${id} AND document.source_id = ${id};` : `DELETE FROM session_search_document WHERE source_id = ${id};
       INSERT INTO session_search_document (source_id, session_id, ${Columns})
         SELECT source_id, session_id, ${Columns} FROM session_search_source WHERE source_id = ${id};`;
const sourceTriggers = (layout) => ({
  session_search_message_insert: `AFTER INSERT ON session_message WHEN NEW.type IN (${Indexed}) AND ${finished("NEW")} BEGIN ${reindex(layout, "NEW.id", "NEW.session_id")} END`,
  session_search_message_update: `AFTER UPDATE OF type, data ON session_message WHEN (NEW.type IN (${Indexed}) AND ${finished("NEW")}) OR (OLD.type IN (${Indexed}) AND NEW.type NOT IN (${Indexed})) BEGIN ${reindex(layout, "NEW.id", "NEW.session_id")} END`,
  session_search_message_delete: `AFTER DELETE ON session_message WHEN OLD.type IN (${Indexed}) BEGIN ${remove(layout, "OLD.id")} END`,
  session_search_part_insert: `AFTER INSERT ON session_part WHEN NEW.type = 'text' AND ${parentFinished("NEW")} BEGIN ${reindex(layout, "NEW.message_id", "NEW.session_id")} END`,
  session_search_part_update: `AFTER UPDATE OF type, data, ordinal ON session_part WHEN (NEW.type = 'text' OR OLD.type = 'text') AND ${parentFinished("NEW")} BEGIN ${reindex(layout, "NEW.message_id", "NEW.session_id")} END`,
  // In a cascade from session_message or session_v2, the parent row is already gone, so this is skipped and the
  // message's own trigger removes the entry.
  session_search_part_delete: `AFTER DELETE ON session_part WHEN OLD.type = 'text' AND EXISTS (SELECT 1 FROM session_v2 AS s WHERE s.id = OLD.session_id) AND ${parentFinished("OLD")} BEGIN ${reindex(layout, "OLD.message_id", "OLD.session_id")} END`,
  session_search_session_insert: `AFTER INSERT ON session_v2 WHEN trim(coalesce(NEW.title, '')) <> '' BEGIN ${reindex(layout, "NEW.id", "NEW.id")} END`,
  session_search_session_update: `AFTER UPDATE OF title ON session_v2 WHEN NEW.title IS NOT OLD.title BEGIN ${reindex(layout, "NEW.id", "NEW.id")} END`,
  session_search_session_delete: `AFTER DELETE ON session_v2 BEGIN ${remove(layout, "OLD.id")} END`
});
const fts = (name, layout) => layout === "compact" ? `CREATE VIRTUAL TABLE ${name} USING fts5(${Columns}, content='', contentless_delete=1, ${Tokenizer})` : `CREATE VIRTUAL TABLE ${name} USING fts5(${Columns}, content='session_search_document', content_rowid='id', ${Tokenizer})`;
const Layouts = {
  compact: {
    document: `CREATE TABLE session_search_document (id INTEGER PRIMARY KEY, source_id TEXT NOT NULL UNIQUE, session_id TEXT NOT NULL)`,
    triggers: {}
  },
  text: {
    document: `CREATE TABLE session_search_document (id INTEGER PRIMARY KEY, source_id TEXT NOT NULL UNIQUE, session_id TEXT NOT NULL, ${Columns})`,
    triggers: {
      // External content: removing an entry takes the text it was indexed with.
      session_search_document_insert: `AFTER INSERT ON session_search_document BEGIN
        INSERT INTO session_search (rowid, ${Columns}) VALUES (NEW.id, NEW.title, NEW.summary, NEW.user_text, NEW.assistant_text);
      END`,
      session_search_document_delete: `AFTER DELETE ON session_search_document BEGIN
        INSERT INTO session_search (session_search, rowid, ${Columns}) VALUES ('delete', OLD.id, OLD.title, OLD.summary, OLD.user_text, OLD.assistant_text);
      END`
    }
  }
};
const Tables = ["session_search", "session_search_document"];
const expected = (layout) => [
  ...Tables,
  "session_search_source",
  ...Object.keys(sourceTriggers(layout)),
  ...Object.keys(Layouts[layout].triggers)
];
const reindexBatch = fnUntraced(function* (db, layout, rows) {
  for (let start = 0; start < rows.length; start += ChunkLimit) {
    const batch = rows.slice(start, start + ChunkLimit);
    const ids = sql.join(
      batch.map((row) => sql`${row.id}`),
      sql`, `
    );
    if (layout === "text") {
      yield* db.run(sql`DELETE FROM session_search_document WHERE source_id IN (${ids})`);
      yield* db.run(sql`
        INSERT INTO session_search_document (source_id, session_id, ${sql.raw(Columns)})
        SELECT source_id, session_id, ${sql.raw(Columns)} FROM session_search_source WHERE source_id IN (${ids})
      `);
      continue;
    }
    const values = sql.join(
      batch.map((row) => sql`(${row.id}, ${row.session})`),
      sql`, `
    );
    yield* db.run(sql`
      DELETE FROM session_search WHERE rowid IN (SELECT id FROM session_search_document WHERE source_id IN (${ids}))
    `);
    yield* db.run(sql`DELETE FROM session_search_document WHERE source_id IN (${ids})`);
    yield* db.run(sql`INSERT INTO session_search_document (source_id, session_id) VALUES ${values}`);
    yield* db.run(sql`
      INSERT INTO session_search (rowid, ${sql.raw(Columns)})
      SELECT document.id, source.title, source.summary, source.user_text, source.assistant_text
      FROM session_search_source AS source
      JOIN session_search_document AS document ON document.source_id = source.source_id
      WHERE source.source_id IN (${ids})
    `);
  }
});
const reset = fnUntraced(function* (db, layout) {
  yield* unlink(db);
  for (const name of Tables) yield* db.run(`DROP TABLE IF EXISTS ${name}`);
  yield* db.run(Layouts[layout].document);
  yield* db.run(fts("session_search", layout));
  yield* link(db, layout);
});
const unlink = fnUntraced(function* (db) {
  const triggers = yield* db.all(
    sql`SELECT name FROM sqlite_master WHERE type = 'trigger' AND name GLOB 'session_search*'`
  );
  for (const row of triggers) yield* db.run(`DROP TRIGGER ${row.name}`);
  yield* db.run("DROP VIEW IF EXISTS session_search_source");
});
const link = fnUntraced(function* (db, layout) {
  yield* db.run(SourceView);
  for (const [name, body] of Object.entries({ ...Layouts[layout].triggers, ...sourceTriggers(layout) }))
    yield* db.run(`CREATE TRIGGER ${name} ${body}`);
});
const total = (db) => db.get(sql`SELECT (SELECT count(*) FROM session_v2) + (SELECT count(*) FROM session_message) AS count`).pipe(map((row) => row?.count ?? 0));
const immediate = (db, effect) => db.transaction(() => effect, { behavior: "immediate" }).pipe(orDie);
const probe = fnUntraced(function* (db, index) {
  const json = yield* db.all(
    sql.raw(
      `SELECT json_extract('{"a":[1]}', '$.a'), json_valid('{}'), json_type('{}'), (SELECT count(*) FROM json_each('[1]'))`
    )
  ).pipe(capability);
  if (json) return json.reason;
  if (!index) return void 0;
  return (yield* db.all(sql.raw("SELECT rowid FROM session_search WHERE rowid = 0")).pipe(capability))?.reason;
});
const pick = fnUntraced(function* (db) {
  if (!(yield* creatable(db, "compact"))) return "compact";
  return (yield* creatable(db, "text")) ?? "text";
});
const creatable = (db, layout) => db.transaction(
  () => gen(function* () {
    yield* db.run(fts("session_search_probe", layout));
    yield* db.run("DROP TABLE session_search_probe");
  }),
  { behavior: "immediate" }
).pipe(capability);
const isQueryError = (error) => {
  const native = sqlError(error)?.reason;
  return native?._tag === "UnknownError" && primaryCode(native) === 1;
};
const capability = (effect) => effect.pipe(
  as(void 0),
  catch_((error) => {
    if (!isQueryError(error)) return die(error);
    return succeed({ reason: String(sqlError(error)?.reason.cause) });
  })
);
const sqlError = (error) => {
  if (isSqlError(error)) return error;
  if (!hasProperty(error, "cause") || !isCause(error.cause)) return;
  const failure = squash(error.cause);
  return isSqlError(failure) ? failure : void 0;
};
const primaryCode = (reason) => {
  const cause = hasProperty(reason, "cause") ? reason.cause : void 0;
  const code = hasProperty(cause, "errcode") ? cause.errcode : hasProperty(cause, "errno") ? cause.errno : void 0;
  return typeof code === "number" ? code & 255 : void 0;
};
const StateKey = "session.search";
const decodeState = decodeUnknownOption(State);
const decodeVersion = decodeUnknownOption(Struct({ version: Number }));
const readState = (db) => db.select({ value: KVTable.value }).from(KVTable).where(eq(KVTable.key, StateKey)).get().pipe(
  map((row) => {
    if (!row) return void 0;
    return getOrUndefined(decodeState(row.value)) ?? getOrUndefined(decodeVersion(row.value));
  })
);
const current = (state2) => state2?.version === Version && "status" in state2;
const writeState = (db, state2) => {
  const value = encodeSync(State)(state2);
  return db.insert(KVTable).values({ key: StateKey, value }).onConflictDoUpdate({ target: KVTable.key, set: { value, time_updated: Date.now() } }).run();
};
const update = (db, change) => immediate(
  db,
  gen(function* () {
    const state2 = yield* readState(db);
    const next = current(state2) ? change(state2) : void 0;
    if (next) yield* writeState(db, next);
  })
);
const budget = (rows) => {
  const picked = [];
  let bytes = 0;
  for (const row of rows) {
    if (picked.length > 0 && bytes + row.bytes > MaxChunkBytes) break;
    picked.push(row);
    bytes += row.bytes;
  }
  return picked;
};

export { ChunkLimit, MaxChunkBytes, MaxText, MessageTypes, State, Version, buildChunk, current, ensure, fail, foldText, isBusy, isQueryError, retry, state };
