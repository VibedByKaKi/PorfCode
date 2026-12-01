import * as Session from "./session.mjs";
import { ListCursor, ID } from '../../schema/src/session.mjs';
export { ListAnchor } from '../../schema/src/session.mjs';
import '../../ai/src/decision.mjs';
import '../../ai/src/embedding.mjs';
import '../../ai/src/image.mjs';
import '../../ai/src/route/media.mjs';
import '../../ai/src/schema/ids.mjs';
import '../../ai/src/schema/options.mjs';
import '../../ai/src/schema/messages.mjs';
import '../../ai/src/schema/events.mjs';
import '../../ai/src/schema/errors.mjs';
import { LLMClient } from '../../ai/src/route/client.mjs';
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
import { and, eq } from '../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/conditions.mjs';
import { desc } from '../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/select.mjs';
import { node as node$5, Service as Service$5 } from './project.mjs';
import '../../schema/src/model.mjs';
import './location.mjs';
import '../../schema/src/session-message.mjs';
import '../../schema/src/prompt-input.mjs';
import { node as node$4, Service as Service$4, isSynced } from './bus.mjs';
import { node as node$9, Service as Service$9 } from './instance/service.mjs';
import { awaitActivation } from './plugin/service.mjs';
import { Service as Service$e } from './plugin/hooks.mjs';
import { node as node$3, Service as Service$3 } from './database/database.mjs';
import { node as node$c, SessionAlreadyProjected } from './session/projector.mjs';
import { SessionMessageTable } from './session/sql.mjs';
import { ForkMedia, enabledFor } from './session/blob.mjs';
import { RelativePath } from '../../schema/src/schema.mjs';
import '../../schema/src/agent.mjs';
import { node as node$e, Service as Service$2 } from './app.mjs';
import { Slug } from './util/slug.mjs';
import path__default from 'path';
import './session/runner/index.mjs';
import { node as node$8, Service as Service$8 } from './session/store.mjs';
import { node as node$6, Service as Service$6 } from './session/execution.mjs';
import { InvalidListCursorError, MessageNotFoundError, ForkEmptyError, NotFoundError } from './session/error.mjs';
export { AttachmentError, BusyError, CompactionConflictError, InboxConflictError, MessageDecodeError, PromptConflictError, ShellStartError, SkillNotFoundError, SyntheticConflictError } from './session/error.mjs';
import { makeGlobalNode } from '../../util/src/effect/app-node.mjs';
import '../../util/src/effect/layer-node.mjs';
import { Deleted, Forked, Created, Durable } from '../../schema/src/session-event.mjs';
import { node as node$a, listWithRefs } from './session/inbox.mjs';
import { current } from './session/instruction-state.mjs';
import { generate } from './session/generate.mjs';
import { execute } from './session/command.mjs';
import { node as node$b, Service as Service$a } from './session/move.mjs';
export { DestinationNotDirectoryError, DestinationNotFoundError, DestinationUnavailableError } from './session/move.mjs';
import { node as node$7, Service as Service$7 } from './session/model-transport.mjs';
import { llmClient } from './effect/app-node-platform.mjs';
import './snapshot.mjs';
import { make } from './session/session.mjs';
import { turn } from './session/diff.mjs';
export { TurnRangeError } from './session/diff.mjs';
import { node as node$d, Service as Service$d, canonical } from './location-service-map.mjs';
import { FSUtil } from '../../util/src/fs-util.mjs';
import { node as node$1, Service as Service$b } from './job.mjs';
import './session/cwd.mjs';
import { node as node$2, Service as Service$c } from './session/environment.mjs';
import { snapshot } from './session/instruction-entry.mjs';
import { Service as Service$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fn, catchTag, die, provideService, as, option, mapError, forEach, orDie, all, catchCause, logWarning, catchDefect, flatMap, succeed } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { write, read } from './session/cwd-store.mjs';
import { unwrap, filter } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { isNone } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { toEpochMillis } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/DateTime.mjs';

