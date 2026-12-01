import * as Session from "./session.mjs";
import { ID as ID$1 } from '../../../schema/src/event.mjs';
import { FSUtil } from '../../../util/src/fs-util.mjs';
import { Service } from '../bus.mjs';
import { Service as Service$1 } from '../database/database.mjs';
import { Service as Service$3 } from '../instance/service.mjs';
import { userNotification } from '../shell/result.mjs';
import { NotFoundError, PromptConflictError, ShellStartError, CompactionConflictError, BusyError, InboxConflictError } from './error.mjs';
import { Viewed, Renamed, Archived, Unarchived, MetadataUpdated, Permissions, AgentSelected, ModelSelected, Shell, Skill } from '../../../schema/src/session-event.mjs';
import { Service as Service$4 } from './execution.mjs';
import { Service as Service$5 } from './inbox.mjs';
import { ID } from '../../../schema/src/session-message.mjs';
import { prepare } from './prompt.mjs';
import { commit, stage, clear } from './revert.mjs';
import { start } from './shell.mjs';
import { get } from './skill.mjs';
import '../../../schema/src/session.mjs';
import { Service as Service$2 } from './store.mjs';
import { make as make$1 } from './synthetic.mjs';
import { fn, orElseSucceed, uninterruptible, uninterruptibleMask, gen, provideService, catchTag, tapError, void as void_, orDie, mapError, forkIn, ignore, asVoid } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Scope } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Scope.mjs';
import { toEpochMillis } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/DateTime.mjs';
import { join } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Fiber.mjs';

