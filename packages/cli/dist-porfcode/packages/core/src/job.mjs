import * as Job from "./job.mjs";
import { or, eq } from '../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/conditions.mjs';
import { asc } from '../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/select.mjs';
import { makeGlobalNode } from '../../util/src/effect/app-node.mjs';
import { Event } from '../../schema/src/job.mjs';
import { node as node$2, Service as Service$3 } from './bus.mjs';
import { node as node$1, Service as Service$2 } from './database/database.mjs';
import { read, item } from './job/list.mjs';
import { RecoverySchema } from './job/recovery.mjs';
import { JobTable } from './job/sql.mjs';
import { ID } from '../../schema/src/session-message.mjs';
import '../../schema/src/session.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { Service as Service$1, Reference } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { gen, serviceOption, fnUntraced, forkIn, fn, uninterruptibleMask, exit, flatMap, asVoid, timeoutOption, tap, void as void_$1, raceFirst, map, ensuring, forEach, orDie, withSpan } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Scope, close, fork, addFinalizer } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Scope.mjs';
import { make as make$1, updateAndGet } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Ref.mjs';
import { make as make$2, modifyEffect, get, update, modify, updateEffect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/SynchronizedRef.mjs';
import { getOrUndefined } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { currentTimeMillis } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';
import { isSuccess, isFailure, void as void_ } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Exit.mjs';
import { hasInterruptsOnly, prettyErrors } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';
import { succeed, make as make$3, interrupt, await as _await } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Deferred.mjs';
import { filterMap } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Array.mjs';
import { decodeUnknownResult, Struct, String, optionalKey, Literals } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const BlockingParent = Reference("@opencode/Job/BlockingParent", {
  defaultValue: () => void 0
});
const Background = Struct({
  id: String,
  notificationID: ID,
  recovery: RecoverySchema,
  status: Literals(["running", "completed", "error", "cancelled"]),
  output: optionalKey(String),
  error: optionalKey(String)
});
const decodeBackground = decodeUnknownResult(Background);
class Service extends Service$1()("@opencode/Job") {
}
function snapshot(job) {
  return {
    ...job.info,
    ...job.info.metadata ? { metadata: { ...job.info.metadata } } : {}
  };
}
function ownerSessionID(recovery) {
  return recovery.kind === "subagent" ? recovery.parentSessionID : recovery.sessionID;
}
function recoveryTitle(job, recovery) {
  if (job.info.title !== void 0) return job.info.title;
  if (recovery.kind === "shell") return recovery.command;
  if (recovery.kind === "subagent") return recovery.description;
  if (recovery.kind === "codemode") return "Code Mode script";
  return recovery.path;
}
function matchesSession(job, sessionID) {
  if (job.info.metadata?.sessionID === sessionID) return true;
  if (job.blockingSessions.has(sessionID)) return true;
  if (!job.recovery) return false;
  if (job.recovery.kind === "subagent")
    return job.recovery.parentSessionID === sessionID || job.recovery.childSessionID === sessionID;
  return job.recovery.sessionID === sessionID;
}
function errorText(cause) {
  const render = (error) => {
    const message = error.message || error.name || "Unknown error";
    if (!(error.cause instanceof Error)) return message;
    const detail = render(error.cause);
    return detail === message || detail.startsWith(`${message}
`) ? detail : `${message}
Caused by: ${detail}`;
  };
  return prettyErrors(cause).map(render).join("\n") || "Unknown error";
}
function incrementSession(input, sessionID) {
  return new Map(input).set(sessionID, (input.get(sessionID) ?? 0) + 1);
}
function decrementSession(input, sessionID) {
  const count = input.get(sessionID);
  if (count === void 0) return input;
  const next = new Map(input);
  if (count <= 1) next.delete(sessionID);
  else next.set(sessionID, count - 1);
  return next;
}
const make = gen(function* () {
  const db = (yield* Service$2).db;
  const state = {
    jobs: yield* make$2(/* @__PURE__ */ new Map()),
    generations: yield* make$1(0),
    scope: yield* Scope
  };
  const bus = getOrUndefined(yield* serviceOption(Service$3));
  const updated = (listed2) => bus && listed2 ? bus.publish(Event.Updated, { info: listed2 }).pipe(asVoid) : void_$1;
  const listed = (info, recovery) => recovery ? item(info, recovery) : void 0;
  const consume = (id, generation) => update(state.jobs, (jobs) => {
    const job = jobs.get(id);
    if (!job || job.scope !== generation || job.info.status === "running" || job.consumed) return jobs;
    const next = new Map(jobs);
    next.delete(id);
    next.set(id, { ...job, consumed: true });
    const completed = [...next].filter(([, job2]) => job2.consumed && !job2.info.notificationID);
    for (const [id2] of completed.slice(0, -25)) next.delete(id2);
    return next;
  });
  const upsertBackground = (values) => db.insert(JobTable).values(values).onConflictDoUpdate({
    target: JobTable.notification_id,
    set: {
      status: values.status,
      output: values.output,
      error: values.error,
      recovery: values.recovery,
      time_updated: values.time_updated
    }
  }).run().pipe(orDie);
  const persistBackground = fnUntraced(function* (job) {
    if (!job.recovery || !job.info.notificationID) return;
    const now = yield* currentTimeMillis;
    yield* upsertBackground({
      notification_id: job.info.notificationID,
      id: job.info.id,
      session_id: ownerSessionID(job.recovery),
      child_session_id: job.recovery.kind === "subagent" ? job.recovery.childSessionID : null,
      kind: job.recovery.kind,
      title: recoveryTitle(job, job.recovery),
      status: job.info.status,
      output: job.info.output ?? null,
      error: job.info.error ?? null,
      recovery: job.recovery,
      time_created: job.info.started_at,
      time_updated: now
    });
  });
  const settle = fnUntraced(function* (id, active, exit) {
    const completed_at = yield* currentTimeMillis;
    const status = isSuccess(exit) ? "completed" : hasInterruptsOnly(exit.cause) ? "cancelled" : "error";
    const output = isSuccess(exit) ? exit.value : void 0;
    const error = isFailure(exit) ? errorText(exit.cause) : void 0;
    const terminal = (job) => ({
      ...job,
      blockingSessions: /* @__PURE__ */ new Map(),
      info: {
        ...job.info,
        status,
        completed_at,
        ...output !== void 0 ? { output } : {},
        ...error !== void 0 ? { error } : {}
      }
    });
    const result = yield* modifyEffect(
      state.jobs,
      fnUntraced(function* (jobs) {
        const job = jobs.get(id);
        if (status === "cancelled" && active.scope.state._tag === "Closed") return [{}, jobs];
        if (!job || job.scope !== active.scope) {
          return [{ info: snapshot(terminal(active)), done: active.done, scope: active.scope }, jobs];
        }
        if (job.info.status !== "running") return [{ info: snapshot(job) }, jobs];
        const next = terminal(job);
        if (job.consumed) {
          const remaining = new Map(jobs);
          remaining.delete(id);
          return [{ info: snapshot(next), done: job.done, scope: job.scope }, remaining];
        }
        if (status !== "cancelled" && !job.settling && !job.consumed) yield* persistBackground(next);
        return [{ info: snapshot(next), done: job.done, scope: job.scope }, new Map(jobs).set(id, next)];
      })
    );
    if (result.info && result.done) yield* succeed(result.done, result.info);
    if (result.done && result.info) yield* updated(listed(result.info, active.recovery));
    if (result.scope) {
      yield* close(result.scope, void_).pipe(forkIn(state.scope, { startImmediately: true }));
    }
    return result.info;
  });
  const get$1 = fn("Job.get")(function* (id) {
    const job = (yield* get(state.jobs)).get(id);
    if (!job) return void 0;
    return snapshot(job);
  });
  const start = fnUntraced(function* (input) {
    return yield* uninterruptibleMask(
      (restore) => gen(function* () {
        const started_at = yield* currentTimeMillis;
        const done = yield* make$3();
        const backgrounded = yield* make$3();
        const result = yield* modifyEffect(
          state.jobs,
          fnUntraced(function* (jobs) {
            const existing = jobs.get(input.id);
            if (existing?.info.status === "running" && !existing.settling) {
              return [{ info: snapshot(existing) }, jobs];
            }
            const scope = yield* fork(state.scope, "parallel");
            yield* addFinalizer(scope, interrupt(done));
            const notificationID = input.notificationID ?? (input.background && input.recovery ? ID.create() : void 0);
            const job = {
              info: {
                id: input.id,
                type: input.type,
                title: input.title,
                status: "running",
                started_at,
                metadata: input.metadata,
                ...notificationID ? { notificationID } : {}
              },
              done,
              backgrounded,
              scope,
              generation: yield* updateAndGet(state.generations, (generation) => generation + 1),
              blockingSessions: /* @__PURE__ */ new Map(),
              isBackgrounded: input.background === true,
              settling: false,
              consumed: false,
              reported: false,
              cancelledByCaller: false,
              recovery: input.recovery,
              cancel: input.cancel
            };
            if (job.isBackgrounded) yield* persistBackground(job);
            return [{ info: snapshot(job), job }, new Map(jobs).set(input.id, job)];
          })
        );
        if ("job" in result && result.job.isBackgrounded) yield* updated(listed(result.info, result.job.recovery));
        if ("job" in result)
          yield* restore(input.run).pipe(
            exit,
            flatMap((exit) => settle(input.id, result.job, exit)),
            asVoid,
            forkIn(result.job.scope, { startImmediately: true })
          );
        return result.info;
      })
    );
  });
  const wait = fn("Job.wait")(function* (input) {
    const job = (yield* get(state.jobs)).get(input.id);
    if (!job) return { timedOut: false };
    return yield* gen(function* () {
      if (job.info.status !== "running") return { info: snapshot(job), timedOut: false };
      if (input.timeout === void 0) return { info: yield* _await(job.done), timedOut: false };
      if (input.timeout <= 0) return { info: snapshot(job), timedOut: true };
      const info = yield* _await(job.done).pipe(timeoutOption(input.timeout));
      if (info._tag === "Some") return { info: info.value, timedOut: false };
      return { info: snapshot(job), timedOut: true };
    }).pipe(
      // Recoverable wait -> background is a supported handoff, even after failure.
      tap(
        (result) => result.info?.status === "running" || job.recovery ? void_$1 : consume(input.id, job.scope)
      )
    );
  });
  const removeBlock = fnUntraced(function* (input) {
    yield* update(state.jobs, (jobs) => {
      const job = jobs.get(input.id);
      if (!job || job.info.status !== "running" || job.isBackgrounded) return jobs;
      return new Map(jobs).set(input.id, {
        ...job,
        blockingSessions: decrementSession(job.blockingSessions, input.sessionID)
      });
    });
  });
  const block = fnUntraced(function* (input) {
    const parent = yield* BlockingParent;
    const tracksSession = parent === void 0 || parent === input.id;
    const result = yield* modify(state.jobs, (jobs) => {
      const job = jobs.get(input.id);
      if (!job) return [{ type: "missing" }, jobs];
      if (job.info.status !== "running") return [{ type: "finished", info: snapshot(job), generation: job.scope }, jobs];
      if (job.isBackgrounded) return [{ type: "backgrounded", info: snapshot(job) }, jobs];
      return [
        { type: "wait", wait: { done: job.done, backgrounded: job.backgrounded, generation: job.scope } },
        tracksSession ? new Map(jobs).set(input.id, {
          ...job,
          blockingSessions: incrementSession(job.blockingSessions, input.sessionID)
        }) : jobs
      ];
    });
    if (result.type === "missing") return void 0;
    if (result.type === "finished") {
      yield* consume(input.id, result.generation);
      return { type: "finished", info: result.info };
    }
    if (result.type === "backgrounded") return { type: "backgrounded", info: result.info };
    return yield* raceFirst(
      _await(result.wait.done).pipe(map((info) => ({ type: "finished", info }))),
      _await(result.wait.backgrounded).pipe(map((info) => ({ type: "backgrounded", info })))
    ).pipe(
      tap((outcome) => outcome.type === "finished" ? consume(input.id, result.wait.generation) : void_$1),
      ensuring(tracksSession ? removeBlock(input) : void_$1)
    );
  });
  const markBackground = fnUntraced(function* (job) {
    const next = {
      ...job,
      isBackgrounded: true,
      blockingSessions: /* @__PURE__ */ new Map(),
      info: {
        ...job.info,
        ...job.recovery ? { notificationID: job.info.notificationID ?? ID.create() } : {}
      }
    };
    yield* persistBackground(next);
    return next;
  });
  const background = fn("Job.background")(function* (id) {
    let moved;
    const result = yield* modifyEffect(
      state.jobs,
      fnUntraced(function* (jobs) {
        const job = jobs.get(id);
        if (!job || job.info.status !== "running" && !job.recovery) return [{}, jobs];
        if (job.isBackgrounded) return [{ info: snapshot(job) }, jobs];
        const next = yield* markBackground(job);
        moved = listed(next.info, next.recovery);
        return [{ info: snapshot(next), backgrounded: job.backgrounded }, new Map(jobs).set(id, next)];
      })
    );
    if (result.info && result.backgrounded) yield* succeed(result.backgrounded, result.info);
    yield* updated(moved);
    return result.info;
  });
  const backgroundAll = fn("Job.backgroundAll")(function* (input) {
    const moved = [];
    const result = yield* modifyEffect(
      state.jobs,
      fnUntraced(function* (jobs) {
        const results = [];
        const next = new Map(jobs);
        for (const [id, job] of jobs) {
          if (job.info.status !== "running") continue;
          if (job.isBackgrounded) continue;
          if (input.type !== void 0 && job.info.type !== input.type) continue;
          if (!job.blockingSessions.has(input.sessionID)) continue;
          const updated2 = yield* markBackground(job);
          results.push({ info: snapshot(updated2), backgrounded: job.backgrounded });
          moved.push(listed(updated2.info, updated2.recovery));
          next.set(id, updated2);
        }
        return [results, next];
      })
    );
    yield* forEach(result, (item) => succeed(item.backgrounded, item.info), { discard: true });
    yield* forEach(moved, updated, { discard: true });
    return result.map((item) => item.info);
  });
  const cancelInternal = fnUntraced(function* (id, persist = true) {
    const completed_at = yield* currentTimeMillis;
    const result = yield* modifyEffect(
      state.jobs,
      fnUntraced(function* (jobs) {
        const job = jobs.get(id);
        if (!job) return [{}, jobs];
        if (job.info.status !== "running") return [{ info: snapshot(job), generation: job.scope }, jobs];
        const next = {
          ...job,
          blockingSessions: /* @__PURE__ */ new Map(),
          cancelledByCaller: persist,
          info: {
            ...job.info,
            status: "cancelled",
            completed_at
          }
        };
        if (persist && !job.settling) yield* persistBackground(next);
        return [
          {
            info: snapshot(next),
            done: job.done,
            scope: job.scope,
            generation: job.scope,
            cancel: job.cancel,
            listed: listed(next.info, job.recovery)
          },
          new Map(jobs).set(id, next)
        ];
      })
    );
    if (result.cancel) yield* result.cancel;
    if (result.info && result.done) yield* succeed(result.done, result.info);
    if (result.done) yield* updated(result.listed);
    if (result.scope) yield* close(result.scope, void_);
    if (result.generation) yield* consume(id, result.generation);
    return result.info;
  });
  const cancel = fn("Job.cancel")((id) => cancelInternal(id, true));
  const cancelSession = fn("Job.cancelSession")(function* (sessionID) {
    const ids = [...(yield* get(state.jobs)).values()].filter((job) => job.info.status === "running" && matchesSession(job, sessionID)).map((job) => job.info.id);
    const cancelled = yield* forEach(ids, (id) => cancelInternal(id, false));
    yield* db.delete(JobTable).where(or(eq(JobTable.session_id, sessionID), eq(JobTable.child_session_id, sessionID))).run().pipe(orDie);
    yield* update(state.jobs, (jobs) => {
      const next = new Map(jobs);
      for (const [id, job] of jobs) {
        if (matchesSession(job, sessionID)) next.delete(id);
      }
      return next;
    });
    return cancelled.filter((info) => info !== void 0);
  });
  const pendingBackground = gen(function* () {
    const rows = yield* db.select().from(JobTable).orderBy(asc(JobTable.time_created), asc(JobTable.notification_id)).all().pipe(orDie);
    return filterMap(
      rows,
      (row) => decodeBackground({
        id: row.id,
        notificationID: row.notification_id,
        recovery: row.recovery,
        status: row.status,
        ...row.output !== null ? { output: row.output } : {},
        ...row.error !== null ? { error: row.error } : {}
      })
    );
  }).pipe(withSpan("Job.pendingBackground"));
  const runningBackground = get(state.jobs).pipe(
    map(
      (jobs) => [...jobs.values()].flatMap(
        (job) => job.isBackgrounded && job.info.status === "running" && !job.settling && !job.consumed && job.recovery ? [job.recovery] : []
      )
    ),
    withSpan("Job.runningBackground")
  );
  const completeBackground = fn("Job.completeBackground")(
    (notificationID) => updateEffect(
      state.jobs,
      (jobs) => gen(function* () {
        yield* db.delete(JobTable).where(eq(JobTable.notification_id, notificationID)).run().pipe(orDie);
        const entry = [...jobs].find(([, job]) => job.info.notificationID === notificationID);
        if (!entry) return jobs;
        if (entry[1].info.status === "running") return new Map(jobs).set(entry[0], { ...entry[1], consumed: true });
        const next = new Map(jobs);
        next.delete(entry[0]);
        return next;
      })
    )
  );
  const currentGeneration = fn("Job.currentGeneration")(function* (id) {
    const job = (yield* get(state.jobs)).get(id);
    if (!job) return void 0;
    return { generation: job.generation, running: job.info.status === "running" && !job.settling };
  });
  const isCancelled = fn("Job.isCancelled")(function* (id) {
    return (yield* get(state.jobs)).get(id)?.cancelledByCaller === true;
  });
  const prepareSubagentReport = fn("Job.prepareSubagentReport")(
    function* (id, boundGeneration) {
      return yield* modify(state.jobs, (jobs) => {
        const job = jobs.get(id);
        if (!job?.isBackgrounded || job.reported || !job.info.notificationID || job.recovery?.kind !== "subagent") {
          return [{ mode: "none" }, jobs];
        }
        const live = job.info.status === "running" && !job.settling;
        const cancelled = job.info.status === "cancelled" && (boundGeneration === void 0 || job.generation === boundGeneration);
        if (!live && !cancelled) return [{ mode: "none" }, jobs];
        const updated2 = {
          ...job,
          reported: true,
          ...job.info.status === "running" ? { settling: true } : {}
        };
        const next = new Map(jobs).set(id, updated2);
        return [
          {
            mode: "background",
            notificationID: job.info.notificationID,
            recovery: job.recovery,
            startedAt: job.info.started_at
          },
          next
        ];
      });
    }
  );
  const recordSubagentReport = fn("Job.recordSubagentReport")(
    function* (report) {
      const now = yield* currentTimeMillis;
      yield* upsertBackground({
        notification_id: report.notificationID,
        id: report.recovery.childSessionID,
        session_id: report.recovery.parentSessionID,
        child_session_id: report.recovery.childSessionID,
        kind: "subagent",
        title: report.recovery.description,
        status: report.status,
        output: report.output ?? null,
        error: report.error ?? null,
        recovery: report.recovery,
        time_created: report.startedAt ?? now,
        time_updated: now
      });
    }
  );
  const deleteBackgroundRow = fn("Job.deleteBackgroundRow")(
    (notificationID) => db.delete(JobTable).where(eq(JobTable.notification_id, notificationID)).run().pipe(orDie, asVoid)
  );
  return Service.of({
    get: get$1,
    start,
    wait,
    block,
    background,
    backgroundAll,
    cancel,
    cancelSession,
    pendingBackground,
    runningBackground,
    backgroundJobs: read(db, state.jobs),
    completeBackground,
    isCancelled,
    currentGeneration,
    prepareSubagentReport,
    recordSubagentReport,
    deleteBackgroundRow
  });
});
const layer = effect(Service, make);
const node = makeGlobalNode({ service: Service, layer, deps: [node$1, node$2] });

export { BlockingParent, Service, make, node };
