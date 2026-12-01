import * as SessionProjector from "./projector.mjs";
import { produce, castDraft } from '../../../../node_modules/.bun/immer@11.1.4/node_modules/immer/dist/immer.mjs';
import { sql } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/sql.mjs';
import { eq, and, or, gte, lte, inArray, isNull, lt, gt } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/conditions.mjs';
import { desc, asc } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/select.mjs';
import path__default from 'path';
import { Service as Service$2, latest } from '../config.mjs';
import { node as node$2, Service as Service$1 } from '../database/database.mjs';
import { insertBatches, batches } from '../database/batch.mjs';
import { node as node$1, Service, reserveSequence } from '../bus.mjs';
import { makeGlobalNode } from '../../../util/src/effect/app-node.mjs';
import { Ref } from '../../../schema/src/model.mjs';
import { read, writeStored } from './cwd-store.mjs';
import { DurableDefinitions, Step, UsageRecorded, Compaction, RetryScheduled, Reasoning, Tool, Text, Shell, Skill, Synthetic, MessageContentUpdated, RevertEvent, InstructionsUpdated, Execution, InboxDeliveryChanged, InboxCancelled, InboxEnqueued, InboxDelivered, Forked, Unarchived, Archived, Viewed, Permissions, MetadataUpdated, Renamed, ModelSelected, AgentSelected, Deleted, Moved, Created, UsageUpdated } from '../../../schema/src/session-event.mjs';
import { ID as ID$1, Info } from '../../../schema/src/session-message.mjs';
import { update } from './message-updater.mjs';
import { projectDeliveryChanged, projectCancelled, projectAdmitted, projectDelivered } from './inbox.mjs';
import { rewind, advanceEpoch, apply, initialize as initialize$1 } from './instruction-state.mjs';
import { releaseFrom, releaseSession, externalize, recordRefs, ForkMedia, externalizeRow, split, save, externalizePart, syncRefs } from './blob.mjs';
import { SessionTable, SessionMessageTable, SessionInboxTable, SessionPartTable } from './sql.mjs';
import { User } from './stored.mjs';
import { initialize } from './instruction-entry.mjs';
import { Slug } from '../util/slug.mjs';
import { FSUtil } from '../../../util/src/fs-util.mjs';
import { USD } from '../../../schema/src/money.mjs';
import { Event } from '../../../schema/src/worktree.mjs';
import { ID } from '../../../schema/src/project.mjs';
import { AbsolutePath, RelativePath } from '../../../schema/src/schema.mjs';
import { encodePart, decodeMessageRowSync, decodePartRowSync, withParts } from './history.mjs';
import { ProjectTable } from '../project/sql.mjs';
import { effectDiscard } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, orDie, forEach, void as void_, forkScoped, die, fn, fnUntraced, map, serviceOption, sync } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { runForEach } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { makeUnsafe, toEpochMillis } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/DateTime.mjs';
import { is, encodeSync, decodeUnknownSync } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { isNone } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const encodeMessage = encodeSync(Info);
const encodeStoredUser = encodeSync(User);
class SessionAlreadyProjected extends Error {
}
const ForkBatchSize = 500;
const insertParts = (db, rows) => forEach(
  insertBatches(SessionPartTable, rows),
  (batch) => db.insert(SessionPartTable).values(batch).run().pipe(orDie),
  { discard: true }
);
const forkTitle = (value) => {
  if (value === void 0) return;
  const match = value.match(/^(.+) \(fork #(\d+)\)$/);
  if (match) return `${match[1]} (fork #${Number.parseInt(match[2], 10) + 1})`;
  return `${value} (fork #1)`;
};
function setSession(db, sessionID, values) {
  return db.update(SessionTable).set(values).where(eq(SessionTable.id, sessionID)).run().pipe(orDie);
}
function applyUsage(db, sessionID, value, timeUpdated) {
  return setSession(db, sessionID, {
    cost: sql`${SessionTable.cost} + ${value.cost}`,
    tokens_input: sql`${SessionTable.tokens_input} + ${value.tokens.input}`,
    tokens_output: sql`${SessionTable.tokens_output} + ${value.tokens.output}`,
    tokens_reasoning: sql`${SessionTable.tokens_reasoning} + ${value.tokens.reasoning}`,
    tokens_cache_read: sql`${SessionTable.tokens_cache_read} + ${value.tokens.cache.read}`,
    tokens_cache_write: sql`${SessionTable.tokens_cache_write} + ${value.tokens.cache.write}`,
    time_updated: timeUpdated ?? sql`${SessionTable.time_updated}`
  });
}
function touch(db, event) {
  return setSession(db, event.data.sessionID, { time_updated: event.created });
}
const publishSessionUsage = fn("SessionProjector.publishUsage")(function* (db, bus, sessionID) {
  const row = yield* db.select({
    cost: SessionTable.cost,
    input: SessionTable.tokens_input,
    output: SessionTable.tokens_output,
    reasoning: SessionTable.tokens_reasoning,
    cacheRead: SessionTable.tokens_cache_read,
    cacheWrite: SessionTable.tokens_cache_write
  }).from(SessionTable).where(eq(SessionTable.id, sessionID)).get().pipe(orDie);
  if (!row) return;
  yield* bus.publish(UsageUpdated, {
    sessionID,
    cost: USD.make(row.cost),
    tokens: {
      input: row.input,
      output: row.output,
      reasoning: row.reasoning,
      cache: { read: row.cacheRead, write: row.cacheWrite }
    }
  });
});
const projectFork = fn("SessionProjector.projectFork")(function* (db, event) {
  const parent = yield* db.select().from(SessionTable).where(eq(SessionTable.id, event.data.parentID)).get().pipe(orDie);
  if (!parent) return yield* die(new Error(`Fork parent session not found: ${event.data.parentID}`));
  const boundary = yield* db.select({ seq: SessionMessageTable.seq }).from(SessionMessageTable).where(
    and(
      eq(SessionMessageTable.session_id, event.data.parentID),
      eq(SessionMessageTable.id, event.data.boundary.messageID)
    )
  ).get().pipe(orDie);
  if (!boundary)
    return yield* die(new Error(`Fork boundary message not found: ${event.data.boundary.messageID}`));
  const copied = yield* db.select({ seq: SessionMessageTable.seq }).from(SessionMessageTable).where(
    and(
      eq(SessionMessageTable.session_id, event.data.parentID),
      event.data.boundary.type === "before" ? lt(SessionMessageTable.seq, boundary.seq) : lte(SessionMessageTable.seq, boundary.seq)
    )
  ).orderBy(desc(SessionMessageTable.seq)).limit(1).get().pipe(orDie);
  const copiedSeq = copied?.seq;
  const stored = yield* db.insert(SessionTable).values({
    id: event.data.sessionID,
    parent_id: null,
    fork_session_id: event.data.parentID,
    fork_boundary: event.data.boundary,
    project_id: parent.project_id,
    workspace_id: parent.workspace_id,
    slug: Slug.create(),
    directory: parent.directory,
    path: parent.path,
    title: forkTitle(parent.title ?? void 0),
    agent: parent.agent,
    model: parent.model,
    metadata: parent.metadata,
    permission: parent.permission,
    version: parent.version,
    cost: 0,
    tokens_input: 0,
    tokens_output: 0,
    tokens_reasoning: 0,
    tokens_cache_read: 0,
    tokens_cache_write: 0,
    time_created: event.created,
    time_updated: event.created
  }).onConflictDoNothing().returning({ sessionID: SessionTable.id }).get().pipe(orDie);
  if (!stored) return yield* die(new SessionAlreadyProjected());
  if (event.data.instructionEntries)
    yield* initialize(db, event.data.sessionID, event.data.instructionEntries, event.created);
  const forkedID = (seq) => ID$1.make(`${ID$1.fromEvent(event.id)}_${seq}`);
  const media = yield* ForkMedia;
  let cursor = -1;
  while (copiedSeq !== void 0) {
    const rows = yield* db.select().from(SessionMessageTable).where(
      and(
        eq(SessionMessageTable.session_id, event.data.parentID),
        gt(SessionMessageTable.seq, cursor),
        lt(SessionMessageTable.seq, copiedSeq + 1),
        // Terminal events for active projections stay on the parent, so forks copy only settled history.
        sql`${SessionMessageTable.type} != 'assistant' or json_extract(${SessionMessageTable.data}, '$.time.completed') is not null`,
        sql`${SessionMessageTable.type} != 'shell' or json_extract(${SessionMessageTable.data}, '$.status') != 'running'`,
        sql`${SessionMessageTable.type} != 'compaction' or json_extract(${SessionMessageTable.data}, '$.status') != 'running'`
      )
    ).orderBy(asc(SessionMessageTable.seq)).limit(ForkBatchSize).all().pipe(orDie);
    if (rows.length === 0) break;
    const values = yield* forEach(
      rows,
      (row) => gen(function* () {
        const copy = {
          id: forkedID(row.seq),
          session_id: event.data.sessionID,
          type: row.type,
          seq: row.seq,
          time_created: row.time_created,
          time_updated: row.time_updated,
          // Split parents' envelopes carry no content, so only unsplit parents' inline media moves here.
          data: media ? yield* externalizeRow(db, row.data) : row.data
        };
        if (row.type !== "compaction" || !row.data.metadata) return copy;
        const hasLists = "subagents" in row.data.metadata || "background" in row.data.metadata;
        const { subagents: _, background: ___, ...rest } = row.data.metadata;
        const keepID = rest.keepID;
        const kept = is(ID$1)(keepID) ? yield* db.select({ seq: SessionMessageTable.seq }).from(SessionMessageTable).where(and(eq(SessionMessageTable.session_id, event.data.parentID), eq(SessionMessageTable.id, keepID))).get().pipe(orDie) : void 0;
        if (!kept && !hasLists) return copy;
        const metadata = kept ? { ...rest, keepID: forkedID(kept.seq) } : rest;
        const { metadata: __, ...data } = copy.data;
        return {
          ...copy,
          data: Object.keys(metadata).length > 0 ? { ...data, metadata } : data
        };
      })
    );
    yield* forEach(
      insertBatches(SessionMessageTable, values),
      (batch) => db.insert(SessionMessageTable).values(batch).run().pipe(orDie),
      { discard: true }
    );
    yield* forEach(
      values,
      (value) => recordRefs(
        db,
        { sessionID: event.data.sessionID, messageID: value.id, seq: value.seq },
        value.data
      ),
      { discard: true }
    );
    const assistantRows = rows.filter((row) => row.type === "assistant");
    if (assistantRows.length > 0) {
      const idMap = new Map(assistantRows.map((row) => [row.id, forkedID(row.seq)]));
      const storedParts = yield* forEach(
        batches([...idMap.keys()], 1, 1),
        (ids) => db.select().from(SessionPartTable).where(and(eq(SessionPartTable.session_id, event.data.parentID), inArray(SessionPartTable.message_id, ids))).orderBy(asc(SessionPartTable.message_id), asc(SessionPartTable.ordinal)).all().pipe(orDie)
      ).pipe(map((batches) => batches.flat()));
      const partValues = yield* forEach(
        storedParts,
        (part) => gen(function* () {
          const data = media ? split(part.data) : void 0;
          if (data?.moved) yield* save(db, data.blobs);
          return {
            message_id: idMap.get(part.message_id),
            session_id: event.data.sessionID,
            ordinal: part.ordinal,
            type: part.type,
            call_id: part.call_id,
            time_created: part.time_created,
            time_updated: part.time_updated,
            data: data?.data ?? part.data
          };
        })
      );
      yield* insertParts(db, partValues);
      const partsByMessage = Map.groupBy(partValues, (part) => part.message_id);
      yield* forEach(
        assistantRows,
        (row) => {
          const messageID = idMap.get(row.id);
          const content = (partsByMessage.get(messageID) ?? []).map((part) => part.data);
          return recordRefs(db, { sessionID: event.data.sessionID, messageID, seq: row.seq }, { content });
        },
        { discard: true }
      );
    }
    cursor = rows.at(-1).seq;
  }
  if (copiedSeq !== void 0) yield* reserveSequence(db, event.data.sessionID, copiedSeq);
  if (event.data.instructions)
    yield* initialize$1(db, event.data.sessionID, event.durable.seq, event.data.instructions);
});
const partRowsEnabled = gen(function* () {
  const config = yield* serviceOption(Service$2);
  if (isNone(config)) return true;
  return latest(yield* config.value.entries(), "experimental")?.part_rows !== false;
});
function run(db, event) {
  return gen(function* () {
    const writes = (yield* partRowsEnabled) ? partRowWrites(db, event) : messageWrites(db, event);
    const adapter = {
      ...writes,
      getAgent() {
        return db.select({ agent: SessionTable.agent }).from(SessionTable).where(eq(SessionTable.id, event.data.sessionID)).get().pipe(
          orDie,
          map((row) => row?.agent ?? void 0)
        );
      },
      getModel() {
        return db.select({ model: SessionTable.model }).from(SessionTable).where(eq(SessionTable.id, event.data.sessionID)).get().pipe(
          orDie,
          map((row) => row?.model ? decodeUnknownSync(Ref)(row.model) : void 0)
        );
      },
      getLocation() {
        return db.select({
          directory: SessionTable.directory,
          workspaceID: SessionTable.workspace_id,
          projectID: SessionTable.project_id,
          subpath: SessionTable.path
        }).from(SessionTable).where(eq(SessionTable.id, event.data.sessionID)).get().pipe(
          orDie,
          map(
            (row) => row ? {
              location: {
                directory: AbsolutePath.make(row.directory),
                workspaceID: row.workspaceID ?? void 0
              },
              projectID: row.projectID,
              subpath: row.subpath === null ? void 0 : RelativePath.make(row.subpath)
            } : void 0
          )
        );
      },
      getShell(shellID) {
        return gen(function* () {
          const row = yield* db.select().from(SessionMessageTable).where(
            and(
              eq(SessionMessageTable.session_id, event.data.sessionID),
              eq(SessionMessageTable.type, "shell"),
              sql`json_extract(${SessionMessageTable.data}, '$.shellID') = ${shellID}`
            )
          ).orderBy(desc(SessionMessageTable.seq)).limit(1).get().pipe(orDie);
          if (!row) return;
          const message = decodeMessageRowSync(row);
          return message.type === "shell" ? message : void 0;
        });
      },
      getCompaction() {
        return gen(function* () {
          const row = yield* db.select().from(SessionMessageTable).where(
            and(
              eq(SessionMessageTable.session_id, event.data.sessionID),
              eq(SessionMessageTable.type, "compaction"),
              sql`json_extract(${SessionMessageTable.data}, '$.status') = 'running'`
            )
          ).orderBy(desc(SessionMessageTable.seq)).limit(1).get().pipe(orDie);
          if (!row) return;
          const message = decodeMessageRowSync(row);
          return message.type === "compaction" ? message : void 0;
        });
      },
      appendMessage: (message) => insertMessage(db, event, message)
    };
    yield* update(adapter, event);
  });
}
function assistantReads(db, event, decode) {
  return {
    getCurrentAssistant() {
      return gen(function* () {
        const row = yield* db.select().from(SessionMessageTable).where(
          and(eq(SessionMessageTable.session_id, event.data.sessionID), eq(SessionMessageTable.type, "assistant"))
        ).orderBy(desc(SessionMessageTable.seq)).limit(1).get().pipe(orDie);
        if (!row || "completed" in row.data.time && row.data.time.completed) return;
        const message = yield* decode(row);
        return message.type === "assistant" && !message.time.completed ? message : void 0;
      });
    },
    getAssistant(messageID) {
      return gen(function* () {
        const row = yield* db.select().from(SessionMessageTable).where(
          and(
            eq(SessionMessageTable.id, messageID),
            eq(SessionMessageTable.session_id, event.data.sessionID),
            eq(SessionMessageTable.type, "assistant")
          )
        ).get().pipe(orDie);
        if (!row) return;
        const message = yield* decode(row);
        return message.type === "assistant" ? message : void 0;
      });
    }
  };
}
function messageWrites(db, event) {
  const partRows = (messageID) => db.select().from(SessionPartTable).where(eq(SessionPartTable.message_id, messageID)).orderBy(asc(SessionPartTable.ordinal)).all().pipe(orDie);
  const writeParts = fnUntraced(function* (messageID, existing, content) {
    let next = (existing.at(-1)?.ordinal ?? -1) + 1;
    for (const [index, part] of content.entries()) {
      const current = existing[index];
      const columns = { type: part.type, call_id: part.type === "tool" ? part.id : null, data: part };
      if (current === void 0)
        yield* db.insert(SessionPartTable).values({
          ...columns,
          message_id: messageID,
          session_id: event.data.sessionID,
          ordinal: next++,
          time_created: event.created,
          time_updated: event.created
        }).run().pipe(orDie);
      else if (JSON.stringify(current.data) !== JSON.stringify(part))
        yield* db.update(SessionPartTable).set({ ...columns, time_updated: event.created }).where(and(eq(SessionPartTable.message_id, messageID), eq(SessionPartTable.ordinal, current.ordinal))).run().pipe(orDie);
    }
    const stale = existing.slice(content.length).map((part) => part.ordinal);
    if (stale.length > 0)
      yield* db.delete(SessionPartTable).where(and(eq(SessionPartTable.message_id, messageID), inArray(SessionPartTable.ordinal, stale))).run().pipe(orDie);
  });
  const updateMessage = fnUntraced(function* (message) {
    const stored = yield* externalize(db, message);
    const { id: _, type, ...data } = encodeStored(stored);
    const parts = message.type === "assistant" && "content" in data ? yield* partRows(message.id) : [];
    const updated = yield* db.update(SessionMessageTable).set({
      type,
      time_created: toEpochMillis(message.time.created),
      data: parts.length > 0 && "content" in data ? { ...data, content: [] } : data
    }).where(and(eq(SessionMessageTable.id, message.id), eq(SessionMessageTable.session_id, event.data.sessionID))).returning({ seq: SessionMessageTable.seq }).get().pipe(orDie);
    if (!updated) return;
    if (parts.length > 0 && "content" in data) yield* writeParts(message.id, parts, data.content);
    const owner = { sessionID: event.data.sessionID, messageID: message.id, seq: updated.seq };
    if (event.type === MessageContentUpdated.type) yield* syncRefs(db, owner, data);
    else if (stored !== message) yield* recordRefs(db, owner, data);
  });
  const reads = assistantReads(
    db,
    event,
    (row) => withParts(db, [row]).pipe(
      map(([withParts = row]) => decodeMessageRowSync(withParts))
    )
  );
  const editAssistant = (messageID, recipe) => gen(function* () {
    const assistant = yield* reads.getAssistant(messageID);
    if (!assistant) return;
    yield* updateMessage(produce(assistant, recipe));
  });
  return {
    ...reads,
    updateAssistant: updateMessage,
    updateShell: updateMessage,
    updateCompaction: updateMessage,
    appendAssistantPart: (messageID, part) => editAssistant(messageID, (draft) => {
      draft.content.push(castDraft(part));
    }),
    updateAssistantPart: (messageID, match, recipe) => editAssistant(messageID, (draft) => {
      const found = draft.content.findLast(
        (item) => item.type === match.type && (match.callID === void 0 || item.type === "tool" && item.id === match.callID) && (!match.incompleteReasoning || item.type === "reasoning" && !item.time?.completed)
      );
      if (found) recipe(found);
    }),
    replaceAssistantParts: (messageID, parts) => editAssistant(messageID, (draft) => {
      draft.content = castDraft([...parts]);
    })
  };
}
function partRowWrites(db, event) {
  const prepareAssistantParts = fnUntraced(function* (messageID, carry) {
    const row = yield* db.select({
      id: SessionMessageTable.id,
      seq: SessionMessageTable.seq,
      inlineCount: sql`json_array_length(${SessionMessageTable.data}, '$.content')`
    }).from(SessionMessageTable).where(
      and(
        eq(SessionMessageTable.id, messageID),
        eq(SessionMessageTable.session_id, event.data.sessionID),
        eq(SessionMessageTable.type, "assistant")
      )
    ).get().pipe(orDie);
    if (!row) return;
    const full = row.inlineCount > 0 ? yield* db.select().from(SessionMessageTable).where(eq(SessionMessageTable.id, messageID)).get().pipe(orDie) : void 0;
    const message = full ? decodeMessageRowSync(full) : void 0;
    if (full && message?.type === "assistant") {
      if (carry) {
        const last = yield* db.select({ ordinal: sql`max(${SessionPartTable.ordinal})` }).from(SessionPartTable).where(eq(SessionPartTable.message_id, messageID)).get().pipe(orDie);
        const first = (last?.ordinal ?? -1) + 1;
        const partRows = message.content.map((part, index) => ({
          message_id: messageID,
          session_id: event.data.sessionID,
          ordinal: first + index,
          type: part.type,
          call_id: part.type === "tool" ? part.id : null,
          time_created: full.time_created,
          time_updated: event.created,
          data: encodePart(part)
        }));
        yield* insertParts(db, partRows);
      }
      const { id: _, type: __, ...data } = encodeMessage({ ...message, content: [] });
      yield* db.update(SessionMessageTable).set({ data }).where(and(eq(SessionMessageTable.id, messageID), eq(SessionMessageTable.session_id, event.data.sessionID))).run().pipe(orDie);
    }
    return { sessionID: event.data.sessionID, messageID, seq: row.seq };
  });
  const updateMessage = (message) => {
    const {
      id: _,
      type: __,
      ...data
    } = encodeMessage(message.type === "assistant" ? { ...message, content: [] } : message);
    return db.update(SessionMessageTable).set({
      ...event.type === Step.Started.type ? { time_created: toEpochMillis(message.time.created) } : {},
      data: message.type === "assistant" ? sql`json_set(${JSON.stringify(data)}, '$.content', json(coalesce(json_extract(${SessionMessageTable.data}, '$.content'), '[]')))` : data
    }).where(and(eq(SessionMessageTable.id, message.id), eq(SessionMessageTable.session_id, event.data.sessionID))).run().pipe(orDie);
  };
  const reads = assistantReads(db, event, (row) => sync(() => decodeMessageRowSync(row)));
  return {
    ...reads,
    appendAssistantPart(messageID, part) {
      return gen(function* () {
        const owner = yield* prepareAssistantParts(messageID, true);
        if (!owner) return;
        const data = encodePart(yield* externalizePart(db, part));
        const next = yield* db.select({ ordinal: sql`coalesce(max(${SessionPartTable.ordinal}) + 1, 0)` }).from(SessionPartTable).where(eq(SessionPartTable.message_id, messageID)).get().pipe(orDie);
        yield* db.insert(SessionPartTable).values({
          message_id: messageID,
          session_id: event.data.sessionID,
          ordinal: next?.ordinal ?? 0,
          type: part.type,
          call_id: part.type === "tool" ? part.id : null,
          time_created: event.created,
          time_updated: event.created,
          data
        }).run().pipe(orDie);
        yield* recordRefs(db, owner, { content: [data] });
      });
    },
    updateAssistantPart(messageID, match, recipe) {
      return gen(function* () {
        const owner = yield* prepareAssistantParts(messageID, true);
        if (!owner) return;
        const row = yield* db.select().from(SessionPartTable).where(
          and(
            eq(SessionPartTable.message_id, messageID),
            eq(SessionPartTable.session_id, event.data.sessionID),
            eq(SessionPartTable.type, match.type),
            match.callID !== void 0 ? eq(SessionPartTable.call_id, match.callID) : void 0,
            match.incompleteReasoning ? sql`json_extract(${SessionPartTable.data}, '$.time.completed') is null` : void 0
          )
        ).orderBy(desc(SessionPartTable.ordinal)).limit(1).get().pipe(orDie);
        if (!row) return;
        const current = decodePartRowSync(row);
        const updated = produce(current, recipe);
        if (updated === current) return;
        const stored = yield* externalizePart(db, updated);
        const data = encodePart(stored);
        yield* db.update(SessionPartTable).set({ data, time_updated: event.created }).where(and(eq(SessionPartTable.message_id, messageID), eq(SessionPartTable.ordinal, row.ordinal))).run().pipe(orDie);
        if (stored !== updated) yield* recordRefs(db, owner, { content: [data] });
      });
    },
    replaceAssistantParts(messageID, parts) {
      return gen(function* () {
        const owner = yield* prepareAssistantParts(messageID, false);
        if (!owner) return;
        yield* db.delete(SessionPartTable).where(eq(SessionPartTable.message_id, messageID)).run().pipe(orDie);
        const stored = yield* forEach(parts, (part) => externalizePart(db, part));
        const partRows = stored.map((part, ordinal) => ({
          message_id: messageID,
          session_id: event.data.sessionID,
          ordinal,
          type: part.type,
          call_id: part.type === "tool" ? part.id : null,
          time_created: event.created,
          time_updated: event.created,
          data: encodePart(part)
        }));
        yield* insertParts(db, partRows);
        yield* syncRefs(db, owner, { content: partRows.map((part) => part.data) });
      });
    },
    updateAssistant: updateMessage,
    updateShell: updateMessage,
    updateCompaction: updateMessage
  };
}
const encodeStored = (message) => message.type === "user" ? encodeStoredUser(message) : encodeMessage(message);
const insertMessage = fnUntraced(function* (db, event, message) {
  const stored = yield* externalize(db, message);
  const { id: _, type, ...data } = encodeStored(stored);
  const timeCreated = toEpochMillis(message.time.created);
  const parts = stored.type === "assistant" ? stored.content : [];
  yield* db.insert(SessionMessageTable).values({
    id: message.id,
    session_id: event.data.sessionID,
    type,
    seq: event.durable.seq,
    time_created: timeCreated,
    data: "content" in data && parts.length > 0 ? { ...data, content: [] } : data
  }).run().pipe(orDie);
  const partRows = parts.map((part, ordinal) => ({
    message_id: message.id,
    session_id: event.data.sessionID,
    ordinal,
    type: part.type,
    call_id: part.type === "tool" ? part.id : null,
    time_created: timeCreated,
    time_updated: event.created,
    data: encodePart(part)
  }));
  yield* insertParts(db, partRows);
  yield* recordRefs(
    db,
    { sessionID: event.data.sessionID, messageID: message.id, seq: event.durable.seq },
    data
  );
});
function projectIdle(db, event) {
  return gen(function* () {
    yield* run(db, event);
    if (event.type === Execution.Interrupted.type && event.data.reason === "shutdown") return;
    const time = event.created;
    const outcome = event.type === Execution.Succeeded.type ? "succeeded" : event.type === Execution.Failed.type ? "failed" : "interrupted";
    yield* setSession(db, event.data.sessionID, {
      // Unread uses a strict timestamp comparison, so every terminal must advance even within one millisecond.
      time_idle: sql`max(${time}, coalesce(${SessionTable.time_idle} + 1, ${time}))`,
      idle_outcome: outcome,
      time_updated: sql`${SessionTable.time_updated}`
    });
  });
}
const layer = effectDiscard(
  gen(function* () {
    const bus = yield* Service;
    const db = (yield* Service$1).db;
    yield* bus.project(
      Event.Resolved,
      (event) => gen(function* () {
        const candidates = [
          ...new Set(
            [event.data.previous, ID.global, ...event.data.adopted ?? []].filter(
              (id) => id !== event.data.projectID
            )
          )
        ];
        if (candidates.length === 0) return;
        const rows = yield* db.select({
          id: SessionTable.id,
          directory: SessionTable.directory,
          projectID: SessionTable.project_id,
          canonical: ProjectTable.worktree
        }).from(SessionTable).innerJoin(ProjectTable, eq(SessionTable.project_id, ProjectTable.id)).where(
          and(
            inArray(SessionTable.project_id, candidates),
            isNull(SessionTable.workspace_id),
            or(
              event.data.adopted?.length ? inArray(SessionTable.project_id, event.data.adopted) : void 0,
              and(
                gte(SessionTable.directory, event.data.directory),
                lte(SessionTable.directory, AbsolutePath.make(event.data.directory + "￿"))
              )
            )
          )
        ).all().pipe(orDie);
        yield* forEach(
          rows,
          (row) => {
            const directory = event.data.adopted?.includes(row.projectID) ? row.canonical : AbsolutePath.make(path__default.resolve(row.directory));
            if (!FSUtil.contains(event.data.directory, directory)) return void_;
            return setSession(db, row.id, {
              project_id: event.data.projectID,
              path: RelativePath.make(path__default.relative(event.data.directory, directory).replaceAll("\\", "/")),
              // Self-assignment suppresses the column's $onUpdate: adoption is not activity.
              time_updated: sql`${SessionTable.time_updated}`
            });
          },
          { discard: true }
        );
      })
    );
    yield* forEach(
      DurableDefinitions,
      (definition) => bus.project(definition, (event) => projectSession(db, event)),
      { discard: true }
    );
    yield* bus.subscribe([Step.Ended, Step.Failed, UsageRecorded]).pipe(
      runForEach((event) => {
        if (event.type === Step.Failed.type && (event.data.cost === void 0 || event.data.tokens === void 0))
          return void_;
        return publishSessionUsage(db, bus, event.data.sessionID);
      }),
      forkScoped({ startImmediately: true })
    );
  })
);
function projectSession(db, event) {
  switch (event.type) {
    case Created.type:
      return gen(function* () {
        const stored = yield* db.insert(SessionTable).values({
          id: event.data.sessionID,
          project_id: event.data.projectID,
          workspace_id: event.data.location.workspaceID ?? null,
          parent_id: event.data.parentID,
          slug: event.data.slug,
          directory: event.data.location.directory,
          path: event.data.subpath,
          title: event.data.title,
          agent: event.data.agent,
          model: event.data.model,
          metadata: writeStored(event.data.metadata, void 0),
          permission: event.data.permissions,
          version: event.data.version,
          time_created: event.created,
          time_updated: event.created
        }).onConflictDoNothing().returning({ sessionID: SessionTable.id }).get().pipe(orDie);
        if (!stored) return yield* die(new SessionAlreadyProjected());
      });
    case Moved.type:
      return gen(function* () {
        yield* run(db, event);
        yield* setSession(db, event.data.sessionID, {
          directory: event.data.location.directory,
          path: event.data.subpath,
          ...event.data.projectID ? { project_id: event.data.projectID } : {},
          workspace_id: event.data.location.workspaceID ?? null,
          time_updated: event.created
        });
      });
    case Deleted.type:
      return gen(function* () {
        yield* releaseSession(db, event.data.sessionID);
        yield* db.delete(SessionTable).where(eq(SessionTable.id, event.data.sessionID)).run().pipe(orDie);
      });
    case AgentSelected.type:
      return gen(function* () {
        yield* run(db, event);
        yield* setSession(db, event.data.sessionID, { agent: event.data.agent, time_updated: event.created });
      });
    case ModelSelected.type:
      return gen(function* () {
        yield* run(db, event);
        yield* setSession(db, event.data.sessionID, { model: event.data.model, time_updated: event.created });
      });
    case Renamed.type:
      return setSession(db, event.data.sessionID, { title: event.data.title, time_updated: event.created });
    case MetadataUpdated.type:
      return gen(function* () {
        const existing = yield* read(db, event.data.sessionID);
        yield* setSession(db, event.data.sessionID, {
          metadata: writeStored(event.data.metadata, existing),
          time_updated: event.created
        });
      });
    case Permissions.type:
      return setSession(db, event.data.sessionID, { permission: event.data.permissions, time_updated: event.created });
    case Viewed.type: {
      const idle = event.data.idle;
      return setSession(db, event.data.sessionID, {
        // Monotone watermark: a duplicate or stale view never regresses, and a terminal event
        // committing after the viewer's observation keeps the newer idle transition unread.
        time_viewed: sql`max(${idle}, coalesce(${SessionTable.time_viewed}, ${idle}))`,
        time_updated: sql`${SessionTable.time_updated}`
      });
    }
    case Archived.type:
      return setSession(db, event.data.sessionID, { time_archived: event.created, time_updated: event.created });
    case Unarchived.type:
      return setSession(db, event.data.sessionID, { time_archived: null, time_updated: event.created });
    case UsageRecorded.type:
      return applyUsage(db, event.data.sessionID, event.data);
    case Forked.type:
      return projectFork(db, event);
    case InboxDelivered.type:
      return gen(function* () {
        const input = yield* projectDelivered(db, {
          id: event.data.inboxID,
          sessionID: event.data.sessionID
        });
        const time = { created: makeUnsafe(event.created) };
        if (input.type === "user")
          yield* insertMessage(db, event, {
            id: input.id,
            type: "user",
            metadata: input.payload.metadata,
            text: input.payload.text,
            files: input.payload.files,
            agents: input.payload.agents,
            skills: input.payload.skills,
            time
          });
        if (input.type === "synthetic")
          yield* insertMessage(db, event, {
            id: input.id,
            type: "synthetic",
            text: input.payload.text,
            description: input.payload.description,
            metadata: input.payload.metadata,
            time
          });
      });
    case InboxEnqueued.type:
      return gen(function* () {
        yield* projectAdmitted(db, {
          enqueuedSeq: event.durable.seq,
          id: event.data.inboxID,
          sessionID: event.data.sessionID,
          item: event.data.item,
          timeCreated: event.created
        });
        yield* touch(db, event);
      });
    case InboxCancelled.type:
      return projectCancelled(db, {
        id: event.data.inboxID,
        sessionID: event.data.sessionID
      });
    case InboxDeliveryChanged.type:
      return projectDeliveryChanged(db, {
        id: event.data.inboxID,
        sessionID: event.data.sessionID,
        delivery: event.data.delivery
      });
    case Execution.Started.type:
      return setSession(db, event.data.sessionID, {
        time_busy: event.created,
        time_updated: sql`${SessionTable.time_updated}`
      });
    case Execution.Succeeded.type:
    case Execution.Failed.type:
    case Execution.Interrupted.type:
      return projectIdle(db, event);
    case InstructionsUpdated.type:
      return gen(function* () {
        yield* run(db, event);
        yield* apply(db, event.data.sessionID, event.durable.seq, event.data.delta);
      });
    case Step.Started.type:
      return gen(function* () {
        yield* run(db, event);
        yield* touch(db, event);
      });
    case Step.Ended.type:
      return gen(function* () {
        yield* run(db, event);
        yield* applyUsage(db, event.data.sessionID, event.data, event.created);
      });
    case Step.Failed.type:
      return gen(function* () {
        yield* run(db, event);
        if (event.data.cost !== void 0 && event.data.tokens !== void 0)
          yield* applyUsage(
            db,
            event.data.sessionID,
            { cost: event.data.cost, tokens: event.data.tokens },
            event.created
          );
        else yield* touch(db, event);
      });
    case Compaction.Ended.type:
      return gen(function* () {
        yield* run(db, event);
        yield* advanceEpoch(db, event.data.sessionID, event.durable.seq);
      });
    case RevertEvent.Staged.type:
      return setSession(db, event.data.sessionID, { revert: event.data.revert, time_updated: event.created });
    case RevertEvent.Cleared.type:
      return setSession(db, event.data.sessionID, { revert: null, time_updated: event.created });
    case RevertEvent.Committed.type:
      return gen(function* () {
        const boundary = yield* db.select({ seq: SessionMessageTable.seq }).from(SessionMessageTable).where(
          and(eq(SessionMessageTable.session_id, event.data.sessionID), eq(SessionMessageTable.id, event.data.to))
        ).get().pipe(orDie);
        if (!boundary) return yield* die(new Error(`Revert boundary message not found: ${event.data.to}`));
        yield* db.delete(SessionMessageTable).where(
          and(eq(SessionMessageTable.session_id, event.data.sessionID), gte(SessionMessageTable.seq, boundary.seq))
        ).run().pipe(orDie);
        yield* db.delete(SessionInboxTable).where(
          and(
            eq(SessionInboxTable.session_id, event.data.sessionID),
            gte(SessionInboxTable.enqueued_seq, boundary.seq)
          )
        ).run().pipe(orDie);
        yield* setSession(db, event.data.sessionID, { revert: null, time_updated: event.created });
        yield* rewind(db, event.data.sessionID, boundary.seq);
        yield* releaseFrom(db, event.data.sessionID, boundary.seq);
      });
    case MessageContentUpdated.type:
    case Synthetic.type:
    case Skill.Activated.type:
    case Shell.Started.type:
    case Shell.Ended.type:
    case Step.FirstToken.type:
    case Step.Streamed.type:
    case Text.Started.type:
    case Text.Ended.type:
    case Tool.Input.Started.type:
    case Tool.Input.Ended.type:
    case Tool.Called.type:
    case Tool.Success.type:
    case Tool.Failed.type:
    case Reasoning.Started.type:
    case Reasoning.Ended.type:
    case RetryScheduled.type:
    case Compaction.Started.type:
    case Compaction.Failed.type:
      return run(db, event);
    default: {
      const exhaustive = event;
      return exhaustive;
    }
  }
}
const node = makeGlobalNode({ name: "session-projector", layer, deps: [node$1, node$2] });

export { SessionAlreadyProjected, node };
