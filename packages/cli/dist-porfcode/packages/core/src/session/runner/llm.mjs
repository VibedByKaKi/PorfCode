import * as SessionRunnerLLM from "./llm.mjs";
import '../../../../ai/src/decision.mjs';
import '../../../../ai/src/embedding.mjs';
import '../../../../ai/src/image.mjs';
import '../../../../ai/src/route/media.mjs';
import '../../../../ai/src/schema/ids.mjs';
import '../../../../ai/src/schema/options.mjs';
import { Message } from '../../../../ai/src/schema/messages.mjs';
import '../../../../ai/src/schema/events.mjs';
import '../../../../ai/src/schema/errors.mjs';
import '../../../../ai/src/route/client.mjs';
import '../../../../ai/src/utils/json.mjs';
import '../../../../ai/src/protocols/shared.mjs';
import '../../../../ai/src/speech.mjs';
import '../../../../ai/src/transcription.mjs';
import '../../../../ai/src/video.mjs';
import '../../../../ai/src/ai.mjs';
import '../../../../ai/src/route/executor.mjs';
import '../../../../ai/src/media.mjs';
import '../../../../ai/src/generation.mjs';
import '../../../../ai/src/provider-error.mjs';
import { sql } from '../../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/sql.mjs';
import { and, inArray, eq } from '../../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/conditions.mjs';
import { desc } from '../../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/select.mjs';
import { node as node$i, Service as Service$7 } from '../../database/database.mjs';
import { node as node$1, Service as Service$1 } from '../../bus.mjs';
import { sessionMarker, OUTPUT_TOOL } from '../../codemode/agents.mjs';
import '../../../../util/src/process.mjs';
import '../../environment/files.mjs';
import { node as node$2, CurrentWorkingDirectory } from '../../environment/environment.mjs';
import { node as node$3, Service as Service$2 } from '../../flag.mjs';
import { node as node$4, Service as Service$3 } from '../../location-lifecycle.mjs';
import { node as node$5 } from '../../environment/environments.mjs';
import { make as make$1 } from '../cwd.mjs';
import { prepare } from '../instruction-state.mjs';
import { node as node$a, Service as Service$9, estimatePrompt } from '../compaction.mjs';
import { node as node$6, Service as Service$5 } from '../context.mjs';
import { InboxDelivered, Compaction, Moved, Synthetic, Tool } from '../../../../schema/src/session-event.mjs';
import { node as node$9, Service as Service$8, boundary, has } from '../inbox.mjs';
import { outstanding } from '../background.mjs';
import { node as node$d, Service as Service$c } from '../../job.mjs';
import { preview, decodeMessageRow, incompleteAssistants } from '../history.mjs';
import { baseTranscript } from '../model-request.mjs';
import { node as node$7, Service as Service$6 } from '../model-transport.mjs';
import { ID } from '../../../../schema/src/session-message.mjs';
import '../../../../schema/src/session.mjs';
import { node as node$8, Service as Service$4 } from '../store.mjs';
import { SessionMessageTable } from '../sql.mjs';
import { node as node$e, Service as Service$d, isUntitled } from '../title.mjs';
import { toSessionError } from '../to-session-error.mjs';
import { Service, reach, DrainResult } from './index.mjs';
import { node as node$f } from '../../snapshot.mjs';
import { makeLocationNode } from '../../../../util/src/effect/app-node.mjs';
import { llmClient } from '../../effect/app-node-platform.mjs';
import { StepFailedError } from '../error.mjs';
import { make as make$3 } from './retry.mjs';
import { make, Outcome } from './step.mjs';
import { node as node$g, Service as Service$e } from '../../persistent-pty/index.mjs';
import { node as node$h } from '../../tool-output.mjs';
import { node as node$b } from '../../plugin.mjs';
import { node as node$c, Service as Service$b } from '../../plugin/hooks.mjs';
import { MAX_STEPS_PROMPT } from './max-steps.mjs';
import { effect } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fn, uninterruptibleMask, catch as catch_, exit, failCause, flatMap, succeed, map, suspend, andThen, provideService, fnUntraced, orDie, annotateSpans } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Service as Service$a } from '../../plugin/service.mjs';
import { make as make$2, run } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/FiberMap.mjs';
import { isFailure } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Exit.mjs';
import { hasInterruptsOnly, pretty } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';

