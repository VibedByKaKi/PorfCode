import * as JobList from "./list.mjs";
import '../../../schema/src/job.mjs';
import { asc } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/select.mjs';
import { RecoverySchema } from './recovery.mjs';
import { JobTable } from './sql.mjs';
import { decodeUnknownOption } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { gen, all, orDie, withSpan } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { get } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/SynchronizedRef.mjs';

function toItem(input) {
  const title = input.title ?? void 0;
  const time = {
    started: input.started,
    ...input.completed !== void 0 ? { completed: input.completed } : {}
  };
  const recovery = input.recovery;
  if (recovery.kind === "codemode")
    return {
      kind: "codemode",
      id: input.id,
      sessionID: recovery.sessionID,
      status: input.status,
      time,
      ...title !== void 0 ? { title } : {}
    };
  if (recovery.kind === "shell") {
    return {
      kind: "shell",
      id: input.id,
      sessionID: recovery.sessionID,
      status: input.status,
      ...title !== void 0 ? { title } : {},
      time,
      shellID: recovery.shellID,
      command: recovery.command
    };
  }
  if (recovery.kind === "subagent") {
    return {
      kind: "subagent",
      id: input.id,
      sessionID: recovery.parentSessionID,
      status: input.status,
      ...title !== void 0 ? { title } : {},
      time,
      childSessionID: recovery.childSessionID,
      agent: recovery.agent,
      description: recovery.description
    };
  }
  if (recovery.kind === "video")
    return {
      kind: "video",
      id: input.id,
      sessionID: recovery.sessionID,
      status: input.status,
      ...title !== void 0 ? { title } : {},
      time,
      path: recovery.path
    };
  return {
    kind: "image",
    id: input.id,
    sessionID: recovery.sessionID,
    status: input.status,
    ...title !== void 0 ? { title } : {},
    time,
    path: recovery.path,
    model: recovery.model
  };
}
function item(info, recovery) {
  return toItem({
    id: info.id,
    status: info.status,
    title: info.title,
    started: info.started_at,
    completed: info.completed_at,
    recovery
  });
}
function read(db, jobs) {
  const decodeRecovery = decodeUnknownOption(RecoverySchema);
  return gen(function* () {
    const [rows, active] = yield* all([
      db.select().from(JobTable).orderBy(asc(JobTable.time_created), asc(JobTable.notification_id)).all().pipe(orDie),
      get(jobs)
    ]);
    const seen = /* @__PURE__ */ new Set();
    const items = [];
    for (const row of rows) {
      const recovery = decodeRecovery(row.recovery);
      if (recovery._tag === "None") continue;
      seen.add(row.notification_id);
      const live = active.get(row.id);
      const sameGeneration = live?.info.notificationID === row.notification_id;
      const status = sameGeneration ? live.info.status : row.status;
      const completed = sameGeneration ? live.info.completed_at : row.status !== "running" ? row.time_updated : void 0;
      items.push(
        toItem({
          id: row.id,
          status,
          title: sameGeneration && live.info.title !== void 0 ? live.info.title : row.title,
          started: row.time_created,
          completed,
          recovery: recovery.value
        })
      );
    }
    for (const live of active.values()) {
      if (live.consumed || live.settling) continue;
      if (!live.isBackgrounded || !live.recovery) continue;
      if (live.info.notificationID && seen.has(live.info.notificationID)) continue;
      items.push(
        toItem({
          id: live.info.id,
          status: live.info.status,
          title: live.info.title,
          started: live.info.started_at,
          completed: live.info.completed_at,
          recovery: live.recovery
        })
      );
    }
    return items;
  }).pipe(withSpan("Job.backgroundJobs"));
}

export { item, read };
