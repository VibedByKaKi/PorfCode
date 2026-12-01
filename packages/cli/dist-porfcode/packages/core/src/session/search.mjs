import * as SessionSearch from "./search.mjs";
import { sql } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/sql.mjs';
import { and, inArray, eq, lt, gt, isNull } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/conditions.mjs';
import { desc, asc } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/select.mjs';
import { makeGlobalNode } from '../../../util/src/effect/app-node.mjs';
import { optional } from '../../../schema/src/schema.mjs';
import '../../../schema/src/project.mjs';
import { ID } from '../../../schema/src/session.mjs';
import { node as node$1, Service as Service$1 } from '../database/database.mjs';
import { decodeMessageRowsWithRefs } from './history.mjs';
import { ID as ID$1 } from '../../../schema/src/session-message.mjs';
import { foldText, isQueryError, MaxText } from './search-index.mjs';
import { SessionTable, SessionMessageTable } from './sql.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fn, fnUntraced, orDie, catch as catch_, die, fail, forEach, map, orElseSucceed } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Service as Service$2 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { TaggedError, String, Struct, Array as ArraySchema, NullOr, Number, Union } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { formatIso, makeUnsafe } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/DateTime.mjs';

const SNIPPET_CONTEXT = 120;
const TOOL_SUMMARY_INPUT = 120;
const MAX_MATCHES_PER_SESSION = 3;
const VISIBLE_TYPES = ["user", "assistant", "compaction", "shell", "synthetic", "skill"];
const VISIBLE_WITH_SYSTEM = [...VISIBLE_TYPES, "system"];
class IndexUnavailableError extends TaggedError()(
  "SessionSearch.IndexUnavailableError",
  {
    reason: String
  }
) {
  get message() {
    return this.reason;
  }
}
class SessionNotFoundError extends TaggedError()(
  "SessionSearch.SessionNotFoundError",
  {
    sessionID: ID
  }
) {
  get message() {
    return `Session not found: ${this.sessionID}`;
  }
}
class MessageNotFoundError extends TaggedError()(
  "SessionSearch.MessageNotFoundError",
  {
    sessionID: ID,
    messageID: ID$1
  }
) {
  get message() {
    return `Message ${this.messageID} not found in session ${this.sessionID}`;
  }
}
const SessionSummary = Struct({
  sessionID: ID,
  title: String,
  directory: String,
  created: String,
  updated: String,
  parentID: ID.pipe(optional)
});
const Match = Struct({
  messageID: ID$1.pipe(optional),
  type: String,
  time: String,
  snippet: String
});
const SearchResult = Struct({
  sessionID: ID,
  title: String,
  directory: String,
  created: String,
  updated: String,
  parentID: ID.pipe(optional),
  matches: ArraySchema(Match)
});
const SearchOutput = Struct({
  next: NullOr(Number).pipe(optional),
  results: ArraySchema(SearchResult).pipe(optional),
  sessions: ArraySchema(SessionSummary).pipe(optional)
});
const CallDetail = Struct({
  name: String,
  status: String,
  error: String.pipe(optional),
  input: String.pipe(optional),
  output: String.pipe(optional)
});
const ReadMessage = Struct({
  messageID: ID$1,
  type: String,
  time: String,
  text: String.pipe(optional),
  calls: ArraySchema(Union([String, CallDetail])).pipe(optional)
});
const ReadOutput = Struct({
  session: SessionSummary,
  older: ID$1.pipe(optional),
  newer: ID$1.pipe(optional),
  messages: ArraySchema(ReadMessage)
});
class Service extends Service$2()("@opencode/SessionSearch") {
}
const layer = effect(
  Service,
  gen(function* () {
    const db = (yield* Service$1).db;
    const search = fn("SessionSearch.search")(function* (input = {}) {
      const query = input.query?.trim();
      if (!query) return yield* listSessions(db, input);
      return yield* searchSessions(db, { ...input, query });
    });
    const read = fn("SessionSearch.read")(function* (input) {
      return yield* readSession(db, input);
    });
    return Service.of({ search, read });
  })
);
const node = makeGlobalNode({
  service: Service,
  layer,
  deps: [node$1]
});
const listSessions = fnUntraced(function* (db, input) {
  const limit = clamp(input.limit ?? 20, 1, 100);
  const offset = Math.max(0, input.offset ?? 0);
  const conditions = sessionConditions({
    sessionID: input.sessionID,
    projectID: input.sessionID ? void 0 : input.projectID,
    directory: input.directory,
    subagents: input.sessionID ? true : input.subagents ?? false
  });
  const rows = yield* db.select().from(SessionTable).where(conditions.length > 0 ? and(...conditions) : void 0).orderBy(desc(SessionTable.time_updated), desc(SessionTable.id)).limit(limit + 1).offset(offset).all().pipe(orDie);
  return {
    sessions: rows.slice(0, limit).map(toSummary),
    next: rows.length > limit ? offset + limit : null
  };
});
const searchSessions = fnUntraced(function* (db, input) {
  const folded = foldText(input.query);
  const fallback = plainOrQuery(folded);
  if (!fallback) return { results: [] };
  const limit = clamp(input.limit ?? 5, 1, 20);
  const hitLimit = Math.min(400, Math.max(100, limit * 20));
  const filters = sessionConditions({
    sessionID: input.sessionID,
    projectID: input.sessionID ? void 0 : input.projectID,
    directory: input.directory,
    subagents: input.sessionID ? true : input.subagents ?? true
  });
  const runMatch = (expression) => db.all(sql`
      SELECT d.source_id AS source_id, d.session_id AS session_id,
        bm25(session_search, 3.0, 2.0, 1.5, 1.0) AS score
      FROM session_search
      JOIN session_search_document AS d ON d.id = session_search.rowid
      JOIN session_v2 ON session_v2.id = d.session_id
      WHERE session_search MATCH ${expression}${filters.length > 0 ? sql` AND ${and(...filters)}` : sql``}
      ORDER BY score
      LIMIT ${hitLimit}
    `);
  const raw = hasFtsSyntax(folded) ? folded : fallback;
  const hits = yield* runMatch(raw).pipe(
    catch_((error) => {
      if (!isQueryError(error)) return die(error);
      if (raw !== fallback) {
        return runMatch(fallback).pipe(
          catch_((retryError) => {
            if (!isQueryError(retryError)) return die(retryError);
            return fail(new IndexUnavailableError({ reason: "Session search index is unavailable." }));
          })
        );
      }
      return fail(new IndexUnavailableError({ reason: "Session search index is unavailable." }));
    })
  );
  const grouped = /* @__PURE__ */ new Map();
  for (const hit of hits) {
    const sessionID = ID.make(hit.session_id);
    const list = grouped.get(sessionID);
    if (list) {
      if (list.length < MAX_MATCHES_PER_SESSION && !list.includes(hit.source_id)) list.push(hit.source_id);
      continue;
    }
    if (grouped.size >= limit) continue;
    grouped.set(sessionID, [hit.source_id]);
  }
  if (grouped.size === 0) return { results: [] };
  const sessionIDs = Array.from(grouped.keys());
  const sessionMap = new Map(
    (yield* db.select().from(SessionTable).where(inArray(SessionTable.id, sessionIDs)).all().pipe(orDie)).map(
      (row) => [row.id, row]
    )
  );
  const messageIDs = Array.from(grouped.entries()).flatMap(
    ([sessionID, sources]) => sources.flatMap((source) => source === sessionID ? [] : [ID$1.make(source)])
  );
  const messageRows = yield* db.select().from(SessionMessageTable).where(inArray(SessionMessageTable.id, messageIDs)).all().pipe(orDie);
  const messageMap = new Map((yield* decodeWindowRows(db, messageRows)).map((decoded) => [decoded.row.id, decoded]));
  const results = [];
  for (const [sessionID, sources] of grouped) {
    const session = sessionMap.get(sessionID);
    if (!session) continue;
    const matches = [];
    for (const source of sources) {
      if (source === sessionID) {
        if (!session.title) continue;
        matches.push({
          type: "title",
          time: formatTime(session.time_created),
          snippet: makeSnippet(session.title, input.query)
        });
        continue;
      }
      const decoded = messageMap.get(ID$1.make(source));
      if (!decoded) continue;
      const text = extractIndexedText(decoded.message);
      if (!text) continue;
      matches.push({
        messageID: decoded.row.id,
        type: decoded.row.type,
        time: formatTime(decoded.row.time_created),
        snippet: makeSnippet(text, input.query)
      });
    }
    if (matches.length === 0) continue;
    const summary = toSummary(session);
    results.push({ ...summary, matches });
  }
  return { results };
});
const readSession = fnUntraced(function* (db, input) {
  const session = yield* db.select().from(SessionTable).where(eq(SessionTable.id, input.sessionID)).get().pipe(orDie);
  if (!session) return yield* new SessionNotFoundError({ sessionID: input.sessionID });
  const full = input.full === true;
  const visible = full ? VISIBLE_WITH_SYSTEM : VISIBLE_TYPES;
  const filter = and(eq(SessionMessageTable.session_id, input.sessionID), inArray(SessionMessageTable.type, visible));
  const limit = clamp(input.limit ?? 7, 1, 50);
  const direction = input.direction ?? "around";
  const older = (seq, count) => db.select().from(SessionMessageTable).where(seq === void 0 ? filter : and(filter, lt(SessionMessageTable.seq, seq))).orderBy(desc(SessionMessageTable.seq)).limit(count + 1).all().pipe(orDie);
  const newer = (seq, count) => db.select().from(SessionMessageTable).where(seq === void 0 ? filter : and(filter, gt(SessionMessageTable.seq, seq))).orderBy(asc(SessionMessageTable.seq)).limit(count + 1).all().pipe(orDie);
  const anchor = input.messageID ? yield* db.select().from(SessionMessageTable).where(and(eq(SessionMessageTable.session_id, input.sessionID), eq(SessionMessageTable.id, input.messageID))).get().pipe(orDie) : void 0;
  if (input.messageID && !anchor)
    return yield* new MessageNotFoundError({ sessionID: input.sessionID, messageID: input.messageID });
  if (anchor && direction === "around") {
    const beforeCount = Math.floor((limit - 1) / 2);
    const afterCount = limit - 1 - beforeCount;
    const before = yield* older(anchor.seq, beforeCount);
    const after = yield* newer(anchor.seq, afterCount);
    const rows2 = [...before.slice(0, beforeCount).toReversed(), anchor, ...after.slice(0, afterCount)];
    return formatReadOutput(
      session,
      yield* decodeWindowRows(db, rows2),
      full,
      before.length > beforeCount ? rows2[0]?.id : void 0,
      after.length > afterCount ? rows2.at(-1)?.id : void 0
    );
  }
  if (direction === "after") {
    const rows2 = yield* newer(anchor?.seq, limit);
    const page2 = rows2.slice(0, limit);
    return formatReadOutput(
      session,
      yield* decodeWindowRows(db, page2),
      full,
      anchor ? page2[0]?.id ?? anchor.id : void 0,
      rows2.length > limit ? page2.at(-1)?.id : void 0
    );
  }
  const rows = yield* older(anchor?.seq, limit);
  const page = rows.slice(0, limit).toReversed();
  return formatReadOutput(
    session,
    yield* decodeWindowRows(db, page),
    full,
    rows.length > limit ? page[0]?.id : void 0,
    anchor ? page.at(-1)?.id ?? anchor.id : void 0
  );
});
const decodeWindowRows = (db, rows) => forEach(
  rows,
  (row) => decodeMessageRowsWithRefs(db, [row]).pipe(
    map(([message]) => message ? [{ row, message }] : []),
    orElseSucceed(() => [])
  )
).pipe(map((decoded) => decoded.flat()));
function formatReadOutput(session, rows, full, older, newer) {
  return {
    session: toSummary(session),
    ...older === void 0 ? {} : { older },
    ...newer === void 0 ? {} : { newer },
    messages: rows.map((entry) => formatMessage(entry.row, entry.message, full))
  };
}
function formatMessage(row, message, full) {
  const base = {
    messageID: row.id,
    type: row.type,
    time: formatTime(row.time_created)
  };
  if (message.type === "user" || message.type === "synthetic" || message.type === "system" || message.type === "skill") {
    const text = nonEmpty(message.text);
    if (text !== void 0) base.text = text;
    return base;
  }
  if (message.type === "compaction") {
    const raw = message.status === "completed" ? message.summary : message.status === "failed" ? message.error.message : "(compaction running)";
    const text = nonEmpty(raw);
    if (text !== void 0) base.text = text;
    return base;
  }
  if (message.type === "shell") {
    const raw = full && message.output?.output ? `$ ${message.command}
${message.output.output}` : `$ ${message.command}`;
    const text = nonEmpty(raw);
    if (text !== void 0) base.text = text;
    return base;
  }
  if (message.type === "assistant") {
    const joined = message.content.flatMap((part) => part.type === "text" && part.text.trim() ? [part.text] : []).join("\n\n");
    const text = nonEmpty(joined);
    if (text !== void 0) base.text = text;
    const calls = message.content.flatMap(
      (part) => part.type === "tool" ? [formatCall(part, full)] : []
    );
    if (calls.length > 0) base.calls = calls;
    return base;
  }
  return base;
}
function formatCall(part, full) {
  const inputText = part.state.status === "streaming" ? part.state.input : JSON.stringify(part.state.input);
  if (!full) {
    const args = cap(inputText, TOOL_SUMMARY_INPUT) ?? "";
    const suffix = part.state.status === "error" ? " → error" : "";
    return `${part.name}(${args})${suffix}`;
  }
  const detail = { name: part.name, status: part.state.status };
  const input = nonEmpty(inputText);
  if (input !== void 0) detail.input = input;
  if (part.state.status === "completed") {
    const output = nonEmpty(toolContentText(part.state.content));
    if (output !== void 0) detail.output = output;
  }
  if (part.state.status === "error") {
    const error = nonEmpty(part.state.error.message);
    if (error !== void 0) detail.error = error;
    if (part.state.content) {
      const output = nonEmpty(toolContentText(part.state.content));
      if (output !== void 0) detail.output = output;
    }
  }
  return detail;
}
function toolContentText(content) {
  return content.map((item) => item.type === "text" ? item.text : `[file: ${item.name ?? item.mime}]`).join("\n");
}
function extractIndexedText(message) {
  if (message.type === "user") return message.text.slice(0, MaxText);
  if (message.type === "compaction" && message.status === "completed")
    return message.summary.slice(0, MaxText);
  if (message.type === "assistant")
    return message.content.flatMap((part) => part.type === "text" && part.text.trim() ? [part.text.slice(0, MaxText)] : []).join("\n\n").slice(0, MaxText);
  return "";
}
function toSummary(row) {
  const summary = {
    sessionID: row.id,
    title: row.title || "(untitled)",
    directory: row.directory,
    created: formatTime(row.time_created),
    updated: formatTime(row.time_updated)
  };
  if (row.parent_id !== null) summary.parentID = row.parent_id;
  return summary;
}
function formatTime(ms) {
  return formatIso(makeUnsafe(ms)).slice(0, 16).replace("T", " ");
}
function sessionConditions(input) {
  const conditions = [];
  if (input.sessionID) conditions.push(eq(SessionTable.id, input.sessionID));
  if (input.projectID) conditions.push(eq(SessionTable.project_id, input.projectID));
  if (input.directory) {
    const dir = normalizeDir(input.directory);
    const prefix = dir === "/" ? "/%" : `${escapeLike(dir)}/%`;
    conditions.push(sql`(${SessionTable.directory} = ${dir} OR ${SessionTable.directory} LIKE ${prefix} ESCAPE '\\')`);
  }
  if (!input.subagents) conditions.push(isNull(SessionTable.parent_id));
  return conditions;
}
function normalizeDir(directory) {
  const slashed = directory.trim().replaceAll("\\", "/").replace(/\/+$/, "");
  return slashed || "/";
}
function escapeLike(value) {
  return value.replaceAll("\\", "\\\\").replaceAll("%", "\\%").replaceAll("_", "\\_");
}
function hasFtsSyntax(query) {
  return /["*]|\b(?:AND|OR|NOT)\b/.test(query);
}
function plainOrQuery(folded) {
  const terms = folded.split(/\s+/).flatMap((raw) => {
    const cleaned = raw.replaceAll('"', "");
    if (!/[\p{L}\p{N}]/u.test(cleaned)) return [];
    return [`"${cleaned}"`];
  });
  return terms.length > 0 ? terms.join(" OR ") : void 0;
}
function makeSnippet(text, query) {
  const { normalized, offsets } = normalizeWithOffsets(text);
  const terms = Array.from(
    new Set(
      normalizeText(query).split(/[^\p{L}\p{N}]+/u).filter((term) => term.length > 0 && term !== "and" && term !== "or" && term !== "not")
    )
  ).toSorted((a, b) => b.length - a.length);
  const exact = terms.map((term) => normalized.indexOf(term)).find((at) => at >= 0);
  const stemmed = exact !== void 0 ? exact : terms.map((term) => normalized.indexOf(stemPrefix(term))).find((at) => at >= 0);
  const origin = stemmed !== void 0 ? offsets[stemmed] ?? 0 : 0;
  const start = Math.max(0, origin - SNIPPET_CONTEXT);
  const end = Math.min(text.length, origin + SNIPPET_CONTEXT);
  const body = text.slice(start, end).replace(/\s+/g, " ").trim();
  return `${start > 0 ? "…" : ""}${body}${end < text.length ? "…" : ""}`;
}
function stemPrefix(term) {
  const stripped = term.replace(
    /(?:ies|ing|ed|es|s|ly|er|est|tion|ment|ness)$/,
    (suffix) => term.length - suffix.length >= 3 ? "" : suffix
  );
  const base = stripped.length >= 4 ? stripped.replace(/([bcdfghjklmnpqrstvwxyz])\1$/, "$1") : stripped;
  return base.slice(0, Math.max(3, base.length));
}
function normalizeText(value) {
  return foldText(value).normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}
function normalizeWithOffsets(value) {
  let normalized = "";
  const offsets = [];
  let offset = 0;
  for (const char of value) {
    const piece = normalizeText(char);
    for (let j = 0; j < piece.length; j++) {
      normalized += piece[j];
      offsets.push(offset);
    }
    offset += char.length;
  }
  return { normalized, offsets };
}
function nonEmpty(text) {
  return text ? text : void 0;
}
function cap(text, max) {
  if (!text) return void 0;
  if (text.length <= max) return text;
  return `${text.slice(0, max)}… [${text.length - max} more chars]`;
}
function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export { CallDetail, IndexUnavailableError, Match, MessageNotFoundError, ReadMessage, ReadOutput, SearchOutput, SearchResult, Service, SessionNotFoundError, SessionSummary, layer, node };
