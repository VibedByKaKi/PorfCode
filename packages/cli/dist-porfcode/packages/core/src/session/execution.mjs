import * as SessionExecution from "./execution.mjs";
import { node as node$3, Service as Service$3 } from '../bus.mjs';
import { make, Current } from '../codemode/job.mjs';
import { node as node$4, Service as Service$6 } from '../database/database.mjs';
import { node as node$5, Service as Service$4 } from '../job.mjs';
import { node as node$2, Service as Service$2 } from '../instance/service.mjs';
import { makeGlobalNode } from '../../../util/src/effect/app-node.mjs';
import { Execution } from '../../../schema/src/session-event.mjs';
import { node as node$6, Service as Service$5, boundary } from './inbox.mjs';
import { make as make$2 } from './execution/subagent-report.mjs';
import { make as make$3 } from './run-coordinator.mjs';
import { Service as Service$7, DrainResult } from './runner/index.mjs';
import '../../../schema/src/session.mjs';
import { node as node$1, Service as Service$1 } from './store.mjs';
import { make as make$1 } from './synthetic.mjs';
import { toSessionError } from './to-session-error.mjs';
import { effect, succeed as succeed$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, scope, fnUntraced, die, provideServiceEffect, tapCause, void as void_, logError, annotateLogs, suspend, succeed, ignoreCause, asVoid } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { hasInterruptsOnly, hasInterrupts, squash } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';
import { Service as Service$8 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { isSuccess } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Exit.mjs';

class Service extends Service$8()("@opencode/SessionExecution") {
}
function terminal(exit, reason) {
  if (isSuccess(exit)) return { type: "succeeded" };
  if (hasInterrupts(exit.cause)) return { type: "interrupted", reason: reason ?? "shutdown" };
  return { type: "failed", error: toSessionError(squash(exit.cause)) };
}
const layer = effect(
  Service,
  gen(function* () {
    const store = yield* Service$1;
    const instances = yield* Service$2;
    const bus = yield* Service$3;
    const jobs = yield* Service$4;
    const inbox = yield* Service$5;
    const scope$1 = yield* scope;
    const db = (yield* Service$6).db;
    const reportLifecycle = (sessionID, effect) => effect.pipe(
      tapCause(
        (cause) => hasInterruptsOnly(cause) ? void_ : logError("Failed to publish Session execution lifecycle", cause).pipe(
          annotateLogs({ sessionID })
        )
      ),
      asVoid
    );
    const claimOnCommit = (sessionID) => ({
      commit: () => store.claim(sessionID)
    });
    const holder = {};
    const wake = (sessionID) => suspend(() => holder.coordinator ? holder.coordinator.wake(sessionID) : void_);
    const background = make(jobs, make$1(store, inbox, wake), scope$1);
    const subagentReport = make$2({
      store,
      jobs,
      inbox,
      wake,
      draining: suspend(
        () => holder.coordinator ? holder.coordinator.draining : succeed(/* @__PURE__ */ new Set())
      )
    });
    let interruption = () => void 0;
    const drain = fnUntraced(function* (sessionID, at, promotable) {
      const session = yield* store.get(sessionID);
      if (!session) return yield* die(new Error(`Session not found: ${sessionID}`));
      const result = yield* Service$7.use(
        (runner) => runner.drain({
          sessionID,
          at,
          promotable,
          interruption: () => interruption(sessionID)
        })
      ).pipe(
        provideServiceEffect(Current, background),
        instances.provide(session),
        tapCause(
          (cause) => hasInterruptsOnly(cause) ? void_ : logError("Failed to drain Session", cause).pipe(annotateLogs({ sessionID }))
        )
      );
      return yield* DrainResult.$match(result, {
        Complete: () => void_,
        Moved: (result2) => drain(sessionID, result2.at, promotable),
        Reloaded: (result2) => drain(sessionID, result2.at, promotable)
      });
    });
    const coordinator = yield* make$3({
      started: (sessionID) => reportLifecycle(
        sessionID,
        gen(function* () {
          const before = yield* jobs.currentGeneration(sessionID);
          const event = yield* bus.publish(Execution.Started, { sessionID }, claimOnCommit(sessionID));
          const bound = before?.running ? before : yield* jobs.currentGeneration(sessionID);
          subagentReport.started(sessionID, {
            startedSeq: event.durable.seq,
            boundGeneration: bound?.running ? bound.generation : void 0
          });
        })
      ),
      drain: (sessionID, force, promotable) => drain(sessionID, { _tag: "Fresh", forced: force }, promotable),
      // One terminal observation per busy period, covering every coalesced drain.
      settled: (sessionID, exit, reason) => reportLifecycle(
        sessionID,
        gen(function* () {
          const outcome = terminal(exit, reason);
          if (outcome.type === "interrupted" && outcome.reason === "shutdown") {
            subagentReport.clear(sessionID);
            yield* bus.publish(Execution.Interrupted, { sessionID, reason: "shutdown" });
            return;
          }
          const settlement = yield* subagentReport.prepare(sessionID, outcome);
          if (outcome.type === "interrupted") yield* jobs.cancel(sessionID);
          yield* publishTerminal(bus, sessionID, outcome, settlement.commit);
          yield* settlement.deliver.pipe(
            ignoreCause({ log: "Error", message: "Subagent report delivery failed" })
          );
        })
      )
    });
    holder.coordinator = coordinator;
    interruption = coordinator.interruption;
    return Service.of({
      active: coordinator.active,
      isActive: coordinator.isActive,
      interrupt: (sessionID, options) => gen(function* () {
        const interrupted = yield* coordinator.interrupt(sessionID, "user");
        if (!options?.resume) return interrupted;
        const next = yield* boundary(db, sessionID, "control");
        if (next._tag === "Control" || next._tag === "Promote") yield* coordinator.wake(sessionID, "steer");
        return interrupted;
      }),
      resume: coordinator.run,
      wake: coordinator.wake,
      awaitIdle: coordinator.awaitIdle
    });
  })
);
function publishTerminal(bus, sessionID, outcome, commit) {
  if (outcome.type === "succeeded") return bus.publish(Execution.Succeeded, { sessionID }, { commit });
  if (outcome.type === "interrupted") {
    return bus.publish(Execution.Interrupted, { sessionID, reason: outcome.reason }, { commit });
  }
  return bus.publish(Execution.Failed, { sessionID, error: outcome.error }, { commit });
}
const node = makeGlobalNode({
  service: Service,
  layer,
  deps: [node$1, node$2, node$3, node$4, node$5, node$6]
});
succeed$1(
  Service,
  Service.of({
    active: succeed(/* @__PURE__ */ new Set()),
    isActive: () => succeed(false),
    resume: () => void_,
    wake: () => void_,
    interrupt: () => succeed(false),
    awaitIdle: () => void_
  })
);

export { Service, layer, node, terminal };
