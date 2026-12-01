import * as ACPTurn from "./turn.mjs";
import { total } from '../../../schema/src/token-usage.mjs';
import { findModel } from './catalog.mjs';
import { UpdateMethod } from './child.mjs';
import { classify, decodeSessionID } from './client.mjs';
import { currentModel } from './config-option.mjs';
import { Responded } from './connection.mjs';
import { requestedSchema, cancelUnshown, ask, respond } from './elicitation.mjs';
import { ServiceFailureError, ServerUnavailableError } from './error.mjs';
import { ask as ask$1, withCompletedDiffs, respond as respond$1 } from './permission.mjs';
import { prepare } from './prompt.mjs';
import { initial, fold, pending, abandon, failure, response, projectChild } from './translate.mjs';
import { fnUntraced, scope, flatten, catchCause, void as void_, logWarning, forever, forkIn, asVoid, forEach, catch as catch_, timeoutOption, ignore, withFiber, exit, andThen, interruptible, ensuring, withSpan, catchTag, failCause, fn, all, acquireUseRelease, flatMap, fail, runForkWith, succeed as succeed$1, forkChild, suspend, gen, die, forkScoped, onInterrupt, scoped, map, callback, sync, uninterruptibleMask, as, raceFirst, tapCauseIf } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { make as make$1, hasUnsafe, remove, setUnsafe } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/FiberMap.mjs';
import { interrupt, await as await_, join } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Fiber.mjs';
import { get, set, modify, make as make$3 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Ref.mjs';
import { fork, provide, close } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Scope.mjs';
import { unbounded, take, offer } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Queue.mjs';
import { toQueue, paginate, mapEffect, runFold } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { hasInterruptsOnly, hasInterrupts, isDone, hasDies } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';
import { make as make$2, succeed, await as _await } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Deferred.mjs';
import { exists, fromNullishOr } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { isSuccess, void as void_$1, isFailure } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Exit.mjs';
import { Reference } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';

const CancelDrainTimeout = Reference("@opencode/cli/acp/Turn/CancelDrainTimeout", {
  defaultValue: () => "5 seconds"
});
const make = fnUntraced(function* (input) {
  const scope$1 = yield* scope;
  const drainTimeout = yield* CancelDrainTimeout;
  const turns = yield* make$1();
  const backgrounds = /* @__PURE__ */ new WeakMap();
  const open = fnUntraced(function* (attached, ctx, state) {
    const previous = backgrounds.get(attached);
    if (previous) {
      backgrounds.delete(attached);
      if (previous.fiber) yield* interrupt(previous.fiber);
      const inherited = yield* get(previous.state);
      yield* set(state, {
        ...initial,
        children: inherited.children,
        openChildren: inherited.openChildren,
        shells: inherited.shells
      });
    }
    const subscriptionScope = yield* fork(scope$1);
    const subscription = {
      scope: subscriptionScope,
      events: yield* input.client.event.subscribe().pipe(toQueue({ capacity: "unbounded" }), provide(subscriptionScope)),
      askQueue: yield* unbounded(),
      settled: /* @__PURE__ */ new Map()
    };
    yield* take(subscription.askQueue).pipe(
      flatten,
      catchCause(
        (cause) => hasInterruptsOnly(cause) ? void_ : logWarning("ACP ask reply failed", cause)
      ),
      forever,
      forkIn(subscriptionScope)
    );
    return { ctx, state, subscription, cancelled: yield* make$2() };
  });
  const take$1 = (subscription) => take(subscription.events).pipe(
    catch_(
      (error) => isDone(error) ? fail(new ServerUnavailableError()) : classify(error)
    )
  );
  const asksSettled = fnUntraced(function* (subscription) {
    const settled = yield* make$2();
    yield* offer(subscription.askQueue, succeed(settled, void 0).pipe(asVoid));
    yield* _await(settled);
  });
  const queueAsk = (turn, id, ask, fallback, respond) => gen(function* () {
    const settled = yield* make$2();
    turn.subscription.settled.set(id, settled);
    yield* offer(
      turn.subscription.askQueue,
      uninterruptibleMask(
        (restore) => (
          // The race starts racers in order and stops once one is done, so an earlier cancel never starts the ask.
          restore(
            _await(turn.cancelled).pipe(
              as(fallback),
              raceFirst(_await(settled).pipe(as("settled"))),
              raceFirst(ask)
            )
          ).pipe(
            tapCauseIf(hasDies, (cause) => logWarning("ACP ask failed", cause)),
            catchCause(() => succeed$1(fallback)),
            flatMap((outcome) => outcome === "settled" ? void_ : respond(outcome))
          )
        )
      ).pipe(withSpan("cli.acp.turn.ask"))
    );
  });
  const interpret = (turn, output) => {
    switch (output._tag) {
      case "SessionUpdate":
        return withCompletedDiffs(output.update, output.diff, turn.ctx.cwd).pipe(
          flatMap((update) => input.connection.sessionUpdate({ sessionId: turn.ctx.sessionID, update }))
        );
      case "ChildUpdate":
        return gen(function* () {
          if (output.update.type !== "update")
            return yield* input.connection.extNotification(UpdateMethod, output.update);
          const update = yield* withCompletedDiffs(output.update.update, output.diff, turn.ctx.cwd);
          return yield* input.connection.extNotification(UpdateMethod, { ...output.update, update });
        }).pipe(
          catchCause(
            (cause) => hasInterruptsOnly(cause) ? void_ : logWarning("ACP child session update failed", cause)
          )
        );
      case "PermissionAsk": {
        const permission = {
          client: input.client,
          connection: input.connection,
          event: output.event,
          sessionID: output.event.data.sessionID,
          clientSessionID: turn.ctx.sessionID,
          cwd: turn.ctx.cwd,
          tool: output.tool,
          child: output.child
        };
        return queueAsk(
          turn,
          output.event.data.id,
          ask$1(permission),
          "reject",
          (decision) => respond$1(permission, decision)
        );
      }
      case "FormAsk":
        return gen(function* () {
          const capabilities = yield* get(input.capabilities);
          const requestedSchema$1 = requestedSchema(output.form, capabilities);
          if (!requestedSchema$1) return yield* cancelUnshown(input.client, output.form);
          const elicitation = {
            client: input.client,
            connection: input.connection,
            form: output.form,
            requestedSchema: requestedSchema$1,
            clientSessionID: turn.ctx.sessionID,
            child: output.child,
            toolCallSent: !output.child || projectChild(turn.ctx, output.child)
          };
          yield* queueAsk(
            turn,
            output.form.id,
            ask(elicitation),
            "cancel",
            (outcome) => respond(elicitation, outcome)
          );
        });
      case "AskSettled":
        return suspend(() => {
          const settled = turn.subscription.settled.get(output.id);
          turn.subscription.settled.delete(output.id);
          return settled ? succeed(settled, void 0) : void_;
        });
    }
  };
  const advance = fnUntraced(function* (turn) {
    const event = yield* take$1(turn.subscription);
    const folded = yield* modify(turn.state, (current) => {
      const next = fold(current, event, turn.ctx);
      return [next, next.state];
    });
    yield* forEach(folded.outputs, (output) => interpret(turn, output), { discard: true });
    return folded;
  });
  const consume = fnUntraced(function* (turn) {
    while (true) {
      const folded = yield* advance(turn);
      if (folded.terminal) {
        yield* asksSettled(turn.subscription);
        return folded.terminal;
      }
    }
  });
  const followBackground = fnUntraced(function* (turn) {
    while (true) {
      const folded = yield* advance(turn);
      if (folded.terminal && !pending(folded.state)) return yield* asksSettled(turn.subscription);
    }
  });
  const submitSynthetic = fnUntraced(function* (attached, prompt) {
    const sessionID = attached.id;
    if (prompt.synthetic.length > 0) {
      yield* input.client.session.synthetic({
        sessionID,
        text: prompt.synthetic.join("\n\n"),
        description: "ACP embedded context",
        delivery: "steer",
        resume: false
      }).pipe(catch_(classify));
    }
  });
  const submit = fnUntraced(function* (attached, prompt) {
    const sessionID = attached.id;
    yield* submitSynthetic(attached, prompt);
    if (prompt.start.type === "compaction") {
      yield* input.client.session.compact({ sessionID, id: prompt.start.id }).pipe(catch_(classify));
      return;
    }
    const command = prompt.command;
    if (command) {
      yield* input.client.session.command({
        sessionID,
        name: command.name,
        text: prompt.slash?.args ?? "",
        files: prompt.files,
        delivery: "steer"
      }).pipe(catch_(classify));
      return;
    }
    yield* input.client.session.prompt({
      sessionID,
      id: prompt.start.id,
      text: prompt.text,
      files: prompt.files,
      ...prompt.skills.length > 0 ? { skills: prompt.skills } : {},
      delivery: "steer"
    }).pipe(catch_(classify));
  });
  const windDown = fnUntraced(function* (turn, events) {
    yield* succeed(turn.cancelled, void 0);
    yield* input.client.session.interrupt({ sessionID: turn.ctx.sessionID }).pipe(
      catchCause(
        (cause) => hasInterruptsOnly(cause) ? void_ : logWarning("ACP server interrupt failed", cause)
      )
    );
    if (!(yield* get(turn.state)).started) return;
    if (exists(yield* await_(events).pipe(timeoutOption(drainTimeout)), isSuccess)) return;
    yield* interrupt(events);
    const abandoned = abandon(yield* get(turn.state), turn.ctx);
    yield* set(turn.state, abandoned.state);
    yield* forEach(abandoned.outputs, (output) => interpret(turn, output), { discard: true }).pipe(ignore);
  });
  const execute = (attached, prompt, turn) => gen(function* () {
    const connected = yield* take$1(turn.subscription);
    if (connected.type !== "server.connected")
      return yield* die(new Error(`expected server.connected, got ${connected.type}`));
    const events = yield* consume(turn).pipe(forkScoped);
    return yield* gen(function* () {
      yield* submit(attached, prompt);
      if (prompt.command) return "succeeded";
      return yield* join(events);
    }).pipe(onInterrupt(() => windDown(turn, events)));
  }).pipe(scoped);
  const handoff = fnUntraced(function* (attached, turn, exit$1) {
    const close$1 = close(turn.subscription.scope, void_$1);
    if (isFailure(exit$1) && !hasInterruptsOnly(exit$1.cause)) return yield* close$1;
    const state = yield* get(turn.state);
    if (!pending(state)) {
      if (state.children.size > 0) backgrounds.set(attached, { state: turn.state });
      return yield* close$1;
    }
    const responded = yield* Responded;
    const nextState = yield* make$3({ ...state, started: false });
    const cancelled = yield* make$2();
    const background = withFiber((fiber) => {
      backgrounds.set(attached, { state: nextState, fiber });
      return exit(responded).pipe(
        andThen(
          followBackground({ ...turn, ctx: { ...turn.ctx, start: void 0 }, state: nextState, cancelled })
        ),
        interruptible
      );
    }).pipe(ignore, ensuring(close$1), withSpan("cli.acp.turn.background"));
    yield* input.sessions.fork(attached, background).pipe(catchTag("ACPSessionNotFoundError", () => close$1));
  });
  const settle = fnUntraced(function* (attached, current, exit$1) {
    if (isFailure(exit$1) && !hasInterrupts(exit$1.cause)) return yield* failCause(exit$1.cause);
    const terminal = isSuccess(exit$1) ? exit$1.value : "interrupted";
    const failure$1 = terminal === "interrupted" ? void 0 : failure(current);
    if (failure$1) return yield* failure$1;
    yield* sendUsageUpdate(attached, current);
    const cancelledWhileSettling = isFailure(yield* exit(interruptible(void_)));
    return response(current, attached.id, cancelledWhileSettling ? "interrupted" : terminal);
  });
  const sendUsageUpdate = fn("cli.acp.turn.usage")(
    function* (attached, state) {
      const used = state.usage ? total(state.usage.last) : 0;
      if (!used) return;
      const catalog = yield* input.catalog.get(attached.cwd);
      const model = findModel(catalog.models, currentModel(catalog, yield* get(attached.selection)));
      if (!model?.limit.context) return;
      const [info, subagents] = yield* all(
        [
          input.client.session.get({ sessionID: attached.id }).pipe(catch_(classify)),
          subagentCost(input.client, attached.id)
        ],
        { concurrency: "unbounded" }
      );
      yield* input.connection.sessionUpdate({
        sessionId: attached.id,
        update: {
          sessionUpdate: "usage_update",
          used,
          size: model.limit.context,
          // Subagents record their spend on their own sessions; the session's cost includes them, as the TUI's does.
          cost: { amount: info.cost + subagents, currency: "USD" }
        }
      });
    },
    catchCause(
      (cause) => hasInterruptsOnly(cause) ? void_ : logWarning("ACP usage update failed", cause)
    )
  );
  const run = fn("cli.acp.turn.run")(function* (params) {
    const attached = yield* input.sessions.require(params.sessionId);
    yield* input.sessions.restoreMcp(attached);
    const prompt = yield* prepare(yield* input.catalog.get(attached.cwd), params.prompt);
    const capabilities = yield* get(input.capabilities);
    const state = yield* make$3(initial);
    const exit$1 = yield* acquireUseRelease(
      open(
        attached,
        {
          sessionID: attached.id,
          cwd: attached.cwd,
          start: prompt.start,
          childUpdates: capabilities.childSessionUpdates,
          compaction: capabilities.compaction
        },
        state
      ),
      (turn) => execute(attached, prompt, turn),
      (turn, exit2) => handoff(attached, turn, exit2)
    ).pipe(interruptible, exit);
    return yield* settle(attached, yield* get(state), exit$1);
  });
  return {
    prompt: fnUntraced(function* (params, signal) {
      const turn = yield* withFiber((fiber) => {
        if (hasUnsafe(turns, params.sessionId)) {
          return fail(
            new ServiceFailureError({
              safeMessage: `Session already has an active ACP prompt: ${params.sessionId}`,
              service: "session"
            })
          );
        }
        const forked = runForkWith(fiber.context)(run(params), { uninterruptible: true });
        setUnsafe(turns, params.sessionId, forked);
        return succeed$1(forked);
      });
      yield* aborted(signal).pipe(andThen(interrupt(turn)), forkChild);
      return yield* join(turn);
    }),
    steer: fn("cli.acp.turn.steer")(function* (params) {
      const attached = yield* input.sessions.require(params.sessionId);
      const active = yield* input.client.session.active().pipe(catch_(classify));
      if (!(attached.id in active)) return { outcome: "promptRequired", reason: "noRunningTurn" };
      const prompt = yield* prepare(yield* input.catalog.get(attached.cwd), params.prompt);
      yield* submitSynthetic(attached, prompt);
      yield* input.client.session.prompt({
        sessionID: attached.id,
        id: prompt.start.id,
        text: prompt.text,
        files: prompt.files,
        ...prompt.skills.length > 0 ? { skills: prompt.skills } : {},
        delivery: "steer",
        resume: false
      }).pipe(catch_(classify));
      return { outcome: "injected" };
    }),
    cancel: fnUntraced(function* (params) {
      yield* remove(turns, params.sessionId);
    }),
    close: fn("cli.acp.turn.close")(function* (sessionID) {
      if (hasUnsafe(turns, sessionID)) return yield* remove(turns, sessionID);
      yield* decodeSessionID(sessionID).pipe(
        flatMap((id) => input.client.session.interrupt({ sessionID: id })),
        catchTag(["ACPInvalidRequestError", "SessionNotFoundError"], () => void_),
        catch_(classify)
      );
    })
  };
});
function subagentCost(client, sessionID) {
  return paginate(
    void 0,
    (cursor) => client.session.list(cursor ? { cursor, limit: 100 } : { parentID: sessionID, limit: 100 }).pipe(
      catch_(classify),
      map((page) => [page.data, fromNullishOr(page.cursor.next)])
    )
  ).pipe(
    mapEffect((child) => subagentCost(client, child.id).pipe(map((cost) => child.cost + cost)), {
      concurrency: 4
    }),
    runFold(
      () => 0,
      (total, cost) => total + cost
    )
  );
}
function aborted(signal) {
  return callback((resume) => {
    if (signal.aborted) return resume(void_);
    const abort = () => resume(void_);
    signal.addEventListener("abort", abort, { once: true });
    return sync(() => signal.removeEventListener("abort", abort));
  });
}

export { CancelDrainTimeout, make };
