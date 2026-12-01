import * as SessionStats from "./stats.mjs";
import { sql } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/sql.mjs';
import { eq, and, lt, gte, inArray } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/conditions.mjs';
import { VariantID, ID } from '../../../schema/src/model.mjs';
import { USD } from '../../../schema/src/money.mjs';
import '../../../schema/src/project.mjs';
import { ID as ID$1 } from '../../../schema/src/provider.mjs';
import { versionedType } from '../../../schema/src/event.mjs';
import { UsageRecorded } from '../../../schema/src/session-event.mjs';
import '../../../schema/src/session-stats.mjs';
import { total } from '../../../schema/src/token-usage.mjs';
import { Service } from '../database/database.mjs';
import { batches } from '../database/batch.mjs';
import { EventTable } from '../event/sql.mjs';
import { SessionMessageTable, SessionTable, SessionPartTable } from './sql.mjs';
import { decodeUnknownOption, TaggedError, Finite } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, orDie, forEach, tap, sync, asVoid } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { isNone } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { makeUnsafe } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/DateTime.mjs';

const decodeUsage = decodeUnknownOption(UsageRecorded.data);
const Window = 31 * 24 * 60 * 60 * 1e3;
class InvalidRangeError extends TaggedError()("SessionStats.InvalidRangeError", {
  from: Finite,
  to: Finite
}) {
}
const get = fn("SessionStats.get")(function* (input = {}) {
  const db = (yield* Service).db;
  const to = input.to ?? Date.now();
  if (input.from !== void 0 && input.from >= to) return yield* new InvalidRangeError({ from: input.from, to });
  const project = input.projectID === void 0 ? sql`` : sql`AND session.project_id = ${input.projectID}`;
  const from = input.from ?? (yield* db.get(
    sql`
        SELECT min(message.time_created) AS time
        FROM ${SessionMessageTable} AS message
        JOIN ${SessionTable} AS session ON session.id = message.session_id
        WHERE message.type IN ('user', 'assistant')
          AND message.time_created < ${to}
          AND (session.fork_session_id IS NULL OR message.time_created >= session.time_created)
          ${project}
      `
  ).pipe(orDie))?.time ?? to;
  const ranges = windows(from, to);
  const toolMode = input.tools ?? "summary";
  const sessions = /* @__PURE__ */ new Set();
  const subagents = /* @__PURE__ */ new Set();
  const activity = /* @__PURE__ */ new Map();
  const models = /* @__PURE__ */ new Map();
  const tools = /* @__PURE__ */ new Map();
  const totals = {
    prompts: 0,
    steps: 0,
    tokens: emptyTokens(),
    cost: 0
  };
  const toolTotals = { calls: 0, succeeded: 0, failed: 0, unfinished: 0 };
  const dateKey = makeDateKey(input.timezone);
  yield* forEach(
    ranges,
    (range) => db.all(
      sql`
          SELECT
            message.session_id AS sessionID,
            session.parent_id AS parentID,
            message.type AS type,
            message.time_created AS timeCreated,
            json_extract(message.data, '$.model.providerID') AS providerID,
            json_extract(message.data, '$.model.id') AS modelID,
            json_extract(message.data, '$.model.variant') AS variant,
            json_extract(message.data, '$.tokens.input') AS input,
            json_extract(message.data, '$.tokens.output') AS output,
            json_extract(message.data, '$.tokens.reasoning') AS reasoning,
            json_extract(message.data, '$.tokens.cache.read') AS cacheRead,
            json_extract(message.data, '$.tokens.cache.write') AS cacheWrite,
            json_extract(message.data, '$.cost') AS cost
          FROM ${SessionMessageTable} AS message
          JOIN ${SessionTable} AS session ON session.id = message.session_id
          WHERE message.type IN ('user', 'assistant')
            AND message.time_created >= ${range.from}
            AND message.time_created < ${range.to}
            AND (session.fork_session_id IS NULL OR message.time_created >= session.time_created)
            ${project}
        `
    ).pipe(
      orDie,
      tap(
        (rows) => sync(() => {
          rows.forEach((row) => {
            if (row.parentID === null) sessions.add(row.sessionID);
            else subagents.add(row.sessionID);
            if (row.type === "user") {
              if (row.parentID === null) totals.prompts++;
              return;
            }
            totals.steps++;
            const tokens = rowTokens(row);
            addTokens(totals.tokens, tokens);
            totals.cost += row.cost ?? 0;
            const day = dateKey(row.timeCreated);
            activity.set(day, (activity.get(day) ?? 0) + 1);
            if (!row.providerID || !row.modelID) return;
            const key = `${row.providerID}/${row.modelID}#${row.variant ?? ""}`;
            const model = models.get(key) ?? {
              model: {
                providerID: ID$1.make(row.providerID),
                id: ID.make(row.modelID),
                variant: row.variant ? VariantID.make(row.variant) : void 0
              },
              steps: 0,
              tokens: emptyTokens(),
              cost: 0
            };
            models.set(key, model);
            model.steps++;
            model.cost += row.cost ?? 0;
            addTokens(model.tokens, tokens);
          });
        })
      )
    ),
    { concurrency: 1, discard: true }
  );
  if (toolMode !== "none")
    yield* forEach(
      ranges,
      (range) => {
        if (toolMode === "summary")
          return db.get(
            sql`
            WITH calls AS MATERIALIZED (
              SELECT json_extract(part.data, '$.state.status') AS status
              FROM ${SessionPartTable} AS part
              JOIN ${SessionMessageTable} AS message ON message.id = part.message_id
              JOIN ${SessionTable} AS session ON session.id = message.session_id
              WHERE message.type = 'assistant'
                AND message.time_created >= ${range.from}
                AND message.time_created < ${range.to}
                AND (session.fork_session_id IS NULL OR message.time_created >= session.time_created)
                AND part.type = 'tool'
                ${project}
              UNION ALL
              SELECT json_extract(content.value, '$.state.status') AS status
              FROM ${SessionMessageTable} AS message
              JOIN ${SessionTable} AS session ON session.id = message.session_id,
                json_each(message.data, '$.content') AS content
              WHERE message.type = 'assistant'
                AND message.time_created >= ${range.from}
                AND message.time_created < ${range.to}
                AND (session.fork_session_id IS NULL OR message.time_created >= session.time_created)
                AND json_array_length(message.data, '$.content') > 0
                AND json_extract(content.value, '$.type') = 'tool'
                ${project}
            )
            SELECT
              count(*) AS calls,
              count(*) FILTER (WHERE status = 'completed') AS succeeded,
              count(*) FILTER (WHERE status = 'error') AS failed,
              count(*) FILTER (WHERE status IS NULL OR status NOT IN ('completed', 'error')) AS unfinished
            FROM calls
          `
          ).pipe(
            orDie,
            tap(
              (row) => sync(() => {
                if (!row) return;
                toolTotals.calls += row.calls;
                toolTotals.succeeded += row.succeeded;
                toolTotals.failed += row.failed;
                toolTotals.unfinished += row.unfinished;
              })
            ),
            asVoid
          );
        return db.all(
          sql`
          SELECT
            json_extract(part.data, '$.name') AS name,
            json_extract(part.data, '$.state.status') AS status,
            CASE
              WHEN json_extract(part.data, '$.time.completed') IS NULL THEN NULL
              ELSE json_extract(part.data, '$.time.completed')
                - coalesce(json_extract(part.data, '$.time.ran'), json_extract(part.data, '$.time.created'))
            END AS duration
          FROM ${SessionPartTable} AS part
          JOIN ${SessionMessageTable} AS message ON message.id = part.message_id
          JOIN ${SessionTable} AS session ON session.id = message.session_id
          WHERE message.type = 'assistant'
            AND message.time_created >= ${range.from}
            AND message.time_created < ${range.to}
            AND (session.fork_session_id IS NULL OR message.time_created >= session.time_created)
            AND part.type = 'tool'
            ${project}
          UNION ALL
          SELECT
            json_extract(content.value, '$.name') AS name,
            json_extract(content.value, '$.state.status') AS status,
            CASE
              WHEN json_extract(content.value, '$.time.completed') IS NULL THEN NULL
              ELSE json_extract(content.value, '$.time.completed')
                - coalesce(json_extract(content.value, '$.time.ran'), json_extract(content.value, '$.time.created'))
            END AS duration
          FROM ${SessionMessageTable} AS message
          JOIN ${SessionTable} AS session ON session.id = message.session_id,
            json_each(message.data, '$.content') AS content
          WHERE message.type = 'assistant'
            AND message.time_created >= ${range.from}
            AND message.time_created < ${range.to}
            AND (session.fork_session_id IS NULL OR message.time_created >= session.time_created)
            AND json_array_length(message.data, '$.content') > 0
            AND json_extract(content.value, '$.type') = 'tool'
            ${project}
        `
        ).pipe(
          orDie,
          tap(
            (rows) => sync(() => {
              rows.forEach((row) => {
                addToolStatus(toolTotals, row.status);
                if (!row.name) return;
                const tool = tools.get(row.name) ?? {
                  name: row.name,
                  calls: 0,
                  succeeded: 0,
                  failed: 0,
                  unfinished: 0,
                  durations: []
                };
                tools.set(row.name, tool);
                addToolStatus(tool, row.status);
                if (row.duration !== null) tool.durations.push(row.duration);
              });
            })
          ),
          asVoid
        );
      },
      { concurrency: 1, discard: true }
    );
  const ids = yield* db.select({ id: SessionTable.id }).from(SessionTable).where(input.projectID === void 0 ? void 0 : eq(SessionTable.project_id, input.projectID)).all().pipe(orDie);
  const events = (yield* forEach(
    batches(
      ids.map((row) => row.id),
      1,
      3
    ),
    (batch) => db.select({ data: EventTable.data }).from(EventTable).where(
      and(
        inArray(EventTable.aggregate_id, batch),
        eq(
          EventTable.type,
          versionedType(UsageRecorded.type, UsageRecorded.durable.version)
        ),
        sql`json_extract(${EventTable.data}, '$.source') = 'compaction'`,
        gte(EventTable.created, from),
        lt(EventTable.created, to)
      )
    ).all().pipe(orDie),
    { concurrency: 4 }
  )).flat();
  events.forEach((row) => {
    const decoded = decodeUsage(row.data);
    if (isNone(decoded)) return;
    addTokens(totals.tokens, decoded.value.tokens);
    totals.cost += decoded.value.cost;
  });
  const days = [...activity.entries()].sort(([a], [b]) => a.localeCompare(b));
  return {
    range: { from: makeUnsafe(from), to: makeUnsafe(to) },
    sessions: sessions.size,
    subagents: subagents.size,
    prompts: totals.prompts,
    steps: totals.steps,
    tokens: totals.tokens,
    cost: USD.make(totals.cost),
    tools: toolMode === "none" ? { mode: toolMode } : toolMode === "summary" ? { mode: toolMode, totals: toolTotals } : {
      mode: toolMode,
      totals: toolTotals,
      usage: [...tools.values()].sort((a, b) => b.calls - a.calls).map((tool) => ({
        name: tool.name,
        calls: tool.calls,
        succeeded: tool.succeeded,
        failed: tool.failed,
        unfinished: tool.unfinished,
        durationP50: median(tool.durations)
      }))
    },
    activeDays: days.length,
    streak: longestStreak(days.map(([date]) => date)),
    activity: days.map(([date, steps]) => ({ date, steps })),
    models: [...models.values()].sort((a, b) => total(b.tokens) - total(a.tokens)).map((model) => ({ ...model, cost: USD.make(model.cost) }))
  };
});
function windows(from, to) {
  return Array.from({ length: Math.ceil((to - from) / Window) }, (_, index) => ({
    from: from + index * Window,
    to: Math.min(to, from + (index + 1) * Window)
  }));
}
function rowTokens(row) {
  return {
    input: row.input ?? 0,
    output: row.output ?? 0,
    reasoning: row.reasoning ?? 0,
    cache: { read: row.cacheRead ?? 0, write: row.cacheWrite ?? 0 }
  };
}
function emptyTokens() {
  return { input: 0, output: 0, reasoning: 0, cache: { read: 0, write: 0 } };
}
function addTokens(target, source) {
  target.input += source.input;
  target.output += source.output;
  target.reasoning += source.reasoning;
  target.cache.read += source.cache.read;
  target.cache.write += source.cache.write;
}
function addToolStatus(target, status) {
  target.calls++;
  if (status === "completed") {
    target.succeeded++;
    return;
  }
  if (status === "error") {
    target.failed++;
    return;
  }
  target.unfinished++;
}
function makeDateKey(timezone = "UTC") {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  });
  return (time) => {
    const parts = Object.fromEntries(formatter.formatToParts(time).map((part) => [part.type, part.value]));
    return `${parts.year}-${parts.month}-${parts.day}`;
  };
}
function longestStreak(days) {
  return days.reduce(
    (result, day, index) => {
      const previous = days[index - 1];
      const current = previous && dayOrdinal(day) - dayOrdinal(previous) === 1 ? result.current + 1 : 1;
      return { current, longest: Math.max(result.longest, current) };
    },
    { current: 0, longest: 0 }
  ).longest;
}
function dayOrdinal(value) {
  const [year, month, day] = value.split("-").map(Number);
  return Math.floor(Date.UTC(year, month - 1, day) / 864e5);
}
function median(values) {
  if (values.length === 0) return void 0;
  const sorted = values.toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
}

export { InvalidRangeError, get };
