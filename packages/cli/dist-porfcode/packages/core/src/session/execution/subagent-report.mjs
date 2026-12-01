import * as SubagentReport from "./subagent-report.mjs";
import { isRunSession } from '../../../../schema/src/automation.mjs';
import { sessionMarker } from '../../codemode/agents.mjs';
import { outstanding } from '../background.mjs';
import '../inbox.mjs';
import { ID } from '../../../../schema/src/session-message.mjs';
import { text, NO_TEXT, deliver } from '../subagent-completion.mjs';
import { fnUntraced, result, as, catchTag, logWarning, catchDefect, flatMap, die, void as void_, gen, uninterruptible, suspend } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { isFailure } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Result.mjs';
import { SyntheticPayload } from '../../../../schema/src/session-inbox.mjs';

const make = (deps) => {
  const periods = /* @__PURE__ */ new Map();
  const started = (sessionID, period) => {
    periods.set(sessionID, period);
  };
  const clear = (sessionID) => {
    periods.delete(sessionID);
  };
  const resolveBody = fnUntraced(function* (sessionID, outcome, startedSeq, mode) {
    if (outcome.type === "failed") return { status: "error", body: outcome.error.message };
    if (outcome.type === "interrupted") return { status: "cancelled", body: "Subagent cancelled" };
    const assistant = yield* deps.store.lastAssistantAfter({ sessionID, afterSeq: startedSeq }).pipe(result);
    if (isFailure(assistant)) return { status: "error", body: assistant.failure.message };
    if (assistant.success !== void 0) {
      return { status: "completed", body: text(assistant.success) };
    }
    if (mode === "background") return { status: "completed", body: NO_TEXT };
    return void 0;
  });
  const deliverReport = fnUntraced(function* (report) {
    const parentID = report.recovery.parentSessionID;
    if (!(yield* deps.store.get(parentID))) {
      yield* deps.jobs.completeBackground(report.notificationID);
      return;
    }
    const delivered = yield* deliver(
      {
        synthetic: (notice) => deps.inbox.admit({
          id: notice.id ?? report.notificationID,
          sessionID: notice.sessionID,
          item: {
            type: "synthetic",
            payload: SyntheticPayload.make({
              text: notice.text,
              description: notice.description,
              metadata: notice.metadata
            }),
            delivery: "steer"
          }
        })
      },
      deps.jobs,
      report
    ).pipe(
      as(true),
      // Retain the outbox row: the conflict proves the notification ID is already
      // owned elsewhere, so deleting it would lose the report without admitting anything.
      catchTag(
        "SessionInbox.LifecycleConflict",
        (conflict) => logWarning("Subagent report notification ID conflicted in parent inbox", {
          childSessionID: report.recovery.childSessionID,
          parentSessionID: parentID,
          notificationID: report.notificationID,
          conflict
        }).pipe(as(false))
      ),
      // The parent may be deleted in the microsecond after the read above, which surfaces as a
      // foreign-key defect from admission. Treat a missing parent as acknowledged work.
      catchDefect(
        (defect) => deps.store.get(parentID).pipe(
          flatMap(
            (parent2) => parent2 === void 0 ? deps.jobs.completeBackground(report.notificationID).pipe(as(false)) : die(defect)
          )
        )
      )
    );
    if (!delivered) return;
    const parent = yield* deps.store.get(parentID);
    if (parent && !parent.revert) yield* deps.wake(parentID);
  });
  const prepare = fnUntraced(function* (sessionID, outcome) {
    const period = periods.get(sessionID);
    periods.delete(sessionID);
    const jobState = yield* deps.jobs.prepareSubagentReport(sessionID, period?.boundGeneration);
    const initial = yield* deps.store.get(sessionID);
    if ((!initial?.parentID || isRunSession(sessionID) || sessionMarker(sessionID, initial.metadata) !== void 0) && jobState.mode === "none") {
      return {
        commit: () => deps.store.release(sessionID),
        deliver: void_
      };
    }
    const running = initial?.parentID ? yield* outstanding(deps.jobs, deps.store, sessionID, yield* deps.draining) : [];
    const box = { postCommit: { type: "none" } };
    const commit = () => gen(function* () {
      box.postCommit = { type: "none" };
      yield* deps.store.release(sessionID);
      const child = yield* deps.store.get(sessionID);
      const parent = child?.parentID ? yield* deps.store.get(child.parentID) : void 0;
      if (!child?.parentID || !parent) {
        if (jobState.mode === "background") {
          yield* deps.jobs.deleteBackgroundRow(jobState.notificationID);
          box.postCommit = { type: "cleanup", notificationID: jobState.notificationID };
        }
        return;
      }
      const resolved = yield* resolveBody(sessionID, outcome, period?.startedSeq, jobState.mode);
      if (!resolved) return;
      const recovery = jobState.mode === "background" ? jobState.recovery : {
        kind: "subagent",
        parentSessionID: child.parentID,
        childSessionID: child.id,
        agent: child.agent ?? "subagent",
        description: child.title ?? "Subagent"
      };
      const report = {
        notificationID: jobState.mode === "background" ? jobState.notificationID : ID.create(),
        recovery: { ...recovery, outstanding: running },
        status: resolved.status,
        ...resolved.status === "completed" ? { output: resolved.body } : { error: resolved.body },
        ...jobState.mode === "background" ? { startedAt: jobState.startedAt } : {}
      };
      yield* deps.jobs.recordSubagentReport(report);
      box.postCommit = { type: "deliver", report };
    });
    const deliver = uninterruptible(
      suspend(() => {
        const current = box.postCommit;
        if (current.type === "none") return void_;
        if (current.type === "cleanup") return deps.jobs.completeBackground(current.notificationID);
        return deliverReport(current.report);
      })
    );
    return { commit, deliver };
  });
  return { started, clear, prepare };
};

export { make };