const DefaultListLimit = 50;
class Service extends Service$1()("@opencode/Session") {
}
const layer = effect(
  Service,
  gen(function* () {
    const app = yield* Service$2;
    const database = yield* Service$3;
    const db = database.db;
    const bus = yield* Service$4;
    const projects = yield* Service$5;
    const execution = yield* Service$6;
    const llm = yield* LLMClient.Service;
    const transport = yield* Service$7;
    const store = yield* Service$8;
    const instances = yield* Service$9;
    const moves = yield* Service$a;
    const jobs = yield* Service$b;
    const environments = yield* Service$c;
    const locations = yield* Service$d;
    const sessions = yield* make();
    const mediaBlob = (session) => enabledFor(instances, session);
    const isDurableSessionEvent = (item) => Object.hasOwn(Durable.cases, item.type);
    const result = Service.of({
      create: fn("Session.create")(function* (input) {
        const sessionID = input.id ?? ID.create();
        const recorded = yield* store.get(sessionID);
        if (recorded) return recorded;
        const parent = input.parentID ? yield* store.get(input.parentID) : void 0;
        if (input.parentID && parent === void 0) return yield* new NotFoundError({ sessionID: input.parentID });
        const location = parent?.location ?? (input.location && canonical(input.location));
        if (location === void 0)
          return yield* die(new Error("Session.create requires either location or an existing parentID"));
        const project = yield* projects.resolve(location.directory);
        const projected = yield* bus.publish(
          Created,
          {
            sessionID,
            slug: Slug.create(),
            version: app.version,
            projectID: project.id,
            parentID: input.parentID,
            location,
            subpath: RelativePath.make(path__default.relative(project.directory, location.directory).replaceAll("\\", "/")),
            title: input.title,
            agent: input.agent,
            // Children inherit metadata and permissions the way they inherit
            // location, so host policies that read them treat the family uniformly.
            metadata: input.metadata ?? parent?.metadata,
            permissions: input.permissions ?? parent?.permissions,
            model: input.model
          },
          { location }
        ).pipe(
          as({ type: "created" }),
          catchDefect((defect) => {
            if (!(defect instanceof SessionAlreadyProjected)) {
              return die(defect);
            }
            return store.get(sessionID).pipe(
              flatMap(
                (session) => session ? succeed({ type: "existing", session }) : die(defect)
              )
            );
          })
        );
        if (projected.type === "existing") return projected.session;
        const inherited = input.cwd === void 0 && input.parentID ? yield* read(db, input.parentID) : void 0;
        const cwd = input.cwd ?? inherited;
        if (cwd) yield* write(db, sessionID, cwd);
        return yield* result.get(sessionID).pipe(orDie);
      }),
      fork: fn("Session.fork")(function* (input) {
        const parent = yield* result.get(input.sessionID);
        const boundary = yield* db.select({ id: SessionMessageTable.id }).from(SessionMessageTable).where(
          and(
            eq(SessionMessageTable.session_id, input.sessionID),
            input.before ? eq(SessionMessageTable.id, input.before) : void 0
          )
        ).orderBy(desc(SessionMessageTable.seq)).limit(1).get().pipe(orDie);
        if (!boundary && input.before)
          return yield* new MessageNotFoundError({
            sessionID: input.sessionID,
            messageID: input.before
          });
        if (!boundary) return yield* new ForkEmptyError({ sessionID: input.sessionID });
        const sessionID = ID.create();
        const inherited = yield* db.transaction(
          () => all({
            instructions: current(db, parent.id),
            instructionEntries: snapshot(db, parent.id)
          })
        ).pipe(orDie);
        const media = yield* mediaBlob(parent);
        yield* bus.publish(Forked, {
          sessionID,
          parentID: parent.id,
          boundary: { type: input.before ? "before" : "through", messageID: boundary.id },
          ...inherited
        }).pipe(provideService(ForkMedia, media));
        const forked = yield* result.get(sessionID).pipe(orDie);
        yield* gen(function* () {
          yield* awaitActivation;
          const hooks = yield* Service$e;
          yield* hooks.trigger("session", "fork", { sessionID });
        }).pipe(
          instances.provide(forked),
          catchCause((cause) => logWarning("fork hook failed", { sessionID, cause }))
        );
        return forked;
      }),
      get: (sessionID) => sessions.forSession(sessionID).get(),
      environment: fn("Session.environment")(function* (input) {
        yield* result.get(input.sessionID);
        if (input.variables !== void 0) yield* environments.set(input.sessionID, input.variables);
        return yield* environments.get(input.sessionID);
      }),
      view: (input) => sessions.forSession(input.sessionID).view(input),
      remove: fn("Session.remove")(function* (sessionID) {
        yield* result.get(sessionID);
        yield* execution.interrupt(sessionID);
        yield* execution.awaitIdle(sessionID);
        yield* jobs.cancelSession(sessionID);
        yield* transport.close(sessionID);
        const children = yield* store.list({ parentID: sessionID });
        yield* environments.clear(sessionID);
        yield* bus.publish(Deleted, { sessionID });
        yield* bus.remove(sessionID);
        yield* forEach(children, (child) => result.remove(child.id), { concurrency: 1, discard: true });
      }),
      list: fn("Session.list")(function* (input = {}) {
        const filter = input.cursor === void 0 ? input : yield* ListCursor.parse(input.cursor).pipe(mapError(() => new InvalidListCursorError()));
        const data = yield* store.list({ ...filter, limit: input.limit ?? DefaultListLimit });
        const first = data[0];
        const last = data.at(-1);
        return {
          data,
          cursor: {
            previous: first ? ListCursor.make({
              ...filter,
              anchor: { id: first.id, time: toEpochMillis(first.time.updated), direction: "previous" }
            }) : void 0,
            next: last ? ListCursor.make({
              ...filter,
              anchor: { id: last.id, time: toEpochMillis(last.time.updated), direction: "next" }
            }) : void 0
          }
        };
      }),
      messages: fn("Session.messages")(function* (input) {
        yield* result.get(input.sessionID);
        return yield* store.messages(input);
      }),
      message: (input) => sessions.forSession(input.sessionID).message(input.messageID),
      messagesWithRefs: fn("Session.messagesWithRefs")(function* (input) {
        const session = yield* result.get(input.sessionID);
        if (!(yield* mediaBlob(session))) return yield* store.messages(input);
        return yield* store.messagesWithRefs(input);
      }),
      messageWithRefs: fn("Session.messageWithRefs")(function* (input) {
        const session = yield* result.get(input.sessionID).pipe(option);
        if (isNone(session)) return void 0;
        if (!(yield* mediaBlob(session.value))) return yield* result.message(input);
        const stored = yield* store.messageWithRefs(input.messageID);
        return stored?.sessionID === input.sessionID ? stored.message : void 0;
      }),
      context: fn("Session.context")(function* (sessionID) {
        yield* result.get(sessionID);
        return yield* store.context(sessionID);
      }),
      diff: fn("Session.diff")(function* (input) {
        const session = yield* result.get(input.sessionID);
        const active = yield* execution.isActive(input.sessionID);
        return yield* turn(db, locations, {
          session,
          active,
          from: input.from,
          to: input.to,
          context: input.context
        });
      }),
      inbox: (sessionID) => sessions.forSession(sessionID).inbox(),
      inboxWithRefs: fn("Session.inboxWithRefs")(function* (sessionID) {
        const session = yield* result.get(sessionID);
        if (!(yield* mediaBlob(session))) return yield* result.inbox(sessionID);
        return yield* listWithRefs(db, sessionID);
      }),
      cancelInbox: (input) => sessions.forSession(input.sessionID).cancelInbox(input.inboxID),
      steerInbox: (input) => sessions.forSession(input.sessionID).steerInbox(input.inboxID),
      queueInbox: (input) => sessions.forSession(input.sessionID).queueInbox(input.inboxID),
      log: (input) => unwrap(
        result.get(input.sessionID).pipe(as(bus.log({ aggregateID: input.sessionID, after: input.after, follow: input.follow })))
      ).pipe(
        filter(
          (item) => isSynced(item) || isDurableSessionEvent(item)
        )
      ),
      prompt: (input, onAccepted) => sessions.forSession(input.sessionID).prompt(input, onAccepted),
      generate: fn("Session.generate")(function* (input) {
        const session = yield* result.get(input.sessionID);
        const { sessionID: _, ...rest } = input;
        return yield* generate({ ...rest, session }).pipe(
          provideService(Service$9, instances),
          provideService(Service$3, database),
          provideService(LLMClient.Service, llm),
          provideService(Service$4, bus)
        );
      }),
      command: fn("Session.command")(function* (input) {
        const session = yield* result.get(input.sessionID);
        return yield* execute({ ...input, session }).pipe(
          provideService(Service$9, instances)
        );
      }),
      shell: (input) => sessions.forSession(input.sessionID).shell(input),
      skill: (input) => sessions.forSession(input.sessionID).skill(input),
      switchAgent: (input) => sessions.forSession(input.sessionID).switchAgent(input),
      switchModel: (input) => sessions.forSession(input.sessionID).switchModel(input),
      rename: (input) => sessions.forSession(input.sessionID).rename(input),
      archive: (sessionID) => sessions.forSession(sessionID).archive(),
      unarchive: (sessionID) => sessions.forSession(sessionID).unarchive(),
      setMetadata: (input) => sessions.forSession(input.sessionID).setMetadata(input),
      setPermissions: (input) => sessions.forSession(input.sessionID).setPermissions(input),
      cwd: fn("Session.cwd")(function* (sessionID) {
        yield* result.get(sessionID);
        return yield* read(db, sessionID);
      }),
      setCwd: fn("Session.setCwd")(function* (input) {
        yield* result.get(input.sessionID);
        yield* write(db, input.sessionID, input.cwd);
      }),
      move: moves.move,
      compact: (input) => sessions.forSession(input.sessionID).compact(input),
      wait: (sessionID) => sessions.forSession(sessionID).wait(),
      active: execution.active,
      background: fn("Session.background")(function* (sessionID) {
        yield* result.get(sessionID);
        const backgrounded = yield* jobs.backgroundAll({ sessionID });
        if (backgrounded.length === 0) return;
        yield* result.synthetic({
          sessionID,
          text: [
            "User requested that active blocking work be moved to the background.",
            "",
            "Backgrounded work:",
            ...backgrounded.map((job) => `- ${job.type}: ${job.title && job.title.length > 0 ? job.title : job.id}`),
            "",
            "The backgrounded work is still unfinished. Move on to other work if you can. If there is nothing else useful to do, finish your response. Do not wait, sleep, poll, or report the backgrounded work as complete until a later completion notification is added to the conversation."
          ].join("\n")
        }).pipe(catchTag("Session.SyntheticConflictError", die));
      }),
      resume: (sessionID) => sessions.forSession(sessionID).resume(),
      synthetic: (input) => sessions.forSession(input.sessionID).synthetic(input),
      interrupt: (sessionID, options) => sessions.forSession(sessionID).interrupt(options),
      revert: {
        stage: (input) => sessions.forSession(input.sessionID).revert.stage(input),
        clear: (sessionID) => sessions.forSession(sessionID).revert.clear(),
        commit: (sessionID) => sessions.forSession(sessionID).revert.commit()
      }
    });
    return result;
  })
);
const node = makeGlobalNode({
  service: Service,
  layer,
  deps: [
    node$1,
    node$2,
    node$3,
    node$4,
    node$5,
    node$6,
    node$7,
    llmClient,
    node$8,
    node$9,
    node$a,
    node$b,
    node$c,
    node$d,
    FSUtil.node,
    node$e
  ]
});

export { ForkEmptyError, InvalidListCursorError, ListCursor, MessageNotFoundError, NotFoundError, Service, node };
