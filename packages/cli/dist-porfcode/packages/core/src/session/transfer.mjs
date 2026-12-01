import * as SessionTransfer from "./transfer.mjs";
import '../../../schema/src/session-transfer.mjs';
import '../../../schema/src/tool.mjs';
import { Name } from '../../../schema/src/skill.mjs';
import { eq } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/conditions.mjs';
import { map } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Array.mjs';
import path__default from 'path';
import { makeGlobalNode } from '../../../util/src/effect/app-node.mjs';
import { node as node$1, Service as Service$1 } from '../app.mjs';
import { node as node$2, Service as Service$2, reserveSequence } from '../bus.mjs';
import { node as node$3, Service as Service$3 } from '../database/database.mjs';
import { insertBatches } from '../database/batch.mjs';
import { node as node$4, Service as Service$4 } from '../instance/service.mjs';
import '../location.mjs';
import { node as node$5, Service as Service$5 } from '../project.mjs';
import { upsertProject } from '../project/sql.mjs';
import { RelativePath, AbsolutePath } from '../../../schema/src/schema.mjs';
import { node as node$6, Service as Service$6 } from '../session.mjs';
import { Slug } from '../util/slug.mjs';
import { split, enabledFor, save, recordHashes } from './blob.mjs';
import { Created } from '../../../schema/src/session-event.mjs';
import { Info } from '../../../schema/src/session-message.mjs';
import { SessionAlreadyProjected } from './projector.mjs';
import { SessionTable, SessionMessageTable } from './sql.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fn, orDie, forEach, catchDefect, fail, die } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { encodeSync, TaggedError } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { currentTimeMillis } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';
import { toEpochMillis } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/DateTime.mjs';
import { Service as Service$7 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { ID } from './schema.mjs';

class ImportConflictError extends TaggedError()(
  "SessionTransfer.ImportConflictError",
  { sessionID: ID }
) {
}
class Service extends Service$7()("@opencode/SessionTransfer") {
}
const layer = effect(
  Service,
  gen(function* () {
    const app = yield* Service$1;
    const bus = yield* Service$2;
    const { db } = yield* Service$3;
    const instances = yield* Service$4;
    const projects = yield* Service$5;
    const sessions = yield* Service$6;
    const encodeMessage = encodeSync(Info);
    return Service.of({
      export: fn("SessionTransfer.export")(function* (input) {
        const data = {
          info: yield* sessions.get(input.sessionID),
          messages: (yield* sessions.messages({ sessionID: input.sessionID, order: "asc" })).filter(isSettled)
        };
        return input.sanitize ? sanitize(data) : data;
      }),
      import: fn("SessionTransfer.import")(function* (input) {
        const sessionID = input.data.info.id;
        const recorded = yield* db.select({ id: SessionTable.id }).from(SessionTable).where(eq(SessionTable.id, sessionID)).get().pipe(orDie);
        if (recorded) return yield* new ImportConflictError({ sessionID });
        if (input.data.info.parentID) yield* sessions.get(input.data.info.parentID);
        const project = yield* projects.resolve(input.location.directory);
        yield* upsertProject(db, project).pipe(orDie);
        const importedAt = yield* currentTimeMillis;
        const subpath = RelativePath.make(
          path__default.relative(project.directory, input.location.directory).replaceAll("\\", "/")
        );
        const messages = input.data.messages.filter(isSettled).map((message, index) => {
          const encoded = encodeMessage(message);
          const { id: _, type, ...data } = encoded;
          return {
            id: message.id,
            session_id: sessionID,
            type,
            seq: index + 1,
            time_created: toEpochMillis(message.time.created),
            data
          };
        });
        const split$1 = messages.map((message) => split(message.data));
        const media = split$1.some((row) => row.moved) && (yield* enabledFor(instances, {
          ...input.data.info,
          projectID: project.id,
          location: input.location,
          subpath
        }));
        yield* bus.publish(
          Created,
          {
            sessionID,
            parentID: input.data.info.parentID,
            slug: Slug.create(),
            version: app.version,
            projectID: project.id,
            location: input.location,
            subpath,
            title: input.data.info.title,
            agent: input.data.info.agent,
            model: input.data.info.model,
            metadata: input.data.info.metadata,
            permissions: input.data.info.permissions
          },
          {
            location: input.location,
            commit: (seq) => gen(function* () {
              if (messages.length > 0) {
                if (media) yield* forEach(split$1, (row) => save(db, row.blobs), { discard: true });
                const stored = media ? messages.map((message, i) => ({ ...message, data: split$1[i].data })) : messages;
                for (const batch of insertBatches(SessionMessageTable, stored))
                  yield* db.insert(SessionMessageTable).values(batch).run().pipe(orDie);
                if (media)
                  yield* forEach(
                    stored,
                    (message, i) => recordHashes(
                      db,
                      { sessionID, messageID: message.id, seq: message.seq },
                      new Set(split$1[i].blobs.map((blob) => blob.hash))
                    ),
                    { discard: true }
                  );
                yield* reserveSequence(db, sessionID, seq + messages.length);
              }
              yield* db.update(SessionTable).set({
                cost: input.data.info.cost,
                tokens_input: input.data.info.tokens.input,
                tokens_output: input.data.info.tokens.output,
                tokens_reasoning: input.data.info.tokens.reasoning,
                tokens_cache_read: input.data.info.tokens.cache.read,
                tokens_cache_write: input.data.info.tokens.cache.write,
                time_created: toEpochMillis(input.data.info.time.created),
                time_updated: importedAt,
                time_busy: input.data.info.time.idle && input.data.info.time.busy ? Math.min(
                  toEpochMillis(input.data.info.time.idle),
                  toEpochMillis(input.data.info.time.busy)
                ) : null,
                time_idle: input.data.info.time.idle ? toEpochMillis(input.data.info.time.idle) : null,
                time_viewed: input.data.info.time.idle && input.data.info.time.viewed ? Math.min(
                  toEpochMillis(input.data.info.time.idle),
                  toEpochMillis(input.data.info.time.viewed)
                ) : null,
                idle_outcome: input.data.info.time.idle ? input.data.info.outcome ?? null : null,
                time_archived: input.data.info.time.archived ? toEpochMillis(input.data.info.time.archived) : null
              }).where(eq(SessionTable.id, sessionID)).run().pipe(orDie);
            })
          }
        ).pipe(
          catchDefect(
            (defect) => defect instanceof SessionAlreadyProjected ? fail(new ImportConflictError({ sessionID })) : die(defect)
          )
        );
        return yield* sessions.get(sessionID).pipe(orDie);
      })
    });
  })
);
const node = makeGlobalNode({
  service: Service,
  layer,
  deps: [node$1, node$2, node$3, node$4, node$5, node$6]
});
function isSettled(message) {
  if (message.type === "assistant") return message.time.completed !== void 0;
  if (message.type === "shell" || message.type === "compaction") return message.status !== "running";
  return true;
}
function redact(kind, id, value) {
  return value.trim() ? `[redacted:${kind}:${id}]` : value;
}
function metadata(kind, id, value) {
  if (!value) return value;
  return Object.keys(value).length > 0 ? { redacted: `${kind}:${id}` } : value;
}
function sanitize(data) {
  return {
    info: {
      ...data.info,
      title: data.info.title === void 0 ? void 0 : redact("session-title", data.info.id, data.info.title),
      metadata: data.info.metadata && Object.keys(data.info.metadata).length > 0 ? { redacted: `session-metadata:${data.info.id}` } : data.info.metadata,
      location: {
        ...data.info.location,
        directory: AbsolutePath.make(`/${redact("session-directory", data.info.id, data.info.location.directory)}`)
      },
      revert: data.info.revert ? {
        ...data.info.revert,
        files: data.info.revert.files?.map((file, index) => ({
          ...file,
          file: redact("revert-file", String(index), file.file),
          patch: redact("revert-patch", String(index), file.patch)
        }))
      } : void 0
    },
    messages: data.messages.map(sanitizeMessage)
  };
}
function sanitizeMessage(message) {
  const meta = metadata("message-metadata", message.id, message.metadata);
  if (message.type === "user")
    return {
      ...message,
      metadata: meta,
      text: redact("text", message.id, message.text),
      files: message.files?.map((file, index) => ({
        ...file,
        data: "",
        source: { type: "inline" },
        name: file.name === void 0 ? void 0 : redact("file-name", String(index), file.name),
        description: file.description === void 0 ? void 0 : redact("file-description", String(index), file.description),
        mention: file.mention ? { ...file.mention, text: redact("file-mention", String(index), file.mention.text) } : void 0
      })),
      agents: message.agents?.map((agent, index) => ({
        ...agent,
        name: redact("agent-name", String(index), agent.name),
        mention: agent.mention ? { ...agent.mention, text: redact("agent-mention", String(index), agent.mention.text) } : void 0
      })),
      skills: message.skills?.map((skill, index) => ({
        ...skill,
        name: Name.make(redact("skill-name", String(index), skill.name)),
        text: skill.text === void 0 ? void 0 : redact("skill", String(index), skill.text),
        mention: skill.mention ? { ...skill.mention, text: redact("skill-mention", String(index), skill.mention.text) } : void 0
      }))
    };
  if (message.type === "synthetic")
    return {
      ...message,
      metadata: meta,
      text: redact("synthetic", message.id, message.text),
      description: message.description === void 0 ? void 0 : redact("synthetic-description", message.id, message.description)
    };
  if (message.type === "system") return { ...message, metadata: meta, text: redact("system", message.id, message.text) };
  if (message.type === "skill") return { ...message, metadata: meta, text: redact("skill", message.id, message.text) };
  if (message.type === "shell")
    return {
      ...message,
      metadata: meta,
      command: redact("shell-command", message.id, message.command),
      output: message.output ? { ...message.output, output: redact("shell-output", message.id, message.output.output) } : void 0
    };
  if (message.type === "assistant")
    return {
      ...message,
      metadata: meta,
      content: message.content.map((content) => {
        if (content.type === "text")
          return {
            ...content,
            text: redact("text", message.id, content.text),
            native: content.native ? { redacted: `text-native:${message.id}` } : void 0
          };
        if (content.type === "reasoning")
          return {
            ...content,
            text: redact("reasoning", message.id, content.text),
            native: content.native ? { redacted: `reasoning-native:${message.id}` } : void 0
          };
        return {
          ...content,
          native: content.native ? { redacted: `tool-native:${message.id}` } : void 0,
          state: sanitizeToolState(message.id, content.state)
        };
      })
    };
  if (message.type === "compaction") {
    if (message.status === "failed")
      return {
        ...message,
        metadata: meta
      };
    return {
      ...message,
      metadata: meta,
      summary: redact("compaction-summary", message.id, message.summary),
      ...message.status === "completed" ? { native: metadata("compaction-native", message.id, message.native) } : {}
    };
  }
  return { ...message, metadata: meta };
}
function sanitizeToolState(id, state) {
  if (state.status === "streaming") return { ...state, input: redact("tool-input", id, state.input) };
  if (state.status === "running")
    return { ...state, input: { redacted: `tool-input:${id}` }, metadata: { redacted: `tool-metadata:${id}` } };
  const meta = state.metadata === void 0 ? void 0 : { redacted: `tool-metadata:${id}` };
  if (state.status === "completed")
    return {
      ...state,
      input: { redacted: `tool-input:${id}` },
      content: map(state.content, (item) => sanitizeToolContent(id, item)),
      metadata: meta
    };
  return {
    ...state,
    input: { redacted: `tool-input:${id}` },
    content: state.content ? map(state.content, (item) => sanitizeToolContent(id, item)) : void 0,
    metadata: meta
  };
}
function sanitizeToolContent(id, content) {
  if (content.type === "text") return { ...content, text: redact("tool-output", id, content.text) };
  return {
    ...content,
    uri: redact("tool-file-uri", id, content.uri),
    name: content.name === void 0 ? void 0 : redact("tool-file-name", id, content.name)
  };
}

export { ImportConflictError, Service, node };
