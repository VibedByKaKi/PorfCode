import { Service as Service$3 } from '../../../core/src/instance/service.mjs';
import { Service } from '../../../core/src/session.mjs';
import { get } from '../../../core/src/session/stats.mjs';
import { Service as Service$5 } from '../../../core/src/session/title.mjs';
import { Service as Service$1 } from '../../../core/src/session/transfer.mjs';
import { Service as Service$2 } from '../../../core/src/session/instruction-entry.mjs';
import { Service as Service$4 } from '../../../core/src/form.mjs';
import { SessionMediaMessageResponse } from '../../../protocol/src/groups/message.mjs';
import { SessionMediaInboxResponse } from '../../../protocol/src/groups/session.mjs';
import { Api } from '../api.mjs';
import { wantsMediaRefs } from '../media-uri.mjs';
import { InvalidCursorError, InvalidRequestError, ConflictError, CommandNotFoundError, CommandExecutionError, SkillNotFoundError, ServiceUnavailableError, SessionBusyError, MessageNotFoundError, FormInvalidAnswerError, FormAlreadySettledError, FormNotFoundError } from '../../../protocol/src/errors.mjs';
import { AbsolutePath } from '../../../schema/src/schema.mjs';
import { locationErrors } from '../location.mjs';
import { missingSession, failedMessageDecode, missingMessage, skillLoadFailed, failedSnapshot } from './session-error.mjs';
import { group } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiBuilder.mjs';
import { gen, fnUntraced, catchTag, fn, try as try_, mapError, fail, log, orDie, void as void_, catchTags, as } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { toEpochMillis } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/DateTime.mjs';
import { NoContent } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiSchema.mjs';
import { schemaJson } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpServerResponse.mjs';
import { orDie as orDie$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';

function missingForm(id) {
  return new FormNotFoundError({ id, message: `Form not found: ${id}` });
}
const SessionHandler = group(
  Api,
  "server.session",
  (handlers) => gen(function* () {
    const session = yield* Service;
    const transfer = yield* Service$1;
    const instructions = yield* Service$2;
    const instances = yield* Service$3;
    const requireSession = (sessionID) => session.get(sessionID).pipe(catchTag("Session.NotFoundError", missingSession));
    const requireOwnedForm = fnUntraced(function* (sessionID, formID) {
      const form = yield* Service$4;
      const info = yield* form.get(formID).pipe(catchTag("Form.NotFoundError", () => missingForm(formID)));
      if (info.sessionID !== sessionID) return yield* missingForm(formID);
      return { form, info };
    });
    const busySession = (error) => new SessionBusyError({
      sessionID: error.sessionID,
      message: `Session is busy: ${error.sessionID}`
    });
    const pendingMutation = (effect, conflict) => effect.pipe(
      catchTag("Session.NotFoundError", missingSession),
      catchTag(
        "Session.InboxConflictError",
        (error) => new ConflictError({ resource: error.inboxID, message: `${conflict}: ${error.inboxID}` })
      ),
      as(NoContent.make())
    );
    return handlers.handle(
      "session.list",
      fn(function* (ctx) {
        return yield* session.list(ctx.query).pipe(
          catchTag(
            "Session.InvalidListCursorError",
            (error) => new InvalidCursorError({ message: error.message })
          )
        );
      })
    ).handle(
      "session.stats",
      fn(function* (ctx) {
        const timezone = ctx.query.timezone ?? "UTC";
        yield* try_({
          try: () => new Intl.DateTimeFormat("en-US", { timeZone: timezone }),
          catch: () => new InvalidRequestError({ message: `Invalid time zone: ${timezone}` })
        });
        return {
          data: yield* get({
            from: ctx.query.from,
            to: ctx.query.to,
            projectID: ctx.query.project,
            timezone,
            tools: ctx.query.tools
          }).pipe(
            mapError(() => new InvalidRequestError({ message: "Stats range must end after it starts" }))
          )
        };
      })
    ).handle(
      "session.create",
      fn(function* (ctx) {
        return {
          data: yield* session.create({
            id: ctx.payload.id,
            title: ctx.payload.title,
            agent: ctx.payload.agent,
            model: ctx.payload.model,
            metadata: ctx.payload.metadata,
            permissions: ctx.payload.permissions,
            ...ctx.payload.parentID === void 0 ? { location: ctx.payload.location ?? { directory: AbsolutePath.make(process.cwd()) } } : { parentID: ctx.payload.parentID }
          }).pipe(catchTag("Session.NotFoundError", missingSession))
        };
      })
    ).handle(
      "session.import",
      fn(function* (ctx) {
        return {
          data: yield* transfer.import({
            data: { info: ctx.payload.info, messages: ctx.payload.messages },
            location: ctx.payload.location ?? { directory: AbsolutePath.make(process.cwd()) }
          }).pipe(
            catchTag("Session.NotFoundError", missingSession),
            catchTag(
              "SessionTransfer.ImportConflictError",
              (error) => new ConflictError({
                message: `Session already exists: ${error.sessionID}`,
                resource: error.sessionID
              })
            )
          )
        };
      })
    ).handle(
      "session.export",
      fn(function* (ctx) {
        return {
          data: yield* transfer.export({ sessionID: ctx.params.sessionID, sanitize: ctx.query.sanitize }).pipe(
            catchTag("Session.NotFoundError", missingSession),
            catchTag("Session.MessageDecodeError", failedMessageDecode)
          )
        };
      })
    ).handle(
      "session.active",
      fn(function* () {
        const active = yield* session.active;
        return {
          data: Object.fromEntries(Array.from(active, (sessionID) => [sessionID, { type: "running" }]))
        };
      })
    ).handle(
      "session.get",
      fn(function* (ctx) {
        return {
          data: yield* session.get(ctx.params.sessionID).pipe(catchTag("Session.NotFoundError", missingSession))
        };
      })
    ).handle(
      "session.view",
      fn(function* (ctx) {
        yield* session.view({ sessionID: ctx.params.sessionID, idle: toEpochMillis(ctx.payload.idle) }).pipe(catchTag("Session.NotFoundError", missingSession));
        return NoContent.make();
      })
    ).handle(
      "session.remove",
      fn(function* (ctx) {
        yield* session.remove(ctx.params.sessionID).pipe(catchTag("Session.NotFoundError", missingSession));
        return NoContent.make();
      })
    ).handle(
      "session.environment",
      fn(function* (ctx) {
        yield* session.environment({ sessionID: ctx.params.sessionID, variables: ctx.payload.variables }).pipe(catchTag("Session.NotFoundError", missingSession));
        return NoContent.make();
      })
    ).handle(
      "session.fork",
      fn(function* (ctx) {
        return {
          data: yield* session.fork({ sessionID: ctx.params.sessionID, before: ctx.payload.before }).pipe(
            catchTag("Session.NotFoundError", missingSession),
            catchTag("Session.MessageNotFoundError", missingMessage),
            catchTag(
              "Session.ForkEmptyError",
              (error) => new InvalidRequestError({ message: error.message, kind: "empty_session" })
            )
          )
        };
      })
    ).handle(
      "session.switchAgent",
      fn(function* (ctx) {
        yield* session.switchAgent({ sessionID: ctx.params.sessionID, agent: ctx.payload.agent }).pipe(catchTag("Session.NotFoundError", missingSession));
        return NoContent.make();
      })
    ).handle(
      "session.switchModel",
      fn(function* (ctx) {
        yield* session.switchModel({ sessionID: ctx.params.sessionID, model: ctx.payload.model }).pipe(catchTag("Session.NotFoundError", missingSession));
        return NoContent.make();
      })
    ).handle(
      "session.update",
      fn(function* (ctx) {
        const info = yield* requireSession(ctx.params.sessionID);
        if (ctx.payload.title !== void 0) {
          if (ctx.payload.title) {
            yield* session.rename({ sessionID: ctx.params.sessionID, title: ctx.payload.title }).pipe(catchTag("Session.NotFoundError", missingSession));
          } else {
            yield* Service$5.use((title) => title.generate(ctx.params.sessionID)).pipe(
              instances.provide(info),
              locationErrors
            );
          }
        }
        if (ctx.payload.metadata !== void 0)
          yield* session.setMetadata({ sessionID: ctx.params.sessionID, metadata: ctx.payload.metadata }).pipe(catchTag("Session.NotFoundError", missingSession));
        if (ctx.payload.permissions !== void 0)
          yield* session.setPermissions({ sessionID: ctx.params.sessionID, permissions: ctx.payload.permissions }).pipe(catchTag("Session.NotFoundError", missingSession));
        if (ctx.payload.archived !== void 0)
          yield* (ctx.payload.archived ? session.archive : session.unarchive)(ctx.params.sessionID).pipe(
            catchTag("Session.NotFoundError", missingSession)
          );
        return NoContent.make();
      })
    ).handle(
      "session.move",
      fn(function* (ctx) {
        yield* session.move({
          sessionID: ctx.params.sessionID,
          directory: ctx.payload.directory,
          delivery: ctx.payload.delivery
        }).pipe(
          catchTag("Session.NotFoundError", missingSession),
          catchTag(
            "Session.DestinationNotFoundError",
            (error) => fail(new InvalidRequestError({ message: `Directory does not exist: ${error.directory}` }))
          ),
          catchTag(
            "Session.DestinationNotDirectoryError",
            (error) => fail(new InvalidRequestError({ message: `Not a directory: ${error.directory}` }))
          ),
          catchTag(
            "Session.DestinationUnavailableError",
            (error) => fail(new InvalidRequestError({ message: `Directory is unavailable: ${error.directory}` }))
          )
        );
        return NoContent.make();
      })
    ).handle(
      "session.prompt",
      fn(function* (ctx) {
        return {
          data: yield* session.prompt({
            sessionID: ctx.params.sessionID,
            id: ctx.payload.id,
            text: ctx.payload.text,
            files: ctx.payload.files,
            agents: ctx.payload.agents,
            skills: ctx.payload.skills,
            metadata: ctx.payload.metadata,
            delivery: ctx.payload.delivery,
            resume: ctx.payload.resume
          }).pipe(
            catchTag("Session.NotFoundError", missingSession),
            catchTag(
              "Session.PromptConflictError",
              (error) => fail(
                new ConflictError({
                  message: `Prompt message ID conflicts with an existing durable record: ${error.messageID}`,
                  resource: error.messageID
                })
              )
            ),
            catchTag(
              "Session.AttachmentError",
              (error) => fail(new InvalidRequestError({ message: error.message, field: "files" }))
            ),
            catchTag(
              "Session.SkillNotFoundError",
              (error) => fail(new InvalidRequestError({ message: `Skill not found: ${error.skill}`, field: "skills" }))
            ),
            catchTag("Skill.LoadError", skillLoadFailed),
            locationErrors
          )
        };
      })
    ).handle(
      "session.command",
      fn(function* (ctx) {
        yield* session.command({
          sessionID: ctx.params.sessionID,
          command: ctx.payload.name,
          text: ctx.payload.text,
          files: ctx.payload.files,
          agents: ctx.payload.agents,
          skills: ctx.payload.skills,
          delivery: ctx.payload.delivery
        }).pipe(
          catchTag("Session.NotFoundError", missingSession),
          catchTag(
            "Command.NotFoundError",
            (error) => fail(
              new CommandNotFoundError({
                command: error.command,
                message: error.message
              })
            )
          ),
          catchTag(
            "Command.ExecutionError",
            (error) => fail(
              new CommandExecutionError({
                command: error.command,
                message: error.message
              })
            )
          ),
          locationErrors
        );
        return NoContent.make();
      })
    ).handle(
      "session.skill",
      fn(function* (ctx) {
        yield* session.skill({
          sessionID: ctx.params.sessionID,
          skill: ctx.payload.id,
          resume: ctx.payload.resume
        }).pipe(
          catchTag("Session.NotFoundError", missingSession),
          catchTag(
            "Session.SkillNotFoundError",
            (error) => fail(new SkillNotFoundError({ skill: error.skill, message: `Skill not found: ${error.skill}` }))
          ),
          catchTag("Skill.LoadError", skillLoadFailed),
          locationErrors
        );
        return NoContent.make();
      })
    ).handle(
      "session.synthetic",
      fn(function* (ctx) {
        const data = yield* session.synthetic({
          id: ctx.payload.id,
          sessionID: ctx.params.sessionID,
          text: ctx.payload.text,
          description: ctx.payload.description,
          metadata: ctx.payload.metadata,
          delivery: ctx.payload.delivery,
          resume: ctx.payload.resume
        }).pipe(
          catchTag("Session.NotFoundError", missingSession),
          catchTag(
            "Session.SyntheticConflictError",
            (error) => fail(
              new ConflictError({
                message: `Synthetic input ID conflicts with an existing durable record: ${error.inputID}`,
                resource: error.inputID
              })
            )
          )
        );
        return { data };
      })
    ).handle(
      "session.shell",
      fn(function* (ctx) {
        yield* session.shell({ sessionID: ctx.params.sessionID, id: ctx.payload.id, command: ctx.payload.command }).pipe(
          catchTag("Session.NotFoundError", missingSession),
          catchTag(
            "Session.ShellStartError",
            (error) => fail(new ServiceUnavailableError({ message: error.message, service: "shell" }))
          )
        );
        return NoContent.make();
      })
    ).handle(
      "session.compact",
      fn(function* (ctx) {
        return {
          data: yield* session.compact({ sessionID: ctx.params.sessionID, id: ctx.payload.id, delivery: ctx.payload.delivery }).pipe(
            catchTag("Session.NotFoundError", missingSession),
            catchTag(
              "Session.CompactionConflictError",
              (error) => fail(
                new ConflictError({
                  message: `Compaction input ID conflicts with an existing durable record: ${error.inputID}`,
                  resource: error.inputID
                })
              )
            )
          )
        };
      })
    ).handle(
      "session.wait",
      fn(function* (ctx) {
        yield* session.wait(ctx.params.sessionID).pipe(catchTag("Session.NotFoundError", missingSession));
        return NoContent.make();
      })
    ).handle(
      "session.revert.stage",
      fn(function* (ctx) {
        yield* log("session.revert.stage", {
          sessionID: ctx.params.sessionID,
          messageID: ctx.payload.messageID,
          files: ctx.payload.files
        });
        return {
          data: yield* session.revert.stage({ ...ctx.params, ...ctx.payload }).pipe(
            catchTag("Session.NotFoundError", missingSession),
            catchTag("Session.MessageNotFoundError", missingMessage),
            catchTag("Session.BusyError", busySession),
            catchTag("Snapshot.Error", failedSnapshot("stage session revert", ctx.params.sessionID)),
            locationErrors
          )
        };
      })
    ).handle(
      "session.revert.clear",
      fn(function* (ctx) {
        yield* log("session.revert.clear", { sessionID: ctx.params.sessionID });
        yield* session.revert.clear(ctx.params.sessionID).pipe(
          catchTag("Session.NotFoundError", missingSession),
          catchTag("Session.BusyError", busySession),
          catchTag("Snapshot.Error", failedSnapshot("clear session revert", ctx.params.sessionID)),
          locationErrors
        );
        return NoContent.make();
      })
    ).handle(
      "session.revert.commit",
      fn(function* (ctx) {
        yield* log("session.revert.commit", { sessionID: ctx.params.sessionID });
        yield* session.revert.commit(ctx.params.sessionID).pipe(
          catchTag("Session.NotFoundError", missingSession),
          catchTag("Session.BusyError", busySession)
        );
        return NoContent.make();
      })
    ).handle(
      "session.context",
      fn(function* (ctx) {
        return {
          data: yield* session.context(ctx.params.sessionID).pipe(
            catchTag("Session.NotFoundError", missingSession),
            catchTag("Session.MessageDecodeError", failedMessageDecode)
          )
        };
      })
    ).handle(
      "session.diff",
      fn(function* (ctx) {
        return {
          data: yield* session.diff({ sessionID: ctx.params.sessionID, ...ctx.query }).pipe(
            catchTag("Session.NotFoundError", missingSession),
            catchTag("Session.MessageNotFoundError", missingMessage),
            catchTag(
              "Session.TurnRangeError",
              (error) => new InvalidRequestError({ message: error.message, field: error.field })
            ),
            catchTag("Snapshot.Error", failedSnapshot("diff session turn", ctx.params.sessionID)),
            locationErrors
          )
        };
      })
    ).handle(
      "session.inbox.list",
      fn(function* (ctx) {
        if (wantsMediaRefs(ctx.request))
          return yield* schemaJson(SessionMediaInboxResponse)({
            data: yield* session.inboxWithRefs(ctx.params.sessionID).pipe(catchTag("Session.NotFoundError", missingSession))
          }).pipe(orDie);
        return {
          data: yield* session.inbox(ctx.params.sessionID).pipe(catchTag("Session.NotFoundError", missingSession))
        };
      })
    ).handle(
      "session.inbox.cancel",
      fn(function* (ctx) {
        yield* session.cancelInbox({ sessionID: ctx.params.sessionID, inboxID: ctx.params.inboxID }).pipe(
          catchTag("Session.NotFoundError", missingSession),
          catchTag("Session.InboxConflictError", () => void_)
        );
        return NoContent.make();
      })
    ).handle(
      "session.inbox.update",
      fn(function* (ctx) {
        return yield* pendingMutation(
          ctx.payload.delivery === "steer" ? session.steerInbox({ sessionID: ctx.params.sessionID, inboxID: ctx.params.inboxID }) : session.queueInbox({ sessionID: ctx.params.sessionID, inboxID: ctx.params.inboxID }),
          `Pending input cannot change to ${ctx.payload.delivery}`
        );
      })
    ).handle(
      "session.instructions.entry.list",
      fn(function* (ctx) {
        yield* requireSession(ctx.params.sessionID);
        return { data: yield* instructions.list(ctx.params.sessionID) };
      })
    ).handle(
      "session.instructions.entry.put",
      fn(function* (ctx) {
        yield* requireSession(ctx.params.sessionID);
        yield* instructions.put({ sessionID: ctx.params.sessionID, key: ctx.params.key, value: ctx.payload.value });
        return NoContent.make();
      })
    ).handle(
      "session.instructions.entry.remove",
      fn(function* (ctx) {
        yield* requireSession(ctx.params.sessionID);
        yield* instructions.remove({ sessionID: ctx.params.sessionID, key: ctx.params.key });
        return NoContent.make();
      })
    ).handle(
      "session.generate",
      fn(function* (ctx) {
        const result = yield* session.generate({ sessionID: ctx.params.sessionID, prompt: ctx.payload.prompt }).pipe(
          mapError(
            (error) => error._tag === "Session.NotFoundError" ? missingSession(error) : new ServiceUnavailableError({ message: error.message, service: "session generation" })
          )
        );
        return { data: result };
      })
    ).handle(
      "session.log",
      fn(function* (ctx) {
        yield* session.get(ctx.params.sessionID).pipe(catchTag("Session.NotFoundError", missingSession));
        return session.log({ sessionID: ctx.params.sessionID, after: ctx.query.after, follow: ctx.query.follow }).pipe(orDie$1);
      })
    ).handle(
      "session.interrupt",
      fn(function* (ctx) {
        yield* requireSession(ctx.params.sessionID);
        return { interrupted: yield* session.interrupt(ctx.params.sessionID, { resume: ctx.query.resume }) };
      })
    ).handle(
      "session.background",
      fn(function* (ctx) {
        yield* session.background(ctx.params.sessionID).pipe(catchTag("Session.NotFoundError", missingSession));
        return NoContent.make();
      })
    ).handle(
      "session.message",
      fn(function* (ctx) {
        yield* session.get(ctx.params.sessionID).pipe(catchTag("Session.NotFoundError", missingSession));
        if (wantsMediaRefs(ctx.request)) {
          const message = yield* session.messageWithRefs(ctx.params);
          if (message)
            return yield* schemaJson(SessionMediaMessageResponse)({ data: message }).pipe(
              orDie
            );
        } else {
          const message = yield* session.message(ctx.params);
          if (message) return { data: message };
        }
        return yield* new MessageNotFoundError({
          sessionID: ctx.params.sessionID,
          messageID: ctx.params.messageID,
          message: `Message not found: ${ctx.params.messageID}`
        });
      })
    ).handle(
      "session.form.list",
      fn(function* (ctx) {
        const form = yield* Service$4;
        return { data: yield* form.list({ sessionID: ctx.params.sessionID }) };
      })
    ).handle(
      "session.form.create",
      fn(function* (ctx) {
        const form = yield* Service$4;
        const created = yield* form.create({
          id: ctx.payload.id,
          sessionID: ctx.params.sessionID,
          title: ctx.payload.title,
          metadata: ctx.payload.metadata,
          fields: ctx.payload.fields
        }).pipe(
          catchTags({
            "Form.AlreadyExistsError": (error) => new ConflictError({ resource: error.id, message: error.message }),
            "Form.InvalidFormError": (error) => new InvalidRequestError({ message: error.message, field: "fields" })
          })
        );
        return { data: created };
      })
    ).handle(
      "session.form.get",
      fn(function* (ctx) {
        const owned = yield* requireOwnedForm(ctx.params.sessionID, ctx.params.formID);
        const state = yield* owned.form.state(ctx.params.formID).pipe(catchTag("Form.NotFoundError", () => missingForm(ctx.params.formID)));
        return { data: { ...owned.info, state } };
      })
    ).handle(
      "session.form.reply",
      fn(function* (ctx) {
        const owned = yield* requireOwnedForm(ctx.params.sessionID, ctx.params.formID);
        yield* owned.form.reply({ id: ctx.params.formID, answer: ctx.payload.answer }).pipe(
          catchTags({
            "Form.AlreadySettledError": (error) => new FormAlreadySettledError({ id: error.id, message: error.message }),
            "Form.InvalidAnswerError": (error) => new FormInvalidAnswerError({ id: error.id, message: error.message }),
            "Form.NotFoundError": () => missingForm(ctx.params.formID)
          })
        );
        return NoContent.make();
      })
    ).handle(
      "session.form.cancel",
      fn(function* (ctx) {
        const owned = yield* requireOwnedForm(ctx.params.sessionID, ctx.params.formID);
        yield* owned.form.cancel(ctx.params.formID, { message: ctx.query.message }).pipe(
          catchTags({
            "Form.AlreadySettledError": (error) => new FormAlreadySettledError({ id: error.id, message: error.message }),
            "Form.NotFoundError": () => missingForm(ctx.params.formID)
          })
        );
        return NoContent.make();
      })
    );
  })
);

export { SessionHandler };
