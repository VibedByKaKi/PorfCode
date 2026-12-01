import * as SessionRunCoordinator from "./run-coordinator.mjs";
import { gen, sync, suspend, ignoreCause, andThen, void as void_, yieldNow, uninterruptible, onExit, exit, asVoid } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { makeRuntime } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/FiberSet.mjs';
import { await as _await, makeUnsafe, doneUnsafe } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Deferred.mjs';
import { interrupt } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Fiber.mjs';

const make = (options) => gen(function* () {
  const executions = /* @__PURE__ */ new Map();
  const fork = yield* makeRuntime();
  const loop = (key, execution, force) => suspend(() => options.drain(key, force, execution.scope)).pipe(
    andThen(
      suspend(() => {
        if (execution.stopping || execution.pendingWake === void 0) return void_;
        execution.scope = execution.pendingWake;
        execution.pendingWake = void 0;
        return yieldNow.pipe(andThen(loop(key, execution, false)));
      })
    )
  );
  const start = (key, force, scope) => {
    const execution = {
      done: makeUnsafe(),
      scope,
      stopping: false
    };
    executions.set(key, execution);
    execution.owner = fork(
      yieldNow.pipe(
        andThen(uninterruptible(options.started?.(key) ?? void_)),
        andThen(loop(key, execution, force)),
        onExit(
          (exit) => sync(() => {
            execution.owner = void 0;
          }).pipe(andThen(options.settled?.(key, exit, execution.interruptionReason) ?? void_))
        ),
        onExit((exit) => sync(() => settle(key, execution, exit))),
        exit,
        asVoid
      )
    );
    return execution;
  };
  const settle = (key, execution, exit) => {
    if (execution.pendingWake) start(key, false, execution.pendingWake);
    else executions.delete(key);
    doneUnsafe(execution.done, exit);
  };
  const isActive = (key) => sync(() => executions.has(key));
  const run = (key) => suspend(() => {
    const execution = executions.get(key);
    if (execution !== void 0) {
      if (execution.stopping)
        return _await(execution.done).pipe(ignoreCause, andThen(run(key)));
      return _await(execution.done);
    }
    return _await(start(key, true, "input").done);
  });
  const wake = (key, scope = "input") => sync(() => {
    const execution = executions.get(key);
    if (execution !== void 0) {
      execution.pendingWake = execution.pendingWake === "input" ? "input" : scope;
      return;
    }
    start(key, false, scope);
  });
  const interrupt$1 = (key, reason) => sync(() => {
    const execution = executions.get(key);
    if (execution === void 0 || execution.stopping) return false;
    if (execution.owner === void 0) {
      execution.pendingWake = void 0;
      return false;
    }
    execution.stopping = true;
    execution.pendingWake = void 0;
    execution.interruptionReason = reason;
    fork(interrupt(execution.owner));
    return true;
  });
  const awaitIdle = (key) => suspend(() => {
    const execution = executions.get(key);
    if (execution === void 0) return void_;
    return _await(execution.done).pipe(ignoreCause, andThen(awaitIdle(key)));
  });
  const interruption = (key) => executions.get(key)?.interruptionReason;
  const draining = sync(
    () => new Set(
      [...executions.entries()].flatMap(
        ([key, execution]) => execution.owner !== void 0 && !execution.stopping ? [key] : []
      )
    )
  );
  return {
    active: sync(() => new Set(executions.keys())),
    draining,
    isActive,
    run,
    wake,
    interrupt: interrupt$1,
    interruption,
    awaitIdle
  };
});

export { make };
