import * as PushWatcher from "./watcher.mjs";
import { Event } from '../../../schema/src/form.mjs';
import { Event as Event$1 } from '../../../schema/src/permission.mjs';
import '../../../schema/src/session-error.mjs';
import { InboxEnqueued, Viewed, Deleted, Archived, Step, Execution } from '../../../schema/src/session-event.mjs';
import { ID as ID$1 } from '../../../schema/src/session-message.mjs';
import { makeGlobalNode } from '../../../util/src/effect/app-node.mjs';
import { node as node$1, Service } from '../bus.mjs';
import { node as node$2, Service as Service$2 } from '../job.mjs';
import { node as node$5, Service as Service$1 } from '../session.mjs';
import { outstanding } from '../session/background.mjs';
import { node as node$3, Service as Service$3 } from './list.mjs';
import { node as node$4, Service as Service$4 } from './sender.mjs';
import { effectDiscard } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fn, option, map, ignoreCause, forkScoped, void as void_, andThen } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { getOrUndefined, isNone, isSome } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { decodeUnknownOption, Struct, String } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { ID } from '../session/schema.mjs';
import { runForEach } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';

const viewedAfter = 5e3;
const bodies = {
  succeeded: "Finished",
  failed: "Failed"
};
const Tool = Struct({ messageID: String, id: String });
const layer = effectDiscard(
  gen(function* () {
    const bus = yield* Service;
    const sessions = yield* Service$1;
    const jobs = yield* Service$2;
    const list = yield* Service$3;
    const sender = yield* Service$4;
    const stepped = /* @__PURE__ */ new Set();
    const asking = /* @__PURE__ */ new Map();
    const topLevel = fn("PushWatcher.topLevel")(function* (sessionID) {
      let session = yield* sessions.get(sessionID);
      while (session.parentID) session = yield* sessions.get(session.parentID);
      return session;
    });
    const finished = fn("PushWatcher.finished")(function* (sessionID, outcome, ran, time, idleMessageID, error) {
      if (!(yield* list.hasDevices())) return;
      const session = yield* sessions.get(sessionID);
      if (session.parentID) return;
      const running = yield* outstanding(
        jobs,
        { get: (id) => sessions.get(id).pipe(option, map(getOrUndefined)) },
        sessionID,
        yield* sessions.active
      );
      if (outcome === "succeeded" && running.some((job) => job.kind === "subagent" && job.sessionID === sessionID))
        return;
      const background = running.reduce(
        (counts, job) => ({ ...counts, [job.kind]: (counts[job.kind] ?? 0) + 1 }),
        {}
      );
      const [last] = ran ? yield* sessions.messages({ sessionID, type: "assistant", order: "desc", limit: 1 }) : [];
      const text = Array.from(
        (last?.type === "assistant" ? last.content : []).flatMap((part) => part.type === "text" ? [part.text] : []).join("\n").trim()
      ).slice(-500).join("");
      yield* sender.send({
        id: sessionID,
        type: "turn",
        sessionID,
        directory: session.location.directory,
        time,
        title: session.title || "OpenCode",
        body: bodies[outcome],
        data: {
          outcome,
          ...last && { messageID: last.id },
          idleMessageID,
          ...text && { text },
          ...error && {
            error: {
              type: error.type,
              message: error.message || void 0,
              status: error.status,
              retryAfterMs: error.retryAfterMs
            }
          },
          ...running.length > 0 && { background }
        },
        attention: false
      });
    });
    const question = fn("PushWatcher.question")(function* (form, time) {
      const kind = form.metadata?.kind;
      if (kind !== "question") return;
      const sessionID = decodeUnknownOption(ID)(form.sessionID);
      if (isNone(sessionID)) return;
      if (!(yield* list.hasDevices())) return;
      const session = yield* topLevel(sessionID.value);
      const field = form.fields[0];
      const choices = field.type === "string" || field.type === "multiselect" ? field : void 0;
      const options = choices?.options ?? [];
      const tool = decodeUnknownOption(Tool)(form.metadata?.tool);
      yield* sender.send({
        id: form.id,
        type: "form",
        sessionID: session.id,
        directory: session.location.directory,
        time,
        title: session.title || "OpenCode",
        body: field.description || field.title || form.title,
        // The top-level session is the one to open and the one bells apply to; the form belongs to this one.
        data: {
          formID: form.id,
          replySessionID: sessionID.value,
          kind,
          fieldCount: form.fields.length,
          ...choices && form.fields.length === 1 && { inlineReply: true },
          ...isSome(tool) && { source: { type: "tool", ...tool.value } },
          fields: [
            {
              key: field.key,
              type: field.type,
              ...field.title && { title: field.title },
              ...field.description && { description: field.description },
              ...choices?.custom && { custom: true },
              ...options.length > 0 && {
                options: options.map((option) => ({
                  label: option.label,
                  ...option.value !== option.label && { value: option.value },
                  ...option.description && { description: option.description }
                }))
              }
            }
          ]
        },
        attention: true
      });
    });
    const permission = fn("PushWatcher.permission")(function* (request, time) {
      if (!(yield* list.hasDevices())) return;
      const session = yield* topLevel(request.sessionID);
      asking.set(request.sessionID, (asking.get(request.sessionID) ?? /* @__PURE__ */ new Set()).add(request.id));
      yield* sender.send({
        id: request.id,
        type: "permission",
        sessionID: session.id,
        directory: session.location.directory,
        time,
        title: session.title || "OpenCode",
        body: `Needs permission: ${request.action}`,
        // A reply has to name the session that asked, which may be a subagent's.
        data: {
          requestID: request.id,
          replySessionID: request.sessionID,
          action: request.action,
          resources: request.resources,
          ...request.save?.length && { save: request.save },
          decisions: request.save?.length ? ["once", "always", "reject"] : ["once", "reject"],
          message: request.message,
          source: request.source
        },
        attention: true
      });
    });
    yield* bus.subscribe([Event.Created, Event$1.Asked]).pipe(
      runForEach((event) => {
        const notify = event.type === "form.created" ? question(event.data.form, event.created) : permission(event.data, event.created);
        return notify.pipe(ignoreCause({ log: "Warn", message: "Failed to notify phones" }));
      }),
      forkScoped({ startImmediately: true })
    );
    yield* bus.subscribe([
      Event$1.Replied,
      Event.Replied,
      Event.Cancelled,
      InboxEnqueued,
      Viewed,
      Deleted,
      Archived
    ]).pipe(
      runForEach((event) => {
        if (event.type === "session.archived") return sender.clearSession(event.data.sessionID, event.created);
        if (event.type === "session.deleted") {
          stepped.delete(event.data.sessionID);
          asking.delete(event.data.sessionID);
          return sender.clearSession(event.data.sessionID, event.created);
        }
        if (event.type === "permission.replied") {
          asking.get(event.data.sessionID)?.delete(event.data.requestID);
          return sender.clear([event.data.requestID], event.created);
        }
        if (event.type === "session.viewed") {
          if (event.created - event.data.idle < viewedAfter) return void_;
          return sender.clear([event.data.sessionID], event.created);
        }
        if (event.type !== "session.inbox.enqueued") return sender.clear([event.data.id], event.created);
        if (event.data.item.type !== "user") return void_;
        return sender.clear([event.data.sessionID], event.created);
      }),
      forkScoped({ startImmediately: true })
    );
    yield* bus.subscribe([
      Step.Started,
      Execution.Succeeded,
      Execution.Failed,
      Execution.Interrupted
    ]).pipe(
      runForEach((event) => {
        const sessionID = event.data.sessionID;
        if (event.type === "session.step.started") {
          stepped.add(sessionID);
          return void_;
        }
        const ran = stepped.delete(sessionID);
        const unanswered = Array.from(asking.get(sessionID) ?? []);
        asking.delete(sessionID);
        if (event.type === "session.execution.interrupted") return sender.clear(unanswered, event.created);
        if (event.type === "session.execution.succeeded" && !ran) return sender.clear(unanswered, event.created);
        const outcome = event.type === "session.execution.succeeded" ? "succeeded" : "failed";
        const error = event.type === "session.execution.failed" ? event.data.error : void 0;
        return sender.clear(unanswered, event.created).pipe(
          andThen(
            finished(sessionID, outcome, ran, event.created, ID$1.fromEvent(event.id), error)
          ),
          ignoreCause({ log: "Warn", message: "Failed to notify phones" })
        );
      }),
      forkScoped({ startImmediately: true })
    );
  })
);
const node = makeGlobalNode({
  name: "push-watcher",
  layer,
  deps: [node$1, node$2, node$3, node$4, node$5]
});

export { node };