const make = fn("Session.make")(function* () {
  const bus = yield* Service;
  const database = yield* Service$1;
  const store = yield* Service$2;
  const instances = yield* Service$3;
  const execution = yield* Service$4;
  const admission = yield* Service$5;
  const fs = yield* FSUtil.Service;
  const scope = yield* Scope;
  const get$1 = fn("Session.get")(function* (sessionID) {
    const session = yield* store.get(sessionID);
    if (!session) return yield* new NotFoundError({ sessionID });
    return session;
  });
  const message = fn("Session.message")(function* (sessionID, messageID) {
    const stored = yield* store.message(messageID);
    return stored?.sessionID === sessionID ? stored.message : void 0;
  });
  const view = fn("Session.view")(function* (sessionID, input) {
    const session = yield* get$1(sessionID);
    if (session.time.idle === void 0 || input.idle > toEpochMillis(session.time.idle) || session.time.viewed !== void 0 && toEpochMillis(session.time.viewed) >= input.idle)
      return;
    yield* bus.publish(Viewed, { sessionID, idle: input.idle });
  });
  const rename = fn("Session.rename")(function* (sessionID, input) {
    yield* get$1(sessionID);
    yield* bus.publish(Renamed, { sessionID, title: input.title });
  });
  const archive = fn("Session.archive")(function* (sessionID) {
    const session = yield* get$1(sessionID);
    if (session.time.archived) return;
    yield* bus.publish(Archived, { sessionID });
  });
  const unarchive = fn("Session.unarchive")(function* (sessionID) {
    const session = yield* get$1(sessionID);
    if (!session.time.archived) return;
    yield* bus.publish(Unarchived, { sessionID });
  });
  const setMetadata = fn("Session.setMetadata")(function* (sessionID, input) {
    yield* get$1(sessionID);
    yield* bus.publish(MetadataUpdated, { sessionID, metadata: input.metadata });
  });
  const setPermissions = fn("Session.setPermissions")(function* (sessionID, input) {
    yield* get$1(sessionID);
    yield* bus.publish(Permissions, { sessionID, permissions: input.permissions });
  });
  const switchAgent = fn("Session.switchAgent")(function* (sessionID, input) {
    const session = yield* get$1(sessionID);
    const current = session.agent ?? (yield* store.lastAssistantAfter({ sessionID }).pipe(orElseSucceed(() => void 0)))?.agent;
    if (current === input.agent) return;
    yield* bus.publish(AgentSelected, { sessionID, agent: input.agent, previous: session.agent });
  });
  const switchModel = fn("Session.switchModel")(function* (sessionID, input) {
    const session = yield* get$1(sessionID);
    if (session.model?.providerID === input.model.providerID && session.model.id === input.model.id && (session.model.variant ?? "default") === (input.model.variant ?? "default"))
      return;
    yield* bus.publish(ModelSelected, { sessionID, model: input.model, previous: session.model });
  });
  const mutatePending = (sessionID, inboxID, mutation) => mutation({ sessionID, id: inboxID }).pipe(
    catchTag(
      "SessionInbox.LifecycleConflict",
      () => gen(function* () {
        yield* get$1(sessionID);
        return yield* new InboxConflictError({ sessionID, inboxID });
      })
    )
  );
  const inbox = fn("Session.inbox")(function* (sessionID) {
    yield* get$1(sessionID);
    return yield* admission.list(sessionID);
  });
  const cancelInbox = fn("Session.cancelInbox")(
    (sessionID, inboxID) => mutatePending(sessionID, inboxID, admission.cancel),
    uninterruptible
  );
  const steerInbox = fn("Session.steerInbox")(function* (sessionID, inboxID) {
    yield* mutatePending(sessionID, inboxID, admission.steer);
    yield* execution.wake(sessionID);
  }, uninterruptible);
  const queueInbox = fn("Session.queueInbox")(
    (sessionID, inboxID) => mutatePending(sessionID, inboxID, admission.queue),
    uninterruptible
  );
  const prompt = fn("Session.prompt")(
    (sessionID, input, onAccepted) => uninterruptibleMask(
      (restore) => gen(function* () {
        const session = yield* get$1(sessionID);
        const messageID = input.id ?? ID.create();
        const admitted = yield* gen(function* () {
          const existing = yield* admission.reconcile({
            id: messageID,
            sessionID: session.id,
            type: "user",
            delivery: input.delivery ?? "steer"
          });
          if (existing) return existing;
          return yield* gen(function* () {
            const item = yield* restore(prepare({ session, messageID, input }));
            if (session.revert) yield* commit(bus, session);
            return yield* admission.admit({
              id: messageID,
              sessionID: session.id,
              item
            });
          }).pipe(
            instances.provide(session),
            provideService(Service$1, database),
            provideService(FSUtil.Service, fs)
          );
        }).pipe(
          catchTag("SessionInbox.LifecycleConflict", () => new PromptConflictError({ sessionID, messageID }))
        );
        if (input.resume !== false) yield* execution.wake(sessionID);
        if (onAccepted) yield* onAccepted;
        return admitted;
      })
    )
  );
  const shell = fn("Session.shell")(function* (sessionID, input) {
    const session = yield* get$1(sessionID);
    const running = yield* gen(function* () {
      const started = yield* start({ session, command: input.command }).pipe(
        provideService(Service$3, instances),
        tapError(
          (error) => synthetic(sessionID, {
            text: `User shell command failed to start:
${input.command}

${error.message}`,
            description: input.command,
            metadata: { source: "shell", state: "error" },
            resume: false
          }).pipe(
            catchTag("Session.NotFoundError", () => void_),
            orDie
          )
        ),
        mapError((error) => new ShellStartError({ sessionID, message: error.message }))
      );
      yield* bus.publish(
        Shell.Started,
        {
          sessionID,
          shell: started.info
        },
        { id: input.id ? ID$1.make(input.id.replace(/^msg_/, "evt_")) : void 0 }
      );
      const terminal = yield* started.result;
      const preview = yield* started.output;
      yield* bus.publish(Shell.Ended, {
        sessionID,
        shell: terminal.info,
        output: preview
      });
      yield* synthetic(sessionID, {
        ...userNotification(terminal),
        resume: false
      }).pipe(
        catchTag("Session.NotFoundError", () => void_),
        orDie
      );
    }).pipe(forkIn(scope, { startImmediately: true }));
    yield* join(running);
  });
  const skill = fn("Session.skill")(function* (sessionID, input) {
    const session = yield* get$1(sessionID);
    const skill2 = yield* get({ session, skill: input.skill }).pipe(
      provideService(Service$3, instances)
    );
    yield* bus.publish(
      Skill.Activated,
      {
        sessionID,
        id: skill2.id,
        name: skill2.name,
        text: skill2.content
      },
      { id: input.messageID ? ID$1.make(input.messageID.replace(/^msg_/, "evt_")) : void 0 }
    );
    if (input.resume !== false)
      yield* execution.resume(sessionID).pipe(ignore, forkIn(scope, { startImmediately: true }), asVoid);
  });
  const compact = fn("Session.compact")(function* (sessionID, input) {
    const session = yield* get$1(sessionID);
    if (session.revert) yield* commit(bus, session);
    const inputID = input.id ?? ID.create();
    const admitted = yield* admission.admitCompaction({
      id: inputID,
      sessionID,
      delivery: input.delivery ?? "steer"
    }).pipe(
      catchTag("SessionInbox.LifecycleConflict", () => new CompactionConflictError({ sessionID, inputID }))
    );
    yield* execution.wake(sessionID);
    return admitted;
  });
  const wait = fn("Session.wait")(function* (sessionID) {
    yield* get$1(sessionID);
    yield* execution.awaitIdle(sessionID);
  });
  const resume = fn("Session.resume")(function* (sessionID) {
    yield* get$1(sessionID);
    yield* execution.resume(sessionID);
  });
  const admitSynthetic = make$1(store, admission, execution.wake);
  const synthetic = (sessionID, input) => admitSynthetic({ ...input, sessionID });
  const interrupt = fn("Session.interrupt")(
    (sessionID, options) => uninterruptible(execution.interrupt(sessionID, options))
  );
  const stage$1 = fn("Session.revert.stage")(function* (sessionID, input) {
    const session = yield* get$1(sessionID);
    if (yield* execution.isActive(sessionID)) return yield* new BusyError({ sessionID });
    return yield* stage({ session, messageID: input.messageID, files: input.files }).pipe(
      provideService(Service$3, instances),
      provideService(Service$1, database),
      provideService(Service, bus)
    );
  });
  const clear$1 = fn("Session.revert.clear")(function* (sessionID) {
    const session = yield* get$1(sessionID);
    if (yield* execution.isActive(sessionID)) return yield* new BusyError({ sessionID });
    yield* clear(session).pipe(
      provideService(Service$3, instances),
      provideService(Service, bus)
    );
    return yield* execution.wake(sessionID);
  });
  const commit$1 = fn("Session.revert.commit")(function* (sessionID) {
    const session = yield* get$1(sessionID);
    if (yield* execution.isActive(sessionID)) return yield* new BusyError({ sessionID });
    return yield* commit(bus, session);
  });
  const revert = { stage: stage$1, clear: clear$1, commit: commit$1 };
  const operations = {
    get: get$1,
    message,
    view,
    rename,
    archive,
    unarchive,
    setMetadata,
    setPermissions,
    switchAgent,
    switchModel,
    inbox,
    prompt,
    synthetic,
    shell,
    skill,
    compact,
    wait,
    resume,
    interrupt,
    cancelInbox,
    steerInbox,
    queueInbox,
    revert
  };
  const forSession = (sessionID) => {
    const get2 = operations.get.bind(void 0, sessionID);
    const message2 = operations.message.bind(void 0, sessionID);
    const view2 = operations.view.bind(void 0, sessionID);
    const rename2 = operations.rename.bind(void 0, sessionID);
    const archive2 = operations.archive.bind(void 0, sessionID);
    const unarchive2 = operations.unarchive.bind(void 0, sessionID);
    const setMetadata2 = operations.setMetadata.bind(void 0, sessionID);
    const setPermissions2 = operations.setPermissions.bind(void 0, sessionID);
    const switchAgent2 = operations.switchAgent.bind(void 0, sessionID);
    const switchModel2 = operations.switchModel.bind(void 0, sessionID);
    const inbox2 = operations.inbox.bind(void 0, sessionID);
    const prompt2 = operations.prompt.bind(void 0, sessionID);
    const synthetic2 = operations.synthetic.bind(void 0, sessionID);
    const shell2 = operations.shell.bind(void 0, sessionID);
    const skill2 = operations.skill.bind(void 0, sessionID);
    const compact2 = operations.compact.bind(void 0, sessionID);
    const wait2 = operations.wait.bind(void 0, sessionID);
    const resume2 = operations.resume.bind(void 0, sessionID);
    const interrupt2 = operations.interrupt.bind(void 0, sessionID);
    const cancelInbox2 = operations.cancelInbox.bind(void 0, sessionID);
    const steerInbox2 = operations.steerInbox.bind(void 0, sessionID);
    const queueInbox2 = operations.queueInbox.bind(void 0, sessionID);
    const stage2 = operations.revert.stage.bind(void 0, sessionID);
    const clear2 = operations.revert.clear.bind(void 0, sessionID);
    const commit2 = operations.revert.commit.bind(void 0, sessionID);
    const revert2 = { stage: stage2, clear: clear2, commit: commit2 };
    return {
      id: sessionID,
      get: get2,
      message: message2,
      view: view2,
      rename: rename2,
      archive: archive2,
      unarchive: unarchive2,
      setMetadata: setMetadata2,
      setPermissions: setPermissions2,
      switchAgent: switchAgent2,
      switchModel: switchModel2,
      inbox: inbox2,
      prompt: prompt2,
      synthetic: synthetic2,
      shell: shell2,
      skill: skill2,
      compact: compact2,
      wait: wait2,
      resume: resume2,
      interrupt: interrupt2,
      cancelInbox: cancelInbox2,
      steerInbox: steerInbox2,
      queueInbox: queueInbox2,
      revert: revert2
    };
  };
  return { forSession };
});

export { make };