const CONTINUE_AFTER_OUTPUT_LIMIT = "Your last response hit the output token limit (stop reason: length). Do not apologize, recap, or repeat yourself. Break the remaining work into smaller pieces.";
const layer = effect(
  Service,
  gen(function* () {
    const bus = yield* Service$1;
    const flags = yield* Service$2;
    const lifecycle = yield* Service$3;
    const store = yield* Service$4;
    const context = yield* Service$5;
    const modelTransport = yield* Service$6;
    const db = (yield* Service$7).db;
    const inbox = yield* Service$8;
    const compaction = yield* Service$9;
    const plugins = yield* Service$a;
    const hooks = yield* Service$b;
    const jobs = yield* Service$c;
    const title = yield* Service$d;
    const steps = yield* make;
    const cwd = yield* make$1;
    const pty = yield* Service$e;
    const titles = yield* make$2();
    const drain = fn("SessionRunner.drain", { root: true })(function* (input) {
      const sessionID = input.sessionID;
      const promotable = input.promotable ?? "input";
      let at = input.at ?? { _tag: "Fresh", forced: false };
      let step = at._tag === "Continue" ? at.step : 1;
      let entering = true;
      if (at._tag === "Fresh" && !at.forced) {
        const pending = yield* boundary(db, sessionID, reach(at, entering, promotable));
        if (pending._tag === "Empty" || pending._tag === "Parked") return DrainResult.Complete();
      }
      yield* plugins.awaitActivation;
      yield* settleStaleCompactions(sessionID);
      yield* settleStaleToolCalls(sessionID);
      const advanceToStep = fn("SessionRunner.advanceToStep")(
        () => uninterruptibleMask(
          (restore) => gen(function* () {
            while (true) {
              if (lifecycle.isClosed()) {
                yield* restore(modelTransport.close(sessionID));
                return DrainResult.Reloaded({ at });
              }
              const pending = yield* inbox.serialized(
                sessionID,
                gen(function* () {
                  const next = yield* boundary(db, sessionID, reach(at, entering, promotable));
                  if (next._tag !== "Control") return next;
                  const item = next.item;
                  if (item.type === "compaction")
                    yield* bus.publishAll([
                      [InboxDelivered, { sessionID, inboxID: item.id }],
                      [Compaction.Started, { sessionID, reason: "manual", inputID: item.id }]
                    ]);
                  if (item.type === "move")
                    yield* restore(
                      gen(function* () {
                        yield* modelTransport.close(sessionID);
                        yield* bus.publishAll([
                          [InboxDelivered, { sessionID, inboxID: item.id }],
                          [Moved, { sessionID, ...item.payload }]
                        ]);
                      })
                    );
                  return next;
                })
              );
              const steered = pending._tag === "Control" ? pending.item.delivery === "steer" : pending._tag === "Promote" && pending.items[0].delivery === "steer";
              if (at._tag !== "Continue" && !steered) {
                entering = true;
                step = 1;
              }
              if (pending._tag === "Control" && pending.item.type === "move")
                return DrainResult.Moved({ at: at._tag === "Fresh" ? { _tag: "Fresh", forced: false } : at });
              if (pending._tag === "Control") {
                const inputID = pending.item.id;
                const compacted = yield* restore(
                  gen(function* () {
                    yield* plugins.awaitActivation;
                    const selected = yield* context.select(sessionID);
                    const model = yield* context.resolveModel(selected.session, {
                      kind: "compaction",
                      agent: selected.agent.id
                    });
                    const history = yield* preview(db, sessionID, selected.instructions, model.ref);
                    return yield* compaction.compact({
                      reason: "manual",
                      inputID,
                      context: {
                        session: selected.session,
                        agent: selected.agent,
                        tools: selected.tools,
                        model,
                        initial: history.initial,
                        messages: history.messages
                      }
                    });
                  }).pipe(
                    catch_(
                      (error) => bus.publish(Compaction.Failed, {
                        sessionID,
                        reason: "manual",
                        inputID,
                        error: toSessionError(error)
                      })
                    )
                  )
                ).pipe(exit);
                if (isFailure(compacted)) {
                  yield* bus.publish(Compaction.Failed, {
                    sessionID,
                    reason: "manual",
                    error: hasInterruptsOnly(compacted.cause) ? { type: "aborted", message: "Compaction cancelled" } : { type: "compaction.failed", message: pretty(compacted.cause) },
                    inputID
                  });
                  return yield* failCause(compacted.cause);
                }
                if (at._tag === "Fresh") at = { _tag: "Fresh", forced: false };
                continue;
              }
              if ((at._tag === "BetweenTurns" || at._tag === "Fresh" && !at.forced) && pending._tag !== "Promote") {
                if (pending._tag === "Parked" || at._tag !== "BetweenTurns") return DrainResult.Complete();
                yield* restore(
                  outstanding(jobs, store, sessionID).pipe(
                    flatMap(
                      (background) => hooks.trigger("session", "experimental.idle", { sessionID, background })
                    )
                  )
                );
                if (!(yield* has(db, sessionID, "input"))) return DrainResult.Complete();
                continue;
              }
              const ready = yield* restore(
                gen(function* () {
                  const selected = yield* prepareContext(sessionID);
                  const promoted = yield* inbox.promote(
                    sessionID,
                    entering && at._tag !== "Continue" ? promotable : "steer"
                  );
                  if (promoted === void 0) return void 0;
                  if (promoted > 0 && !selected.session.parentID && isUntitled(selected.session))
                    yield* run(titles, sessionID, title.generate(sessionID), {
                      onlyIfMissing: true
                    });
                  if (promoted > 0) step = 1;
                  return { _tag: "Ready", context: yield* context.load(selected) };
                })
              );
              if (ready) return ready;
            }
          })
        )
      );
      while (true) {
        const next = yield* advanceToStep();
        if (next._tag !== "Ready") return next;
        const continuing = yield* runStep(next.context, step, input.interruption);
        step++;
        at = continuing ? { _tag: "Continue", step } : { _tag: "BetweenTurns" };
        entering = false;
      }
    });
    const prepareContext = fn("SessionRunner.prepareContext")(function* (sessionID) {
      yield* plugins.awaitActivation;
      const selected = yield* context.select(sessionID);
      yield* prepare(db, bus, selected.instructions, sessionID);
      return selected;
    });
    const runStep = fn("SessionRunner.runStep")(function* (first, step, interruption) {
      const sessionID = first.session.id;
      let assistantMessageID = ID.create();
      const retry = yield* make$3(bus, sessionID);
      let initial = first;
      let recoverOverflow = true;
      let recoverContinuation = true;
      let retryAttempt;
      while (true) {
        const loaded = initial ?? (yield* prepareContext(sessionID).pipe(flatMap(context.load)));
        initial = void 0;
        const estimate = estimatePrompt(loaded);
        const compacted = yield* compaction.compact({ reason: "auto", context: loaded, estimate });
        if (compacted.status === "failed") return yield* new StepFailedError({ error: compacted.error });
        if (compacted.status === "completed") {
          assistantMessageID = ID.create();
          continue;
        }
        yield* compaction.precompute(succeed(loaded), estimate);
        const stepLimitReached = loaded.agent.info.steps !== void 0 && step >= loaded.agent.info.steps;
        const transcript = baseTranscript({
          agent: loaded.agent.info,
          model: loaded.model,
          tools: loaded.tools,
          initial: loaded.initial,
          messages: loaded.messages
        });
        const prepared = yield* context.request.primary({
          session: loaded.session,
          agent: loaded.agent.id,
          model: loaded.model,
          tools: loaded.tools,
          system: transcript.system,
          messages: stepLimitReached ? [...transcript.messages, Message.assistant(MAX_STEPS_PROMPT)] : transcript.messages,
          // Keep tool definitions on the final Step to preserve the provider's cached prefix.
          toolChoice: stepLimitReached ? "none" : void 0,
          webSocket: "session",
          inputTokens: estimate
        }).pipe(
          // The hook event holds every message from before images are bounded, screenshots included, and is a separate
          // copy once a plugin hook has rewritten it. The step and its tool callbacks live as long as the slowest tool,
          // so they keep only what they use.
          map((prepared2) => ({
            request: prepared2.request,
            options: prepared2.options,
            retry: prepared2.retry,
            executeTool: prepared2.executeTool
          }))
        );
        const activeCwd = yield* cwd.current(sessionID);
        const endsTurnTool = (yield* flags.enabled("codemode_agents")) && sessionMarker(loaded.session.id, loaded.session.metadata)?.structured === true ? OUTPUT_TOOL : void 0;
        const outcome = yield* steps.attempt({
          isLocationClosed: lifecycle.isClosed,
          interruption,
          handoffPrepared: pty.handoffPrepared,
          sessionID,
          assistantMessageID,
          agent: loaded.agent.id,
          model: loaded.model,
          prepared: {
            ...prepared,
            // A tool call can arrive during a reload; its permission check reads the session's agent.
            executeTool: (call) => plugins.awaitActivation.pipe(andThen(prepared.executeTool(call)))
          },
          ...endsTurnTool === void 0 ? {} : { endsTurnTool },
          retryAttempt,
          retry: (cause, error, proposed) => retry.decide({
            cause,
            error,
            agent: loaded.agent.id,
            model: loaded.model.ref,
            hook: prepared.retry,
            retry: proposed
          }),
          recoverContinuation,
          recoverOverflow: suspend(
            () => recoverOverflow ? compaction.compact({ reason: "overflow", context: loaded, estimate }).pipe(map((result) => result.status === "completed")) : succeed(false)
          )
        }).pipe(provideService(CurrentWorkingDirectory, activeCwd));
        retryAttempt = void 0;
        const completed = yield* Outcome.$match(outcome, {
          Completed: fnUntraced(function* (outcome2) {
            if (!outcome2.needsContinuation)
              yield* compaction.precompute(
                store.context(sessionID).pipe(map((messages) => ({ ...loaded, messages })))
              );
            return outcome2.needsContinuation;
          }),
          Retry: fnUntraced(function* (outcome2) {
            retryAttempt = outcome2.decision.attempt;
            yield* retry.wait({
              decision: outcome2.decision,
              error: outcome2.error,
              assistantMessageID
            });
            if (outcome2.freshAssistant) assistantMessageID = ID.create();
          }),
          OutputLimit: fn("SessionRunner.continueOutputLimit")(function* (outcome2) {
            const recent = yield* db.select({
              type: SessionMessageTable.type,
              finish: sql`json_extract(${SessionMessageTable.data}, '$.finish')`
            }).from(SessionMessageTable).where(
              and(
                eq(SessionMessageTable.session_id, sessionID),
                inArray(SessionMessageTable.type, ["user", "assistant"])
              )
            ).orderBy(desc(SessionMessageTable.seq)).limit(3).all().pipe(orDie);
            const exhausted = recent.length === 3 && recent.every((row) => row.type === "assistant" && row.finish === "length");
            if (exhausted)
              return yield* new StepFailedError({
                error: {
                  type: "output-limit",
                  message: "Response still truncated after two output token limit continuations"
                }
              });
            if (outcome2.needsContinuation) return true;
            yield* bus.publish(Synthetic, { sessionID, text: CONTINUE_AFTER_OUTPUT_LIMIT });
            assistantMessageID = ID.create();
          }),
          Compacted: fnUntraced(function* () {
            recoverOverflow = false;
            assistantMessageID = ID.create();
          }),
          RecoverFull: fnUntraced(function* () {
            recoverContinuation = false;
          })
        });
        if (completed !== void 0) return completed;
      }
    });
    const settleStaleCompactions = fn("SessionRunner.settleStaleCompactions")(function* (sessionID) {
      const rows = yield* db.select().from(SessionMessageTable).where(
        and(
          eq(SessionMessageTable.session_id, sessionID),
          eq(SessionMessageTable.type, "compaction"),
          sql`json_extract(${SessionMessageTable.data}, '$.status') = 'running'`
        )
      ).orderBy(desc(SessionMessageTable.seq)).all().pipe(orDie);
      for (const row of rows) {
        const message = yield* decodeMessageRow(row);
        if (message.type !== "compaction") continue;
        yield* bus.publish(Compaction.Failed, {
          sessionID,
          reason: message.reason,
          inputID: message.id,
          error: { type: "compaction.interrupted", message: "Compaction was interrupted" }
        });
      }
    });
    const settleStaleToolCalls = fn("SessionRunner.settleStaleToolCalls")(function* (sessionID) {
      for (const message of yield* incompleteAssistants(db, sessionID)) {
        if (message.type !== "assistant") continue;
        for (const tool of message.content) {
          if (tool.type !== "tool" || tool.state.status !== "streaming" && tool.state.status !== "running") continue;
          const metadata = tool.state.status === "running" ? tool.state.metadata : void 0;
          const childID = tool.name === "subagent" && typeof metadata?.sessionID === "string" ? metadata.sessionID : void 0;
          yield* bus.publish(Tool.Failed, {
            sessionID,
            assistantMessageID: message.id,
            id: tool.id,
            error: {
              type: "aborted",
              message: `Tool execution interrupted: ${tool.name}${childID ? ` (sessionID: ${childID})` : ""}`
            },
            ...metadata && Object.keys(metadata).length > 0 ? { metadata } : {},
            executed: tool.executed === true
          });
        }
      }
    });
    return Service.of({
      drain: (input) => drain(input).pipe(annotateSpans("session.id", input.sessionID))
    });
  })
);
const node = makeLocationNode({
  service: Service,
  layer,
  deps: [
    node$1,
    node$2,
    node$3,
    node$4,
    node$5,
    llmClient,
    node$6,
    node$7,
    node$8,
    node$9,
    node$a,
    node$b,
    node$c,
    node$d,
    node$e,
    node$f,
    node$g,
    node$h,
    node$i
  ]
});

export { node };
