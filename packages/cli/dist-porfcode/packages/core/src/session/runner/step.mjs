import * as SessionStep from "./step.mjs";
import '../../../../ai/src/decision.mjs';
import '../../../../ai/src/embedding.mjs';
import '../../../../ai/src/image.mjs';
import '../../../../ai/src/route/media.mjs';
import '../../../../ai/src/schema/ids.mjs';
import '../../../../ai/src/schema/options.mjs';
import '../../../../ai/src/schema/messages.mjs';
import '../../../../ai/src/schema/events.mjs';
import { AIError, InvalidProviderOutputError } from '../../../../ai/src/schema/errors.mjs';
import { LLMClient } from '../../../../ai/src/route/client.mjs';
import '../../../../ai/src/utils/json.mjs';
import '../../../../ai/src/protocols/shared.mjs';
import '../../../../ai/src/speech.mjs';
import '../../../../ai/src/transcription.mjs';
import '../../../../ai/src/video.mjs';
import '../../../../ai/src/ai.mjs';
import '../../../../ai/src/route/executor.mjs';
import '../../../../ai/src/media.mjs';
import '../../../../ai/src/generation.mjs';
import { isContextOverflowFailure, isRetryable } from '../../../../ai/src/provider-error.mjs';
import '../../../../schema/src/session-error.mjs';
import { Service } from '../../bus.mjs';
import '../../permission.mjs';
import { Service as Service$1 } from '../../snapshot.mjs';
import '../../tool.mjs';
import { Service as Service$2 } from '../../tool-output.mjs';
import '../../tool/plugin/question.mjs';
import { StepFailedError } from '../error.mjs';
import { Step } from '../../../../schema/src/session-event.mjs';
import '../../../../schema/src/session-message.mjs';
import '../model-request.mjs';
import '../../../../schema/src/session.mjs';
import { toSessionError } from '../to-session-error.mjs';
import { record } from '../usage.mjs';
import './model.mjs';
import { createLLMEventPublisher } from './publish-llm-event.mjs';
import '../../../../schema/src/agent.mjs';
import '../../../../schema/src/model.mjs';
import '../../model-retry.mjs';
import { gen, fn, forkScoped, annotateCurrentSpan, uninterruptibleMask, flatMap, catchTag, asVoid, ensuring, exit, failCause, interrupt, logWarning, orElseSucceed, scoped, suspend, andThen, timeoutOption, void as void_, sync } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { currentTimeMillis } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';
import { join, awaitAll, interruptAll } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Fiber.mjs';
import { withSpan, runForEach } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { getOrUndefined, isSome } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { findErrorOption, hasInterrupts, isFailure, isSuccess, void as void_$1 } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Exit.mjs';
import { squash, isFailReason, hasInterrupts as hasInterrupts$1, isDieReason, fromReasons } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';
import { Error } from '../../../../schema/src/tool.mjs';
import { taggedEnum } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Data.mjs';
import { await as _await, makeUnsafe, doneUnsafe } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Deferred.mjs';

