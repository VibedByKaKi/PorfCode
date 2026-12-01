import * as Automation from "./automation.mjs";
import { randomUUID } from 'node:crypto';
import os__default from 'node:os';
import path__default from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { and, ne, eq, or, lte, isNull, gt, isNotNull } from '../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/conditions.mjs';
import { asc } from '../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/select.mjs';
import { min } from '../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/functions/aggregate.mjs';
import { makeGlobalNode } from '../../util/src/effect/app-node.mjs';
import '../../util/src/effect/layer-node.mjs';
import { FSUtil } from '../../util/src/fs-util.mjs';
import { runSessionID, ID as ID$1, durationMillis } from '../../schema/src/automation.mjs';
export { Action, ActionInput, CreateInput, Info, Outcome, Request, Status, Target, Trigger } from '../../schema/src/automation.mjs';
import { AbsolutePath } from '../../schema/src/schema.mjs';
import { Service as Service$8 } from './agent.mjs';
import { matchesAuthor } from './automation/author.mjs';
import { boundedOutput, run, handoffOutput, authorize } from './automation/code.mjs';
import { input, prompt, follow, check } from './automation/event.mjs';
import { start, authorize as authorize$1 } from './automation/shell.mjs';
import { AutomationTable } from './automation/sql.mjs';
import { Service as Service$b, latest } from './config.mjs';
import { node as node$1, Service as Service$2 } from './database/database.mjs';
import { DirectoryNotFoundError } from './filesystem.mjs';
import { node as node$6, Service as Service$6 } from './instance/service.mjs';
import { make as make$3 } from './kv/lease.mjs';
import { Service as Service$a } from './location.mjs';
import { node as node$5, Service as Service$5, canonical } from './location-service-map.mjs';
import { Service as Service$9, Unattended } from './permission.mjs';
import { awaitActivation } from './plugin/service.mjs';
import { node as node$4, Service as Service$4 } from './project.mjs';
import { node as node$2, Service as Service$3 } from './session.mjs';
import { node as node$3, Service as Service$7 } from './session/execution.mjs';
import { ID } from '../../schema/src/session-message.mjs';
import '../../schema/src/session.mjs';
import { SessionInboxTable } from './session/sql.mjs';
import { reached } from './session/subagent-depth.mjs';
import { output } from './shell/result.mjs';
import { absurd } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Function.mjs';
import { Service as Service$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, scope, fnUntraced, result, orDie, asVoid, onExit, forkIn, catchTag, flatMap, withSpan, forEach, catchCause, interrupt, logWarning, andThen, ignore, schedule, provideService, catchIf, raceFirst, sleep, void as void_, map, succeed as succeed$1, timeoutOption, logError, scoped, forkScoped, forever, ensuring, mapError, fn, filter, fail, provide, undefined as undefined_ } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { make } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Latch.mjs';
import { make as make$1, clear, remove, has, run as run$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/FiberMap.mjs';
import { currentTimeMillis } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';
import { make as make$2, succeed, done, await as _await } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Deferred.mjs';
import { isSuccess, isFailure } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Result.mjs';
import { hasInterruptsOnly, squash } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';
import { spaced } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schedule.mjs';
import { make as make$4 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Semaphore.mjs';
import { empty, fromEffectDrain, takeWhileEffect, unwrap, runDrain } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { parse, parseUnsafe, next } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cron.mjs';
import { isNone, match, flatMap as flatMap$1, some, none, map as map$1, liftThrowable, getOrThrowWith } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { zoneToString, zoneMakeLocal, zoneMakeNamed, make as make$5, makeZoned, toEpochMillis, makeUnsafe } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/DateTime.mjs';
import { TaggedError, String as String$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

class NotFoundError extends TaggedError()("Automation.NotFoundError", {
  automationID: ID$1
}) {
  get message() {
    return `Automation not found: ${this.automationID}`;
  }
}
class InvalidError extends TaggedError()("Automation.InvalidError", {
  reason: String$1
}) {
  get message() {
    return this.reason;
  }
}
class DisabledError extends TaggedError()("Automation.DisabledError", {}) {
  get message() {
    return "Automations are disabled. Set automations to true in config to enable them.";
  }
}
class Service extends Service$1()("@opencode/Automation") {
}
const MINUTE = 6e4;
const HOUR = 60 * MINUTE;
const MIN_PROMPT_INTERVAL = MINUTE;
const MIN_CODE_INTERVAL = 15e3;
const LATE_AFTER = MINUTE;
const MAX_SLEEP = 3e4;
const LEADER_KEY = "automation:leader";
const LEADER_TTL = 2 * MAX_SLEEP;
const DISABLED_RETRY = HOUR;
const FAILED_RETRY = 5 * MINUTE;
const TICK_CONCURRENCY = 4;
const duration = (value) => match(durationMillis(value), {
  onNone: () => fail(new InvalidError({ reason: `Invalid duration: ${value}` })),
  onSome: (millis2) => millis2 > 0 ? succeed$1(millis2) : fail(new InvalidError({ reason: `Duration must be positive: ${value}` }))
});
const millis = (value) => getOrThrowWith(durationMillis(value), () => new Error(`Invalid duration: ${value}`));
const RELATIVE = /^in\s+(.+)$/i;
const OFFSET = /\d(?:z|[+-]\d{2}:?\d{2})$/i;
const parseTime = (raw, zone, now) => {
  const input = raw.trim();
  const relative = RELATIVE.exec(input);
  if (relative) {
    return flatMap$1(
      durationMillis(relative[1]),
      (delay) => delay > 0 ? some(now + delay) : none()
    );
  }
  return map$1(
    OFFSET.test(input) ? make$5(input) : makeZoned(input, { timeZone: zone, adjustForTimeZone: true }),
    toEpochMillis
  );
};
const cronNext = liftThrowable(next);
const nextCron = (cron, now, from = now) => {
  const next = cronNext(cron, new Date(from));
  if (isNone(next)) return void 0;
  const at = next.value.getTime();
  return at > now ? at : nextCron(cron, now, at + HOUR);
};
const following = (row, now) => {
  const trigger = row.trigger;
  switch (trigger.type) {
    case "at":
    case "event":
      return void 0;
    case "every": {
      const every = millis(trigger.every);
      const due = row.next_due_at ?? now;
      return due + (Math.floor((now - due) / every) + 1) * every;
    }
    case "cron":
      return nextCron(parseUnsafe(trigger.cron, row.tz), now);
    default:
      return absurd();
  }
};
const finished = (row, next) => next === void 0 || row.expires_at !== null && next > row.expires_at;
const expired = (row, now) => row.expires_at !== null && now > row.expires_at;
const optionalTime = (value) => value === null ? void 0 : makeUnsafe(value);
const deliverySummary = (sessionID, subagent) => `${subagent === void 0 ? "Prompted" : "Started subagent"} ${sessionID}`;
const toInfo = (row) => ({
  id: row.id,
  name: row.name,
  projectID: row.project_id,
  sessionID: row.session_id ?? void 0,
  directory: row.directory,
  trigger: row.trigger,
  tz: row.tz,
  action: row.action,
  expires: optionalTime(row.expires_at),
  status: row.status,
  nextDueAt: optionalTime(row.next_due_at),
  runCount: row.run_count,
  lastRunAt: optionalTime(row.last_run_at),
  lastOutcome: row.last_outcome ?? void 0,
  lastOutput: row.last_output ?? void 0,
  state: row.state ?? void 0,
  time: { created: makeUnsafe(row.time_created), updated: makeUnsafe(row.time_updated) }
});
const layer = effect(
  Service,
  gen(function* () {
    const database = yield* Service$2;
    const db = database.db;
    const fs = yield* FSUtil.Service;
    const sessions = yield* Service$3;
    const projects = yield* Service$4;
    const locations = yield* Service$5;
    const instances = yield* Service$6;
    const execution = yield* Service$7;
    const scope$1 = yield* scope;
    const doorbell = yield* make();
    const watches = yield* make$1();
    const subagent = (owner, id, invocation) => gen(function* () {
      yield* awaitActivation;
      const location$1 = yield* Service$a;
      if (location$1.project.id !== owner.projectID)
        return yield* new InvalidError({ reason: "The creating session's location is no longer in its project" });
      const config = yield* Service$b;
      const limit = yield* reached(owner, sessions, config);
      if (limit !== void 0) return yield* new InvalidError({ reason: `Subagent depth limit reached (${limit})` });
      const agents = yield* Service$8;
      const agent = yield* agents.resolve(id);
      if (!agent) return yield* new InvalidError({ reason: `Unknown subagent: ${id}` });
      if (agent.hidden) return yield* new InvalidError({ reason: `Subagent ${id} is hidden` });
      if (agent.mode === "primary") return yield* new InvalidError({ reason: `Agent ${id} is primary-only` });
      const creator = yield* agents.resolve(owner.agent);
      if (!creator)
        return yield* new InvalidError({
          reason: `Creating session's agent not found: ${owner.agent ?? "(default)"}`
        });
      if (invocation && !matchesAuthor(owner, creator, invocation))
        return yield* new InvalidError({ reason: "Create the automation with the session's current agent" });
      const permission = yield* Service$9;
      yield* permission.assert({
        action: "subagent",
        resources: [agent.id],
        ...invocation ?? { sessionID: owner.id, agent: creator.id }
      }).pipe(
        // Only consulted for an ask. Never borrow an ambient grant, even if a hook turned a config allow into an ask.
        provideService(Unattended, [{ action: "subagent", resource: "*", effect: "deny" }]),
        catchTag(
          "Permission.BlockedError",
          (error) => new InvalidError({ reason: `Cannot start subagent ${id}: ${error.message}` })
        )
      );
      return agent;
    }).pipe(instances.provide(owner));
    const inDirectory = (directory) => (effect) => provide(effect, locations.get(canonical({ directory: AbsolutePath.make(directory) })));
    const settings = (directory) => gen(function* () {
      const config = yield* Service$b;
      const entries = yield* config.entries();
      return {
        enabled: latest(entries, "automations") ?? true,
        timezone: latest(entries, "timezone")
      };
    }).pipe(inDirectory(directory));
    const visible = (directory) => settings(directory).pipe(
      map((value) => value.enabled),
      catchTag("FileSystem.DirectoryNotFoundError", () => succeed$1(true))
    );
    const findVisible = (id, projectID) => gen(function* () {
      const row = yield* find(id);
      if (projectID !== void 0 && row.project_id !== projectID)
        return yield* new NotFoundError({ automationID: id });
      if (!(yield* visible(row.directory))) return yield* new DisabledError();
      return row;
    });
    const find = (id) => db.select().from(AutomationTable).where(eq(AutomationTable.id, id)).get().pipe(
      orDie,
      flatMap((row) => row ? succeed$1(row) : fail(new NotFoundError({ automationID: id })))
    );
    const settle = (row, values, options) => db.update(AutomationTable).set(values).where(
      and(
        eq(AutomationTable.id, row.id),
        eq(AutomationTable.run_count, row.run_count),
        options?.evenIfPaused ? ne(AutomationTable.status, "done") : eq(AutomationTable.status, "active")
      )
    ).run().pipe(orDie);
    const pauseWith = (row, now, reason) => settle(
      row,
      { status: "paused", last_outcome: "failed", last_output: reason, retry_at: null, time_updated: now },
      { evenIfPaused: true }
    );
    const pending = (id) => db.select({ id: SessionInboxTable.id }).from(SessionInboxTable).where(eq(SessionInboxTable.id, id)).get().pipe(
      orDie,
      map((row) => row !== void 0)
    );
    const existing = (sessionID) => sessions.get(sessionID).pipe(catchTag("Session.NotFoundError", () => undefined_));
    const advance = (row, ended, done = false, event) => {
      if (event && row.event_position)
        return {
          ...done ? { status: "done" } : {},
          event_position: { ...row.event_position, cursor: event.position.cursor }
        };
      const next = following(row, ended);
      return done || finished(row, next) ? { status: "done", next_due_at: null } : { next_due_at: next };
    };
    const promptTarget = fnUntraced(function* (row, to) {
      if (to.session !== void 0) {
        const target = yield* existing(to.session);
        if (!target) return yield* new InvalidError({ reason: `Target session ${to.session} no longer exists` });
        if (target.projectID !== row.project_id)
          return yield* new InvalidError({ reason: `Target session ${to.session} moved to another project` });
        return target.id;
      }
      const owner = row.session_id === null ? void 0 : yield* existing(row.session_id);
      if (!owner)
        return yield* new InvalidError({ reason: "The session that created this automation no longer exists" });
      if (owner.projectID !== row.project_id)
        return yield* new InvalidError({ reason: "The session that created this automation moved to another project" });
      const agent = yield* subagent(owner, to.subagent);
      const child = yield* sessions.create({
        id: runSessionID(row.id, row.run_count + 1),
        parentID: owner.id,
        agent: agent.id,
        model: agent.model ?? owner.model,
        title: row.name
      });
      if (child.parentID !== owner.id || child.agent !== agent.id || child.projectID !== row.project_id)
        return yield* new InvalidError({ reason: `Run child ${child.id} has a different parent, agent or project` });
      if (!isDeepStrictEqual(child.location, owner.location))
        return yield* new InvalidError({ reason: `Run child ${child.id} is no longer in the creator's location` });
      if (!isDeepStrictEqual(child.permissions, owner.permissions))
        return yield* new InvalidError({ reason: `Run child ${child.id} no longer matches the creator's permissions` });
      return child.id;
    });
    const codeFailed = fnUntraced(function* (row, now, outcome, event) {
      const ended = yield* currentTimeMillis;
      const reason = outcome.output === void 0 ? outcome.error : `${outcome.error}
${outcome.output}`;
      return yield* settle(row, {
        failures: row.failures + 1,
        last_outcome: "failed",
        last_output: boundedOutput(reason),
        retry_at: null,
        ...advance(row, ended, false, event),
        time_updated: ended
      });
    });
    const runShell = fnUntraced(function* (row, action, now, event) {
      const run2 = row.run_count + 1;
      const owner = row.session_id === null ? void 0 : yield* existing(row.session_id);
      if (!owner) return yield* pauseWith(row, now, "The session that authorized this command no longer exists");
      if (owner.location.workspaceID !== void 0)
        return yield* pauseWith(row, now, "The session that authorized this command runs in a workspace environment");
      const missingDirectory = () => pauseWith(row, now, `Directory no longer exists: ${row.directory}`);
      if (!(yield* fs.isDir(row.directory))) return yield* missingDirectory();
      const admitted = yield* make$2();
      yield* gen(function* () {
        const started = yield* start(owner, action, row.directory).pipe(result);
        yield* settle(
          row,
          {
            run_count: run2,
            last_run_at: now,
            retry_at: null,
            ...advance(row, now, false, event),
            time_updated: now
          },
          { evenIfPaused: true }
        );
        yield* succeed(admitted, void 0);
        const captured = isSuccess(started) ? output(yield* started.success) : void 0;
        const output$1 = captured ? `Exit code: ${captured.exit ?? "unknown"}
${captured.output}` : isFailure(started) ? started.failure.message : "";
        yield* db.update(AutomationTable).set({
          last_outcome: captured?.exit === 0 ? "fired" : "failed",
          last_output: boundedOutput(output$1),
          time_updated: yield* currentTimeMillis
        }).where(
          and(
            eq(AutomationTable.id, row.id),
            eq(AutomationTable.run_count, run2),
            ne(AutomationTable.status, "paused")
          )
        ).run().pipe(orDie);
      }).pipe(
        asVoid,
        inDirectory(row.directory),
        onExit((exit) => done(admitted, exit)),
        forkIn(scope$1)
      );
      return yield* _await(admitted).pipe(
        catchTag("FileSystem.DirectoryNotFoundError", missingDirectory)
      );
    });
    const runAction = fnUntraced(
      function* (row, now, event) {
        const action = row.action;
        if (action.type === "shell") return yield* runShell(row, action, now, event);
        const run2 = row.run_count + 1;
        const dueAt = row.next_due_at ?? now;
        const late = now - dueAt >= LATE_AFTER;
        const id = `msg_${row.id}_${run2}`;
        const complete = fnUntraced(function* (values, done = false) {
          const ended = yield* currentTimeMillis;
          yield* settle(
            row,
            {
              ...values,
              run_count: run2,
              last_run_at: now,
              last_outcome: late ? "late" : "fired",
              retry_at: null,
              ...advance(row, ended, done, event),
              time_updated: action.type === "code" ? ended : now
            },
            { evenIfPaused: true }
          );
        });
        const admit = (sessionID, text, values, done = false) => {
          const messageID = ID.make(action.type === "code" ? `${id}_send` : id);
          return sessions.prompt(
            {
              sessionID,
              id: messageID,
              text,
              delivery: "steer",
              metadata: { automation: { id: row.id, name: row.name, run: run2, dueAt, late } }
            },
            complete({ ...values, last_message_id: messageID }, done)
          );
        };
        switch (action.type) {
          case "prompt": {
            const text = event ? prompt(action.prompt, event) : action.prompt;
            if (event && Buffer.byteLength(text) > 32768)
              return yield* settle(row, {
                last_outcome: "skipped",
                last_output: "Event prompt exceeds 32 KiB",
                retry_at: null,
                ...advance(row, now, false, event),
                time_updated: now
              });
            const target = yield* promptTarget(row, action.to);
            if (!event && action.to.session && row.last_message_id && (yield* pending(row.last_message_id))) {
              yield* execution.wake(target);
              return yield* settle(row, {
                last_outcome: "skipped",
                retry_at: null,
                ...advance(row, yield* currentTimeMillis),
                time_updated: now
              });
            }
            return yield* admit(target, text, { last_output: deliverySummary(target, action.to.subagent) });
          }
          case "code": {
            const owner = row.session_id === null ? void 0 : yield* existing(row.session_id);
            if (!owner)
              return yield* pauseWith(row, now, `The session that authorized this automation's tools no longer exists`);
            if (owner.projectID !== row.project_id)
              return yield* pauseWith(
                row,
                now,
                "The session that authorized this automation's tools moved to another project"
              );
            if (owner.location.workspaceID !== void 0)
              return yield* pauseWith(
                row,
                now,
                "The session that authorized this automation's tools runs in a workspace environment"
              );
            const outcome = yield* run(owner, action, {
              automationID: row.id,
              messageID: ID.make(id),
              state: row.state,
              now,
              runs: row.run_count,
              ...event && { event: input(event) }
            }).pipe(inDirectory(row.directory));
            if (!outcome.ok && outcome.unavailable)
              return yield* settle(row, {
                last_outcome: "skipped",
                last_output: `skipped: ${outcome.error}`,
                retry_at: null,
                ...advance(row, yield* currentTimeMillis, false, event),
                time_updated: now
              });
            if (!outcome.ok) return yield* codeFailed(row, now, outcome, event);
            const values = {
              ...outcome.state !== void 0 && { state: outcome.state },
              failures: 0,
              last_output: outcome.output ?? null
            };
            const send = outcome.send;
            if (!send) return yield* complete(values, outcome.done);
            const sent = yield* promptTarget(row, send.to ?? { session: owner.id }).pipe(
              flatMap(
                (target) => admit(
                  target,
                  send.prompt,
                  {
                    ...values,
                    last_output: handoffOutput(
                      deliverySummary(target, send.to?.subagent),
                      outcome.output
                    )
                  },
                  outcome.done
                )
              ),
              result
            );
            if (isFailure(sent)) {
              const error = sent.failure;
              if (error instanceof InvalidError || error instanceof DirectoryNotFoundError)
                return yield* error;
              return yield* codeFailed(row, now, { ok: false, output: outcome.output, error: error.message }, event);
            }
            return;
          }
          default:
            return absurd();
        }
      },
      (effect, row, now, _event) => effect.pipe(catchTag("Automation.InvalidError", (error) => pauseWith(row, now, error.reason)))
    );
    const runDue = fnUntraced(function* (row, now) {
      const due = row.next_due_at;
      if (due === null) return;
      if (!(yield* lease.claim(now))) return;
      if (expired(row, now) && now - due >= LATE_AFTER) {
        return yield* settle(row, {
          status: "done",
          next_due_at: null,
          last_outcome: "expired",
          retry_at: null,
          time_updated: now
        });
      }
      if (!(yield* settings(row.directory)).enabled) {
        yield* settle(row, { last_outcome: "disabled", retry_at: now + DISABLED_RETRY, time_updated: now });
        return;
      }
      return yield* runAction(row, now);
    });
    const tickAt = fnUntraced(function* (from) {
      const eligible = and(
        eq(AutomationTable.status, "active"),
        lte(AutomationTable.next_due_at, from),
        or(isNull(AutomationTable.retry_at), lte(AutomationTable.retry_at, from))
      );
      const due = yield* db.select({ id: AutomationTable.id }).from(AutomationTable).where(eligible).orderBy(asc(AutomationTable.next_due_at)).all().pipe(orDie);
      yield* forEach(
        due,
        fnUntraced(function* ({ id }) {
          const row = yield* db.select().from(AutomationTable).where(and(eq(AutomationTable.id, id), eligible)).get().pipe(orDie);
          if (!row) return;
          const now = yield* currentTimeMillis;
          yield* runDue(row, now).pipe(
            catchCause((cause) => {
              if (hasInterruptsOnly(cause)) return interrupt;
              const error = squash(cause);
              if (error instanceof DirectoryNotFoundError)
                return pauseWith(row, now, `Directory no longer exists: ${error.directory}`);
              return logWarning("automation failed to run", { automationID: row.id, cause }).pipe(
                andThen(
                  settle(row, {
                    last_outcome: "failed",
                    last_output: error instanceof Error ? error.message : String(error),
                    retry_at: now + FAILED_RETRY,
                    time_updated: now
                  })
                )
              );
            })
          );
        }),
        { discard: true, concurrency: due.length > 1 ? TICK_CONCURRENCY : 1 }
      );
    }, withSpan("Automation.tick"));
    const tick = flatMap(currentTimeMillis, tickAt);
    const nextWake = fnUntraced(function* (from) {
      const row = yield* db.select({ at: min(AutomationTable.next_due_at) }).from(AutomationTable).where(and(eq(AutomationTable.status, "active"), gt(AutomationTable.next_due_at, from))).get().pipe(orDie);
      if (row?.at == null) return MAX_SLEEP;
      return Math.max(0, Math.min(MAX_SLEEP, row.at - (yield* currentTimeMillis)));
    });
    const rewake = db.selectDistinct({ sessionID: SessionInboxTable.session_id }).from(AutomationTable).innerJoin(SessionInboxTable, eq(SessionInboxTable.id, AutomationTable.last_message_id)).all().pipe(
      orDie,
      flatMap((rows) => forEach(rows, (row) => execution.wake(row.sessionID), { discard: true }))
    );
    const hasActiveRows = (timersOnly = false) => db.select({ id: AutomationTable.id }).from(AutomationTable).where(
      and(eq(AutomationTable.status, "active"), timersOnly ? isNotNull(AutomationTable.next_due_at) : void 0)
    ).limit(1).get().pipe(
      orDie,
      map((row) => row !== void 0)
    );
    const ownerID = randomUUID();
    let leadership = "unchecked";
    const lease = yield* make$3({ key: LEADER_KEY, owner: ownerID, ttl: LEADER_TTL });
    const releaseLeader = gen(function* () {
      yield* clear(watches);
      leadership = "follower";
      yield* lease.release;
    });
    const heartbeat = currentTimeMillis.pipe(
      flatMap(lease.claim),
      ignore,
      schedule(spaced(LEADER_TTL / 3))
    );
    const checkWatch = fnUntraced(function* (row, server) {
      const owner = row.session_id === null ? void 0 : yield* existing(row.session_id);
      if (!owner || owner.projectID !== row.project_id || owner.location.directory !== row.directory || owner.location.workspaceID !== void 0)
        return yield* new InvalidError({
          reason: "The session that authorized this watch moved or was deleted"
        });
      const action = "opencode_watch_mcp_event";
      yield* gen(function* () {
        yield* awaitActivation;
        const agents = yield* Service$8;
        const agent = yield* agents.select(owner.agent);
        if (!agent.info || agent.id !== row.event_position?.agent)
          return yield* new InvalidError({
            reason: "The session agent that authorized this watch changed"
          });
        const permission = yield* Service$9;
        yield* permission.assert({
          action,
          resources: [server],
          sessionID: owner.id,
          agent: agent.id
        }).pipe(provideService(Unattended, [{ action, resource: server, effect: "allow" }]));
      }).pipe(inDirectory(row.directory));
    });
    const disableWatch = (row, now) => settle(row, {
      last_outcome: "disabled",
      retry_at: now + DISABLED_RETRY,
      event_position: row.event_position && { ...row.event_position, cursor: null },
      time_updated: now
    });
    const expireWatch = (row, now) => settle(row, {
      status: "done",
      last_outcome: "expired",
      time_updated: now
    });
    const watch = fnUntraced(function* (id, expires) {
      const delivery = yield* make$4(1);
      const expire = gen(function* () {
        yield* expireWatch(yield* find(id), yield* currentTimeMillis);
      });
      const open = gen(function* () {
        const row = yield* find(id);
        const trigger = row.trigger;
        if (row.status !== "active" || trigger.type !== "event") return empty;
        const now = yield* currentTimeMillis;
        if (row.expires_at !== null && now >= row.expires_at) return fromEffectDrain(expireWatch(row, now));
        if (!(yield* settings(row.directory)).enabled) return fromEffectDrain(disableWatch(row, now));
        yield* checkWatch(row, trigger.server);
        const position = row.event_position;
        if (!position)
          return yield* new InvalidError({
            reason: "No authorized event watch"
          });
        const stream = yield* follow(trigger, { cursor: position.cursor ?? null, seen: [] }).pipe(
          inDirectory(row.directory)
        );
        return stream.pipe(
          takeWhileEffect(
            fnUntraced(function* (update) {
              if (update.type === "pending") return true;
              const current = yield* find(id);
              const at = yield* currentTimeMillis;
              if (current.status !== "active" || !(yield* lease.claim(at))) return false;
              if (current.expires_at !== null && at >= current.expires_at) {
                yield* expireWatch(current, at);
                return false;
              }
              if (!(yield* settings(current.directory)).enabled) {
                yield* disableWatch(current, at);
                return false;
              }
              yield* checkWatch(current, trigger.server);
              if (update.type === "position") {
                yield* settle(current, {
                  event_position: { ...position, ...current.event_position, cursor: update.position.cursor }
                });
                return true;
              }
              yield* runAction(current, at, update).pipe(
                catchIf(
                  (error) => !(error instanceof DirectoryNotFoundError),
                  (error) => settle(current, {
                    last_outcome: "failed",
                    last_output: boundedOutput(error.message),
                    retry_at: null,
                    ...advance(current, at, false, update),
                    time_updated: at
                  })
                )
              );
              return (yield* find(id)).status === "active";
            }, delivery.withPermit)
          )
        );
      }).pipe(unwrap, runDrain);
      const run2 = expires === null ? open : raceFirst(
        open,
        gen(function* () {
          yield* sleep(Math.max(0, expires - (yield* currentTimeMillis)));
          yield* delivery.withPermit(expire);
        })
      );
      yield* run2.pipe(
        catchCause(
          (cause) => hasInterruptsOnly(cause) ? interrupt : gen(function* () {
            const reason = squash(cause);
            const row = yield* find(id);
            if (row.status === "active")
              yield* pauseWith(
                row,
                yield* currentTimeMillis,
                (reason instanceof Error ? reason.message : String(reason)).slice(0, 1024)
              );
          })
        ),
        catchTag("Automation.NotFoundError", () => void_)
      );
    });
    const reconcileWatches = fnUntraced(function* (now) {
      const active = yield* db.select().from(AutomationTable).where(
        and(
          eq(AutomationTable.status, "active"),
          isNull(AutomationTable.next_due_at),
          or(isNull(AutomationTable.retry_at), lte(AutomationTable.retry_at, now))
        )
      ).all().pipe(orDie);
      const ids = new Set(active.map((row) => row.id));
      for (const [id] of Array.from(watches)) if (!ids.has(id)) yield* remove(watches, id);
      for (const row of active) {
        if (yield* has(watches, row.id)) {
          const enabled = yield* settings(row.directory).pipe(
            map((config) => config.enabled),
            catchTag("FileSystem.DirectoryNotFoundError", () => succeed$1(true))
          );
          if (enabled) continue;
          yield* remove(watches, row.id);
          yield* disableWatch(row, now);
          continue;
        }
        yield* run$1(watches, row.id, watch(row.id, row.expires_at), { onlyIfMissing: true });
      }
      return active.length;
    });
    const idle = doorbell.await.pipe(timeoutOption(MAX_SLEEP));
    const loop = gen(function* () {
      yield* doorbell.close;
      const active = yield* hasActiveRows();
      if (!active && leadership !== "unchecked") {
        if (leadership === "leader") yield* releaseLeader;
        return yield* idle;
      }
      const now = yield* currentTimeMillis;
      if (!(yield* lease.claim(now))) {
        yield* clear(watches);
        leadership = "follower";
        return yield* idle;
      }
      if (leadership !== "leader") {
        leadership = "leader";
        yield* rewake.pipe(catchCause((cause) => logError("automation rewake failed", { cause })));
      }
      if (!active) {
        yield* releaseLeader;
        return yield* idle;
      }
      if ((yield* reconcileWatches(now)) > 0 && !(yield* hasActiveRows(true))) return yield* idle;
      yield* scoped(
        forkScoped(heartbeat).pipe(
          andThen(
            tickAt(now).pipe(catchCause((cause) => logError("automation tick failed", { cause })))
          )
        )
      );
      if (!(yield* hasActiveRows())) {
        yield* releaseLeader;
        return yield* idle;
      }
      const wait = yield* nextWake(now);
      if (wait > 0) yield* doorbell.await.pipe(timeoutOption(wait));
    });
    const run$2 = forever(loop).pipe(ensuring(releaseLeader));
    const resolveZone = (tz) => {
      if (tz === void 0) return succeed$1(zoneMakeLocal());
      return match(zoneMakeNamed(tz), {
        onNone: () => fail(new InvalidError({ reason: `Unknown time zone: ${tz}` })),
        onSome: succeed$1
      });
    };
    const firstDue = fnUntraced(function* (trigger, action, zone, now) {
      switch (trigger.type) {
        case "event":
          return { trigger, due: null };
        case "at": {
          const at = parseTime(trigger.at, zone, now);
          if (isNone(at)) return yield* new InvalidError({ reason: `Invalid time: ${trigger.at}` });
          if (at.value <= now) return yield* new InvalidError({ reason: `Time is in the past: ${trigger.at}` });
          const stored = RELATIVE.test(trigger.at.trim()) ? { ...trigger, at: new Date(at.value).toISOString() } : trigger;
          return { trigger: stored, due: at.value };
        }
        case "every": {
          const every = yield* duration(trigger.every);
          const code = action.type === "code";
          if (every < (code ? MIN_CODE_INTERVAL : MIN_PROMPT_INTERVAL)) {
            return yield* new InvalidError({
              reason: code ? "every must be at least 15 seconds" : "every must be at least 1 minute"
            });
          }
          return { trigger, due: now + every };
        }
        case "cron": {
          const cron = parse(trigger.cron, zone);
          if (isFailure(cron)) return yield* new InvalidError({ reason: cron.failure.message });
          if (cron.success.seconds.size !== 1)
            return yield* new InvalidError({ reason: "cron must run at most once a minute" });
          const next = nextCron(cron.success, now);
          if (next === void 0) return yield* new InvalidError({ reason: `cron never runs: ${trigger.cron}` });
          return { trigger, due: next };
        }
        default:
          return absurd();
      }
    });
    const resolveAction = fnUntraced(function* (input, owner, trigger, directory, projectID, invocation) {
      const action = input.action;
      switch (action.type) {
        case "prompt": {
          const to = action.to ?? (owner === void 0 ? void 0 : { session: owner.id });
          if (to === void 0)
            return yield* new InvalidError({ reason: "A prompt action needs `to` when there is no session" });
          if (to.session !== void 0 && (yield* sessions.get(to.session)).projectID !== projectID)
            return yield* new InvalidError({ reason: `Session ${to.session} is in another project` });
          if (to.subagent !== void 0) {
            if (owner === void 0)
              return yield* new InvalidError({ reason: "A prompt to a subagent needs a session to be its parent" });
            yield* subagent(owner, to.subagent, invocation);
          }
          return { type: "prompt", prompt: action.prompt, to };
        }
        case "shell": {
          if (!owner) return yield* new InvalidError({ reason: "A shell action needs a session" });
          yield* authorize$1(owner, input.name, trigger, action, invocation).pipe(
            instances.provide(owner),
            mapError((error) => typeof error === "string" ? new InvalidError({ reason: error }) : error)
          );
          return action;
        }
        case "code": {
          if (owner === void 0) return yield* new InvalidError({ reason: "A code action needs a session" });
          const code = { type: "code", code: action.code, args: action.args };
          yield* authorize(owner, input.name, trigger, code, invocation).pipe(
            inDirectory(directory),
            mapError((error) => typeof error === "string" ? new InvalidError({ reason: error }) : error)
          );
          return code;
        }
        default:
          return absurd();
      }
    });
    return Service.of({
      create: fn("Automation.create")(function* (input, invocation) {
        const owner = input.sessionID === void 0 ? void 0 : yield* sessions.get(input.sessionID);
        if (owner?.location.workspaceID !== void 0)
          return yield* new InvalidError({
            reason: "Create an automation from a local session, not one in a workspace environment"
          });
        const directory = owner?.location.directory ?? input.directory ?? os__default.homedir();
        if (!path__default.isAbsolute(directory))
          return yield* new InvalidError({ reason: `Directory must be an absolute path: ${directory}` });
        const missingDirectory = () => fail(new InvalidError({ reason: `Directory does not exist: ${directory}` }));
        const config = yield* settings(directory).pipe(
          catchTag("FileSystem.DirectoryNotFoundError", missingDirectory)
        );
        if (!config.enabled) return yield* new DisabledError();
        if (input.trigger.type === "event") {
          const trigger = input.trigger;
          if (!owner || !invocation)
            return yield* new InvalidError({
              reason: "Create an event automation from a tool call in a local session"
            });
          yield* gen(function* () {
            const agents = yield* Service$8;
            const agent = yield* agents.select(owner.agent);
            if (!matchesAuthor(owner, agent.info, invocation))
              return yield* new InvalidError({
                reason: "Create the watch with the session's current agent"
              });
            const permission = yield* Service$9;
            yield* permission.assert({
              ...invocation,
              action: "opencode_watch_mcp_event",
              resources: [trigger.server],
              metadata: { automation: input.name, trigger }
            });
            yield* check(trigger).pipe(
              mapError((error) => new InvalidError({ reason: error.message }))
            );
          }).pipe(inDirectory(directory), catchTag("FileSystem.DirectoryNotFoundError", missingDirectory));
        }
        const zone = yield* resolveZone(
          (input.trigger.type === "event" ? void 0 : input.trigger.tz) ?? config.timezone
        );
        const now = yield* currentTimeMillis;
        const first = yield* firstDue(input.trigger, input.action, zone, now);
        const expiresAt = input.expires === void 0 ? null : yield* match(parseTime(input.expires, zone, now), {
          onNone: () => fail(new InvalidError({ reason: `Invalid time: ${input.expires}` })),
          onSome: succeed$1
        });
        if (expiresAt !== null && (first.due ?? now) > expiresAt)
          return yield* new InvalidError({
            reason: "The automation expires before it first runs"
          });
        const projectID = owner?.projectID ?? (yield* projects.resolve(AbsolutePath.make(directory))).id;
        const action = yield* resolveAction(input, owner, first.trigger, directory, projectID, invocation).pipe(
          catchTag("FileSystem.DirectoryNotFoundError", missingDirectory)
        );
        const row = yield* db.insert(AutomationTable).values({
          id: ID$1.create(),
          project_id: projectID,
          session_id: owner?.id ?? null,
          directory,
          name: input.name,
          trigger: first.trigger,
          event_position: first.trigger.type === "event" && invocation ? { agent: invocation.agent } : null,
          tz: zoneToString(zone),
          action,
          next_due_at: first.due,
          expires_at: expiresAt,
          time_created: now,
          time_updated: now
        }).returning().get().pipe(orDie);
        yield* doorbell.open;
        return toInfo(row);
      }),
      list: fn("Automation.list")(function* (input) {
        if (input?.sessionID !== void 0) {
          const session = yield* sessions.get(input.sessionID);
          if (!(yield* visible(session.location.directory))) return yield* new DisabledError();
        }
        const directory = input?.directory;
        if (directory !== void 0 && !path__default.isAbsolute(directory))
          return yield* new InvalidError({ reason: `Directory must be an absolute path: ${directory}` });
        if (directory !== void 0 && !(yield* visible(directory))) return yield* new DisabledError();
        const owner = directory === void 0 ? void 0 : (yield* projects.resolve(AbsolutePath.make(directory), { persist: false })).id;
        const rows = yield* db.select().from(AutomationTable).where(
          and(
            input?.sessionID === void 0 ? void 0 : eq(AutomationTable.session_id, input.sessionID),
            input?.projectID === void 0 ? void 0 : eq(AutomationTable.project_id, input.projectID)
          )
        ).orderBy(asc(AutomationTable.time_created), asc(AutomationTable.id)).all().pipe(orDie);
        const matching = rows.filter(
          (row) => directory === void 0 || row.project_id === owner || row.directory === directory
        );
        const shown = new Set(
          yield* filter(new Set(matching.map((row) => row.directory)), (item) => visible(item))
        );
        return matching.filter((row) => shown.has(row.directory)).map(toInfo);
      }),
      get: fn("Automation.get")(function* (id, options) {
        return toInfo(yield* findVisible(id, options?.projectID));
      }),
      pause: fn("Automation.pause")(function* (id) {
        const row = yield* findVisible(id);
        if (row.status !== "active") return toInfo(row);
        yield* db.update(AutomationTable).set({ status: "paused", time_updated: yield* currentTimeMillis }).where(and(eq(AutomationTable.id, id), eq(AutomationTable.status, "active"))).run().pipe(orDie);
        if (row.trigger.type === "event") yield* remove(watches, id);
        return toInfo(yield* find(id));
      }),
      resume: fn("Automation.resume")(function* (id) {
        const row = yield* findVisible(id);
        if (row.status !== "paused") return toInfo(row);
        const now = yield* currentTimeMillis;
        const next = row.next_due_at === null || row.next_due_at > now ? row.next_due_at : following(row, now) ?? row.next_due_at;
        const done = row.trigger.type !== "event" && (next === null || finished(row, next)) || expired(row, now);
        yield* db.update(AutomationTable).set({
          status: done ? "done" : "active",
          next_due_at: done ? null : next,
          failures: 0,
          retry_at: null,
          time_updated: now
        }).where(and(eq(AutomationTable.id, id), eq(AutomationTable.status, "paused"))).run().pipe(orDie);
        yield* doorbell.open;
        return toInfo(yield* find(id));
      }),
      remove: fn("Automation.remove")(function* (id) {
        yield* findVisible(id);
        yield* db.delete(AutomationTable).where(eq(AutomationTable.id, id)).run().pipe(orDie);
        yield* remove(watches, id);
      }),
      enabled: (directory) => settings(directory).pipe(map((value) => value.enabled)),
      tick,
      run: run$2
    });
  })
);
const node = makeGlobalNode({
  service: Service,
  layer,
  deps: [
    node$1,
    FSUtil.node,
    node$2,
    node$3,
    node$4,
    node$5,
    node$6
  ]
});

export { DisabledError, ID$1 as ID, InvalidError, NotFoundError, Service, node };