const Outcome = taggedEnum();
const TOOLS_INTERRUPTED = { type: "aborted", message: "Tool execution interrupted" };
const STEP_INTERRUPTED = { type: "aborted", message: "Step interrupted" };
const RESULT_MISSING = { type: "tool.result-missing", message: "Provider did not return a tool result" };
const make = gen(function* () {
  const bus = yield* Service;
  const llm = yield* LLMClient.Service;
  const snapshots = yield* Service$1;
  const toolOutput = yield* Service$2;
  const attempt = fn("SessionStep.attempt")(function* (input) {
    const pendingStartSnapshot = yield* snapshots.capture().pipe(forkScoped);
    const started = yield* currentTimeMillis;
    let firstOutputAt;
    const modelAttributes = {
      "gen_ai.provider.name": input.model.ref.providerID,
      "gen_ai.request.model": input.model.ref.id
    };
    yield* annotateCurrentSpan({
      ...modelAttributes,
      "gen_ai.agent.name": input.agent,
      ...input.retryAttempt === void 0 ? {} : { "opencode.retry.attempt": input.retryAttempt }
    });
    const publisher = createLLMEventPublisher(bus, {
      sessionID: input.sessionID,
      assistantMessageID: input.assistantMessageID,
      agent: input.agent,
      model: input.model.ref,
      providerMetadataKey: input.model.model.route.providerMetadataKey ?? input.model.model.provider,
      pendingSnapshot: join(pendingStartSnapshot),
      started
    });
    let endsTurn = false;
    const toolRuns = [];
    const interruptTools = suspend(() => interruptAll(toolRuns.map((run) => run.fiber)));
    const stopTools = suspend(() => {
      const user = input.interruption?.() === "user";
      const immediate = toolRuns.flatMap((run) => user && run.cancel.trigger() ? [] : [run.fiber]);
      return interruptAll(immediate).pipe(
        andThen(awaitAll(toolRuns.map((run) => run.fiber)).pipe(timeoutOption(COOPERATIVE_STOP))),
        flatMap((settled) => isSome(settled) ? void_ : interruptTools)
      );
    });
    const executeTool = (call, cancel) => {
      if (input.prepared.request.toolChoice?.type === "none")
        return new Error({ message: "Tools are disabled after the maximum agent steps" });
      return input.prepared.executeTool({
        sessionID: input.sessionID,
        agent: input.agent,
        messageID: input.assistantMessageID,
        call,
        progress: (update) => publisher.progress(call.id, update),
        cancel: cancel.effect
      });
    };
    const providerStream = llm.stream(input.prepared.request, input.prepared.options).pipe(
      withSpan("LLM.stream", { attributes: modelAttributes }),
      runForEach(
        (event) => gen(function* () {
          if (publisher.record().providerFailed) return;
          if (!publisher.hasStarted()) yield* join(pendingStartSnapshot);
          yield* publisher.publish(event);
          if (firstOutputAt === void 0 && publisher.record().outputStarted)
            firstOutputAt = yield* currentTimeMillis;
          if (event.type !== "tool-call" || event.providerExecuted) return;
          const cancel = makeCancel();
          toolRuns.push({
            call: event,
            cancel,
            fiber: yield* uninterruptibleMask(
              (restore) => restore(executeTool(event, cancel)).pipe(
                flatMap(toolOutput.truncate),
                flatMap((outcome) => {
                  if (input.endsTurnTool !== void 0 && event.name === input.endsTurnTool) endsTurn = true;
                  return publisher.toolExecution(event.id, event.name, outcome);
                }),
                catchTag(
                  "Tool.Error",
                  (error) => publisher.failTool(event.id, toSessionError(error), error.metadata).pipe(asVoid)
                )
              )
            ).pipe(forkScoped)
          });
        })
      ),
      ensuring(publisher.flush())
    );
    return yield* uninterruptibleMask(
      (restore) => gen(function* () {
        const stream = yield* restore(providerStream).pipe(exit);
        const streamFailure = getOrUndefined(findErrorOption(stream));
        const streamInterrupted = hasInterrupts(stream);
        if (isFailure(stream) && streamInterrupted && !publisher.hasStarted() && !pendingStartSnapshot.pollUnsafe())
          return yield* failCause(stream.cause);
        if (publisher.hasStarted()) yield* publisher.streamed();
        if (streamInterrupted) yield* stopTools;
        const fibers = toolRuns.map((run) => run.fiber);
        const joined = yield* restore(awaitAll(fibers)).pipe(exit);
        if (!streamInterrupted && isFailure(joined)) yield* stopTools;
        const exits = isSuccess(joined) ? joined.value : yield* awaitAll(fibers);
        const tools = classifyToolExits(exits, toolRuns, hasInterrupts(joined));
        if ((streamInterrupted || tools.interrupted) && tools.declines.length === 0 && input.interruption?.() !== "user" && input.handoffPrepared?.() === true)
          return yield* interrupt;
        if (!publisher.record().outputStarted && isContextOverflowFailure(streamFailure) && (yield* restore(input.recoverOverflow))) {
          yield* logWarning("provider rejected the request as too long; compacting", {
            sessionID: input.sessionID,
            model: input.model.ref,
            message: streamFailure?.message
          });
          return Outcome.Compacted();
        }
        const recorded = publisher.record();
        const unknownFinish = isSuccess(stream) && recorded.finish?.finish === "unknown" ? new AIError({
          reason: new InvalidProviderOutputError({
            message: "The provider response ended with an unknown finish reason.",
            classification: "incomplete-stream"
          })
        }) : void 0;
        const llmFailure = streamFailure instanceof AIError ? streamFailure : unknownFinish;
        const llmError = llmFailure && !recorded.providerFailed ? toSessionError(llmFailure) : void 0;
        const tokens = recorded.finish?.usage;
        yield* annotateCurrentSpan({
          ...firstOutputAt === void 0 ? {} : { "opencode.llm.first_output_ms": firstOutputAt - started },
          ...recorded.finish === void 0 ? {} : { "gen_ai.response.finish_reasons": [recorded.finish.finish] },
          ...tokens?.inputTokens === void 0 ? {} : { "gen_ai.usage.input_tokens": tokens.inputTokens },
          ...tokens?.outputTokens === void 0 ? {} : { "gen_ai.usage.output_tokens": tokens.outputTokens },
          ...tokens?.cacheReadInputTokens === void 0 ? {} : { "gen_ai.usage.cache_read.input_tokens": tokens.cacheReadInputTokens },
          ...tokens?.cacheWriteInputTokens === void 0 ? {} : { "gen_ai.usage.cache_creation.input_tokens": tokens.cacheWriteInputTokens },
          ...llmFailure === void 0 ? {} : { "error.type": llmFailure.reason._tag }
        });
        if (input.recoverContinuation && llmFailure?.reason._tag === "Transport" && (llmFailure.reason.recovery === "retry-full" || llmFailure.reason.recovery === "rotate-and-retry-full") && !recorded.outputStarted)
          return Outcome.RecoverFull();
        const retry = llmFailure && llmError && !isContextOverflowFailure(llmFailure) ? yield* restore(
          input.retry(
            llmFailure,
            llmError,
            isRetryable(llmFailure) || recorded.outputStarted && isInterruptedStream(llmFailure)
          )
        ) : void 0;
        if (llmError && retry?.retry && !recorded.outputStarted) {
          yield* publisher.startAssistant();
          return Outcome.Retry({ error: llmError, decision: retry });
        }
        if (llmError) yield* publisher.failAssistant(llmError);
        for (const decline of tools.declines)
          yield* publisher.failTool(decline.call.id, {
            type: "aborted",
            message: input.isLocationClosed() ? "Interaction cancelled because the location shut down" : decline.reason._tag === "QuestionTool.CancelledError" ? decline.reason.message : "The user declined this tool call"
          });
        const interrupted = tools.declines.length > 0 || streamInterrupted || tools.interrupted;
        const toolFailure = interrupted ? TOOLS_INTERRUPTED : tools.failure !== void 0 ? toSessionError(squash(tools.failure)) : recorded.providerFailed ? TOOLS_INTERRUPTED : void 0;
        if (toolFailure) yield* publisher.failUnsettledTools(toolFailure);
        if (interrupted) yield* publisher.failAssistant(STEP_INTERRUPTED);
        if (llmError || isSuccess(stream) && !recorded.providerFailed) {
          const missing = yield* publisher.failUnsettledTools(RESULT_MISSING, "hosted");
          if (missing && !llmError && !recorded.finish) yield* publisher.failAssistant(RESULT_MISSING);
          yield* publisher.failIncompleteTools();
        }
        const record$1 = publisher.record();
        if (record$1.finish || record$1.failure) {
          const startSnapshot = yield* join(pendingStartSnapshot);
          const snapshot = yield* snapshots.capture();
          const files = startSnapshot && snapshot ? startSnapshot === snapshot ? [] : yield* snapshots.files({ from: startSnapshot, to: snapshot }).pipe(orElseSucceed(() => void 0)) : void 0;
          const usage = record$1.finish ? record(record$1.finish.usage, input.model.cost) : void 0;
          if (usage) yield* annotateCurrentSpan("opencode.usage.cost_usd", usage.cost);
          if (record$1.failure) yield* publisher.publishStepFailure({ ...usage, snapshot, files });
          if (record$1.finish && usage && !record$1.failure)
            yield* bus.publish(Step.Ended, {
              sessionID: input.sessionID,
              assistantMessageID: yield* publisher.startAssistant(),
              finish: record$1.finish.finish,
              rawFinish: record$1.finish.rawFinish,
              native: record$1.finish.native,
              ...usage,
              snapshot,
              files
            });
        }
        if (llmError && retry?.retry && tools.declines.length === 0 && !tools.interrupted)
          return Outcome.Retry({ error: llmError, decision: retry, freshAssistant: true });
        if (isFailure(stream)) return yield* failCause(stream.cause);
        if (tools.declines.length > 0) {
          if (input.isLocationClosed()) return Outcome.Completed({ needsContinuation: true });
          return yield* interrupt;
        }
        if (tools.interrupted && tools.failure) return yield* failCause(tools.failure);
        if (tools.interrupted && isFailure(joined)) return yield* failCause(joined.cause);
        if (record$1.failure) return yield* new StepFailedError({ error: record$1.failure });
        const needsContinuation = !endsTurn && input.prepared.request.toolChoice?.type !== "none" && record$1.needsContinuation;
        if (record$1.finish?.finish === "length") return Outcome.OutputLimit({ needsContinuation });
        return Outcome.Completed({ needsContinuation });
      })
    );
  }, scoped);
  return { attempt };
});
const isInterruptedStream = (failure) => {
  if (failure.reason._tag === "InvalidProviderOutput") return failure.reason.classification === "incomplete-stream";
  if (failure.reason._tag === "Transport") return failure.reason.operation === "read";
  return false;
};
const classifyToolExits = (exits, runs, interruptedWhileWaiting) => {
  const declines = exits.flatMap(
    (exit, index) => isFailure(exit) ? exit.cause.reasons.flatMap(
      (reason) => isFailReason(reason) ? [{ call: runs[index].call, reason: reason.error }] : []
    ) : []
  );
  const causes = exits.flatMap((exit) => isFailure(exit) ? [exit.cause] : []);
  const failure = causes.flatMap((cause) => {
    if (hasInterrupts$1(cause)) return [];
    const reasons = cause.reasons.filter(isDieReason);
    return reasons.length > 0 ? [fromReasons(reasons)] : [];
  }).at(0);
  return { interrupted: interruptedWhileWaiting || causes.some(hasInterrupts$1), declines, failure };
};
const COOPERATIVE_STOP = "5 seconds";
const makeCancel = () => {
  let listeners = 0;
  let cancelled = false;
  const gate = makeUnsafe();
  return {
    effect: suspend(() => {
      if (cancelled) return void_;
      listeners++;
      return _await(gate).pipe(
        ensuring(
          sync(() => {
            listeners--;
          })
        )
      );
    }),
    trigger: () => {
      cancelled = true;
      if (listeners === 0) return false;
      doneUnsafe(gate, void_$1);
      return true;
    }
  };
};

export { Outcome, make, makeCancel };
