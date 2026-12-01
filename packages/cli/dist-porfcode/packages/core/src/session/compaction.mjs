import * as SessionCompaction from "./compaction.mjs";
import { ai } from '../../../ai/src/effect.mjs';
import { makeLocationNode } from '../../../util/src/effect/app-node.mjs';
import { node as node$1, Service as Service$1, ID } from '../agent.mjs';
import { node as node$2, Service as Service$2 } from '../bus.mjs';
import { node as node$3, Service as Service$7 } from '../database/database.mjs';
import { llmClient } from '../effect/app-node-platform.mjs';
import { node as node$4, Service as Service$3 } from '../flag.mjs';
import { node as node$5, Service as Service$4 } from '../job.mjs';
import { node as node$6, Service as Service$5 } from '../model.mjs';
import { create } from '../state.mjs';
import { estimate } from '../util/token.mjs';
import { collect } from './compaction-background.mjs';
import { collect as collect$1 } from './compaction-subagents.mjs';
import { Compaction, UsageRecorded } from '../../../schema/src/session-event.mjs';
import { isNativeCompaction, load } from './history.mjs';
import { node as node$7, Service as Service$8, boundImages, unsupportedParts, outputLimit, baseTranscript } from './model-request.mjs';
import { node as node$8, Service as Service$6 } from './runner/model.mjs';
import { policy } from './runner/retry.mjs';
import { toLLMMessages } from './runner/to-llm-message.mjs';
import { messageToText, kept, serializeToolContent } from './recent-text.mjs';
import { node as node$9, Service as Service$9 } from './store.mjs';
import { toSessionError, contentFilterError } from './to-session-error.mjs';
import { record, calculateCost, add } from './usage.mjs';
import { LLMClient } from '../../../ai/src/route/client.mjs';
import { isContextOverflowFailure, isRetryable } from '../../../ai/src/provider-error.mjs';
import '../../../ai/src/schema/ids.mjs';
import '../../../ai/src/schema/options.mjs';
import { Message } from '../../../ai/src/schema/messages.mjs';
import { LLMEvent } from '../../../ai/src/schema/events.mjs';
import { AIError, UnknownProviderError, InvalidProviderOutputError } from '../../../ai/src/schema/errors.mjs';
import '../../../ai/src/image.mjs';
import '../../../ai/src/video.mjs';
import '../../../ai/src/decision.mjs';
import '../../../ai/src/embedding.mjs';
import '../../../ai/src/media.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fnUntraced, orElseSucceed, fn, succeed, matchEffect, logInfo, tapCause, void as void_, logWarning, withSpan, forkIn, onInterrupt, annotateCurrentSpan, fail, orDie, flatMap, result, sleep, as, andThen, ensuring, sync } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Scope } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Scope.mjs';
import { isFailure } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Exit.mjs';
import { interrupt, await as await_ } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Fiber.mjs';
import { currentTimeMillis } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';
import { toEpochMillis } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/DateTime.mjs';
import { hasInterruptsOnly } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';
import { isSuccess } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Result.mjs';
import { runFoldEffect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { Service as Service$a } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';

class Service extends Service$a()("@opencode/SessionCompaction") {
}
const NOTHING_TO_COMPACT = { error: { type: "compaction.unavailable", message: "Nothing to compact yet" } };
const SHRINK_STEPS = [0.85, 0.7, 0.5, 0.35];
const RESERVE_MIN = 16e3;
const RESERVE_SHARE = 0.15;
const UNKNOWN_WINDOW = 2e5;
const SUMMARY_OUTPUT_FLOOR = 32e3;
const OUTPUTS_CLIPPED = 1;
const OUTPUTS_REMOVED = 2;
const USER_ONLY = 3;
const OMITTED = 4;
const TRANSCRIPT_LEVELS = [0, OUTPUTS_CLIPPED, OUTPUTS_REMOVED, USER_ONLY, OMITTED];
const TRANSCRIPT_CLIP = 2e3;
const IMAGE_TOKEN_ESTIMATE = 1500;
const PDF_TOKEN_ESTIMATE = 2e3;
const PRECOMPUTE_LEAD = 6e4;
const CACHE_LIFETIME = 5 * 6e4;
const CACHE_MARGIN = 3e4;
const PRECOMPUTED_TAIL_SHARE = 0.4;
const PRECOMPUTE_MAX_FAILURES = 2;
const SUMMARY_TEMPLATE = `You MUST use this format for your response (you may omit sections that aren't applicable). Do not include the <template> tags in your response.
<template>
## Objective
- [one or two brief sentences describing what the user is trying to accomplish]

## Requirements
- [constraints, preferences, requirements, and scope boundaries stated by the user, or "(none)"]

## Decisions
- [decisions already made and why, or "(none)"]

## Work State
Break the objective into smaller goals and report which are completed, which are being worked on, and which are blocked.
### Completed
- [goals that have been completed; otherwise "(none)"]

### Active
- [goals currently being worked on; otherwise "(none)"]

### Blocked
- [anything blocking progress, and why; otherwise "(none)"]

## Next Move
1. [ordered list of next actions, or "(none)"]

## Relevant Files
List the files and directories, other than the current working directory, that another agent would need to open to continue this work. Include at most 15, most important first. Do not list every file that was read or changed. Include paths outside the current working directory when relevant. If none, write "(none)".
- \`[file or directory path]\`: [brief reason it matters]

## Important Context
- [facts the next agent cannot continue without and cannot easily find on its own; or "(none)"]
</template>`;
const SUMMARY_RULES = `Rules:
- Keep each section concise. Use terse, single-line bullets, not prose paragraphs or nested lists.
- Prefer short references over detailed restatement. It is fine to leave out information the next agent can recover from the code or the files listed above.
- Preserve exact file paths, symbols, commands, error strings, URLs, and identifiers.
- Carry forward only user questions or requests that remain unanswered or require further action. Do not repeat ones that newer history has answered or resolved. Preserve exact wording when carrying one forward.
- Preserve consequential workflow state, including whether changes are uncommitted, committed, pushed, under review, or merged.
- Do not mention the summary process or that context was compacted.`;
const buildPrompt = (update, legacy = false, jobs = false) => {
  const shared = [
    `Summarize only what the user and the assistant said and did. Leave out instructions and setup the assistant was given rather than told by the user: repository conventions, instruction files such as AGENTS.md, and environment details like ${jobs ? "this session's ID" : "the session ID"}. The next agent receives current versions of all of these separately.`,
    SUMMARY_TEMPLATE,
    SUMMARY_RULES,
    "Do not continue the task or call tools.",
    "Return only the structured summary in the requested format. Do not include a preamble, explanation, or other commentary."
  ];
  if (!update) {
    return [
      "You MUST summarize the conversation above into a structured summary that will be given to another agent to resume the work.",
      ...shared
    ].join("\n\n");
  }
  return [
    "Update the existing checkpoint in the conversation above into one consolidated summary.",
    // Before #48058 (Sep 2026), summaries kept nearly everything: every file touched, per-edit changelogs,
    // restated AGENTS.md conventions, and an "Additional Context" section that grew on every update. The
    // preserve-first update prompt would carry that detail forward indefinitely, so a checkpoint from that
    // template is rewritten once at the current level of detail. The rewrite uses the new headings, so later
    // updates skip this. Remove once no session still in use has a latest checkpoint older than #48058.
    ...legacy ? [
      "The existing checkpoint was written with an earlier format that recorded far more detail than this one asks for. Rewrite it at the level of detail described below rather than carrying its detail forward. Keep its requirements, decisions, and open questions; they came from earlier conversation with the user."
    ] : [],
    "Newer history always takes precedence over the existing checkpoint. Preserve previous information unless newer history clearly contradicts, supersedes, resolves, or makes it stale. If something is no longer relevant to continuing the work, you may remove it.",
    "Incorporate newer requirements, decisions, progress, and context. Reconcile Work State and Next Move: move completed work out of Active, remove resolved blockers and answered questions, and preserve unresolved or pending work.",
    `Return only the updated Markdown sections. Do not reproduce the ${jobs ? "`<conversation-checkpoint>`, `<summary>`, `<recent-context>`, `<subagents>`, or `<background-work>`" : "`<conversation-checkpoint>`, `<summary>`, or `<recent-context>`"} wrapper tags from the previous checkpoint.`,
    ...shared
  ].join("\n\n");
};
const NUDGE = "The previous response did not fill in the required summary template. Do not call tools. Return the summary as text using the exact section headings from the template.";
const LEGACY_HEADING = "## Additional Context";
const layer = effect(
  Service,
  gen(function* () {
    const agents = yield* Service$1;
    const bus = yield* Service$2;
    const flags = yield* Service$3;
    const jobs = yield* Service$4;
    const llm = yield* LLMClient.Service;
    const catalog = yield* Service$5;
    const models = yield* Service$6;
    const db = (yield* Service$7).db;
    const requests = yield* Service$8;
    const store = yield* Service$9;
    const scope = yield* Scope;
    const precomputed = /* @__PURE__ */ new Map();
    const state = create({
      name: "session-compaction",
      initial: () => ({ auto: true, keep: 15e3, background: true }),
      editor: (settings) => ({
        configure: (update) => {
          Object.assign(settings, update);
        }
      })
    });
    const selectModel = fnUntraced(function* (context, buffer, native) {
      const agent = native ? void 0 : yield* agents.get(ID.make("compaction"));
      const model = (agent?.model && (yield* models.resolve({ ...context.session, model: agent.model }, catalog.available, {
        kind: "compaction",
        agent: agent.id
      }).pipe(orElseSucceed(() => void 0)))) ?? context.model;
      const ceiling = calculateCeiling(model.limit, buffer);
      const cap = Number.isFinite(ceiling) ? ceiling : calculateCeiling({ ...model.limit, context: UNKNOWN_WINDOW }, buffer);
      return { context: model === context.model ? context : { ...context, model }, cap };
    });
    const compact = fn("SessionCompaction.compact")(function* (trigger) {
      const settings = state.get();
      const context = trigger.context;
      if (trigger.reason !== "manual" && !settings.auto) return { status: "skipped" };
      if (trigger.reason === "auto" && !due(context, calculateCeiling(context.model.limit, settings.buffer), trigger.estimate))
        return { status: "skipped" };
      const held = precomputed.get(context.session.id);
      precomputed.delete(context.session.id);
      const native = context.model.compaction?.type === "native";
      const model = yield* selectModel(context, settings.buffer, native);
      const budget = trigger.reason === "overflow" ? Math.min(model.cap, Math.floor(total(trigger.estimate ?? estimatePrompt(context)) * SHRINK_STEPS[0])) : model.cap;
      const selected = model.context === context ? trigger : { ...trigger, context: model.context };
      if (trigger.reason !== "manual")
        yield* bus.publish(Compaction.Started, { sessionID: context.session.id, reason: "auto" });
      const swapped = held ? yield* usePrecomputed(selected, held, budget, native) : void 0;
      const compaction = swapped ? succeed(swapped) : native ? compactNatively(selected, budget, settings.keep) : summarize(selected, budget, settings.keep);
      return yield* compaction.pipe(
        matchEffect({
          onSuccess: (result) => publish(selected, result),
          onFailure: (failure) => publish(selected, failure)
        })
      );
    });
    const precompute = fn("SessionCompaction.precompute")(function* (load, given) {
      const settings = state.get();
      if (!settings.background || !settings.auto) return;
      const context = yield* load;
      if (context.model.compaction?.type === "native") return;
      const ceiling = calculateCeiling(context.model.limit, settings.buffer);
      const estimate = given ?? estimatePrompt(context);
      const first = context.messages.find((message) => hasMeasuredPrompt(message, context.model.ref));
      const cycleStart = first?.type === "assistant" && first.tokens ? promptTokens(first.tokens) : 0;
      if (total(estimate) < ceiling - Math.min(PRECOMPUTE_LEAD, (ceiling - cycleStart) / 2)) return;
      const anchorIndex = context.messages.findLastIndex((message) => hasMeasuredPrompt(message, context.model.ref));
      const anchor = context.messages[anchorIndex];
      if (anchorIndex <= 0 || anchor?.type !== "assistant" || !anchor.tokens) return;
      const sessionID = context.session.id;
      const existing = precomputed.get(sessionID);
      const exit = existing?.fiber.pollUnsafe();
      const failed = exit !== void 0 && isFailure(exit);
      const failures = (existing?.failures ?? 0) + (failed ? 1 : 0);
      if (existing) {
        const index = heldIndex(existing, context);
        if (index >= 0 && !failed && tailTokens(context, index) <= existing.tailLimit) return;
        if (index >= 0 && (existing.keepID === anchor.id || failures >= PRECOMPUTE_MAX_FAILURES)) return;
        yield* logInfo("background compaction replaced", {
          sessionID,
          keepID: existing.keepID,
          reason: index < 0 ? "history changed" : failed ? "failed" : "fell behind"
        });
        yield* interrupt(existing.fiber);
        precomputed.delete(sessionID);
      }
      if (anchor.model.id !== context.model.ref.id || anchor.model.variant !== context.model.ref.variant) return;
      const age = (yield* currentTimeMillis) - toEpochMillis(anchor.time.created);
      if (age > cacheLifetime(context.model.cache?.ttl) - CACHE_MARGIN) return;
      const model = yield* selectModel(context, settings.buffer, false);
      const usage = [];
      const fiber = yield* summarize({ reason: "auto", context: model.context }, model.cap, settings.keep, {
        messages: context.messages.slice(0, anchorIndex),
        usage: (recorded) => usage.push(recorded)
      }).pipe(
        tapCause(
          (cause) => hasInterruptsOnly(cause) ? void_ : logWarning("background compaction failed", { sessionID, keepID: anchor.id, cause })
        ),
        withSpan("SessionCompaction.background", {
          attributes: { "session.id": sessionID, "compaction.keep_id": anchor.id }
        }),
        forkIn(scope)
      );
      precomputed.set(sessionID, {
        firstID: context.messages[0]?.id,
        keepID: anchor.id,
        tailLimit: tailLimit(model.cap),
        failures,
        usage,
        fiber
      });
    });
    const usePrecomputed = fnUntraced(function* (trigger, held, budget, native) {
      const context = trigger.context;
      const index = heldIndex(held, context);
      if (native || index < 0 || tailTokens(context, index) > tailLimit(budget)) {
        yield* logInfo("background compaction discarded", {
          sessionID: context.session.id,
          keepID: held.keepID,
          reason: native ? "native compaction" : index < 0 ? "history changed" : "tail too long"
        });
        yield* interrupt(held.fiber);
        return void 0;
      }
      const pending = held.fiber.pollUnsafe() === void 0;
      const waitStarted = yield* currentTimeMillis;
      const exit = yield* await_(held.fiber).pipe(onInterrupt(() => interrupt(held.fiber)));
      yield* annotateCurrentSpan({
        "compaction.background.pending": pending,
        "compaction.background.wait_ms": (yield* currentTimeMillis) - waitStarted,
        "compaction.background.failed": isFailure(exit)
      });
      if (isFailure(exit)) return void 0;
      held.usage.forEach((usage) => addSpent(context.session.id, usage));
      return { ...exit.value, metadata: { keepID: held.keepID, ...exit.value.metadata } };
    });
    const due = (context, ceiling, estimate) => {
      const messages = context.messages;
      const last = messages.at(-1);
      if (last?.type === "compaction" && last.status === "completed") return false;
      const measured = messages.findLastIndex((message) => hasMeasuredPrompt(message, context.model.ref));
      if (measured < messages.findLastIndex(isNativeCompaction)) return false;
      return total(estimate ?? estimatePrompt(context)) >= ceiling;
    };
    const summarize = fnUntraced(function* (trigger, budget, keep, background) {
      const context = trigger.context;
      const messages = background?.messages ?? context.messages;
      const split = splitConversation(messages, keep);
      if (split === void 0) return yield* fail(NOTHING_TO_COMPACT);
      const keepID = background ? void 0 : split.keepID;
      const previous = previousCompaction(messages);
      const prompt = buildPrompt(
        previous !== void 0,
        previous?.summary.includes(LEGACY_HEADING) ?? false,
        yield* flags.enabled("compaction_jobs")
      );
      const headings = SUMMARY_TEMPLATE.split("\n").filter((line) => line.startsWith("##"));
      const filled = (text) => text.split("\n").some((line) => headings.includes(line.trim()));
      const prepared = yield* prepare(context, messages, budget);
      const measured = trigger.reason === "overflow" ? void 0 : measuredPrompt({ ...context, messages });
      const send = (request, size) => gen(function* () {
        const prompted = fitOutput(
          { ...request, messages: [...request.messages, Message.user(prompt)] },
          context.model.limit,
          size && { ...size, estimated: size.estimated + estimate(prompt) }
        );
        const reply = yield* stream(context, prompted, prepared.options, background);
        if (filled(reply.text)) return reply;
        const nudged = fitOutput(
          { ...prompted, messages: [...prompted.messages, Message.user(NUDGE)] },
          context.model.limit,
          size && { ...size, estimated: size.estimated + estimate(prompt) + estimate(NUDGE) }
        );
        const retry = yield* stream(context, nudged, prepared.options, background);
        if (filled(retry.text)) return retry;
        return yield* fail({
          error: {
            type: "compaction.failed",
            message: retry.text.trim() ? "Compaction summary did not match the required template" : "Compaction produced no summary"
          }
        });
      });
      const overhead = estimate(prompt) + estimate(NUDGE);
      const fit = trigger.reason === "overflow" ? budget : Math.max(budget, summaryRoom(context.model.limit, prepared.request.maxTokens));
      const result = yield* deliver(
        trigger,
        prepared,
        budget - overhead,
        send,
        {
          fit: fit - overhead,
          history: withoutTail(prepared.request, keepID),
          measured,
          // The provider just rejected this conversation, so sending it unchanged again would be rejected too.
          text: trigger.reason === "overflow"
        },
        background
      );
      if (!keepID) return result;
      return { ...result, metadata: { keepID, ...result.metadata } };
    });
    const compactNatively = fnUntraced(function* (trigger, budget, keep) {
      const context = trigger.context;
      if (!context.messages.some(messageToText)) return yield* fail(NOTHING_TO_COMPACT);
      const unsupported = (message) => fail({ error: { type: "provider.unsupported-operation", message } });
      const prepared = yield* prepare(context, context.messages, budget, "session");
      const toResult = (window, usage) => spend(context.session.id, usage && record(usage, context.model.cost)).pipe(
        as({
          text: "",
          // Plain JSON, not the schema encoder: provider metadata can hold undefined entries, which it rejects.
          native: { messages: JSON.parse(JSON.stringify(window)) }
        })
      );
      const send = (request) => {
        if (ai.canCompact(request, { mechanism: "trigger" })) {
          return gen(function* () {
            const history = yield* load(db, context.session.id, "local").pipe(orDie);
            const retained = recentUserMessages(history, context.model, keep);
            const response = yield* llm.compact(request, { ...prepared.options, mechanism: "trigger" });
            return yield* toResult([...retained, Message.assistant(response.checkpoint)], response.usage);
          });
        }
        if (ai.canCompact(request)) {
          return llm.compact(request, { mechanism: "endpoint", http: prepared.options.http }).pipe(flatMap((response) => toResult(response.replacement, response.usage)));
        }
        return unsupported(`Native compaction is not supported for ${request.model.provider}/${request.model.route.id}`);
      };
      return yield* deliver(trigger, prepared, budget, send);
    });
    const deliver = fnUntraced(function* (trigger, prepared, target, send, shrink = {
      fit: target,
      history: prepared.request
    }, background) {
      const context = trigger.context;
      if (prepared.event.result) return yield* fromHook(context, prepared.event.result, background);
      const policy$1 = yield* policy(context.session.id);
      let rejections = 0;
      let rejected;
      let asText = shrink.text ?? false;
      let fit = shrink.fit;
      while (true) {
        const measured = rejections === 0 ? shrink.measured : void 0;
        const unchanged = asText ? void 0 : (measured ? total(measured) : estimateRequest(prepared.request)) <= fit ? prepared.request : estimateRequest(shrink.history) <= target ? shrink.history : void 0;
        const request = unchanged ?? flattenAndDropOldest(shrink.history, context, target) ?? (rejections > 0 ? void 0 : asText ? flattenAndDropOldest(shrink.history, context, Number.POSITIVE_INFINITY) : shrink.history);
        if (!request) {
          return yield* fail({
            error: {
              type: "compaction.failed",
              message: "The compaction request cannot be reduced further without losing the latest exchange or checkpoint"
            }
          });
        }
        const size = request === prepared.request ? measured : void 0;
        const attempt = yield* result(send(request, size));
        if (isSuccess(attempt)) return attempt.success;
        const cause = attempt.failure;
        if (!(cause instanceof AIError)) return yield* fail(cause);
        const error = toSessionError(cause);
        const tooLarge = cause.reason._tag === "InvalidRequest" && cause.reason.classification === "payload-too-large";
        if (tooLarge && (request === prepared.request || request === shrink.history)) {
          asText = true;
          continue;
        }
        if (tooLarge || isContextOverflowFailure(cause)) {
          const step = SHRINK_STEPS[rejections];
          if (step === void 0) return yield* fail({ error });
          rejected ??= size ? total(size) : estimateRequest(request);
          if (size || request === shrink.history) asText = true;
          target = Math.floor(rejected * step);
          fit = target;
          rejections++;
          continue;
        }
        const decision = yield* policy$1({
          cause,
          error,
          agent: context.agent.id,
          model: context.model.ref,
          hook: prepared.retry,
          retry: isRetryable(cause)
        });
        if (!decision.retry) return yield* fail({ error });
        yield* sleep(decision.delay);
      }
    });
    const flattenAndDropOldest = (request, context, target) => {
      const previous = previousCompaction(context.messages);
      const end = request.messages.findLastIndex(
        (message) => previous !== void 0 && message.id === previous.id || message.content.some((part) => part.type === "compaction")
      ) + 1;
      const summary = previous !== void 0 && !isNativeCompaction(previous) ? previous : void 0;
      const lead = summary ? toLLMMessages([{ ...summary, metadata: { ...summary.metadata, recent: "" } }], context.model.ref) : request.messages.slice(0, end);
      const recent = summary ? kept(summary) : "";
      const exchanges = [
        ...recent ? [TRANSCRIPT_LEVELS.map((level) => level === OMITTED ? "" : recent)] : [],
        ...request.messages.slice(end).reduce((groups, message) => {
          if (message.role === "user" || groups.length === 0) groups.push([message]);
          else groups[groups.length - 1].push(message);
          return groups;
        }, []).map(
          (group) => TRANSCRIPT_LEVELS.map(
            (level) => group.map((message) => flattenMessage(message, level)).filter(Boolean).join("\n")
          )
        ).filter((renders) => renders[0])
      ];
      if (exchanges.length === 0) return void 0;
      const note = (omitted2) => omitted2 ? `[${omitted2} older ${omitted2 === 1 ? "exchange" : "exchanges"} omitted]

` : "";
      const size = (text2) => text2 ? estimate(text2) + 1 : 0;
      const room = target - estimateRequest({ system: request.system, tools: [], messages: lead }) - estimate(note(exchanges.length));
      const levels = exchanges.map(() => 0);
      let total2 = exchanges.reduce((sum, renders) => sum + size(renders[0]), 0);
      const newest = exchanges.length - 1;
      for (const level of TRANSCRIPT_LEVELS.slice(1)) {
        for (let index = 0; index < exchanges.length && total2 > room; index++) {
          if (index === newest && !exchanges[index][level]) continue;
          total2 += size(exchanges[index][level]) - size(exchanges[index][levels[index]]);
          levels[index] = level;
        }
      }
      if (total2 > room) return void 0;
      const omitted = levels.filter((level, index) => !exchanges[index][level]).length;
      const text = exchanges.map((renders, index) => renders[levels[index]]).filter(Boolean).join("\n\n");
      return { ...request, tools: [], messages: [...lead, Message.user(note(omitted) + text)] };
    };
    const stream = (context, request, options, background) => {
      const sessionID = context.session.id;
      const unusable = (error) => fail({ error });
      return llm.stream(request, options).pipe(
        runFoldEffect(
          () => ({ text: "" }),
          (streamed, event) => {
            if (LLMEvent.is.textDelta(event)) {
              const next = { ...streamed, text: streamed.text + event.text };
              if (background) return succeed(next);
              return bus.publish(Compaction.Delta, { sessionID, text: event.text }).pipe(as(next));
            }
            if (!LLMEvent.is.finish(event)) return succeed(streamed);
            return spend(sessionID, record(event.usage, context.model.cost), background?.usage).pipe(
              andThen(() => {
                switch (event.reason) {
                  case "unknown":
                    return fail(
                      new AIError({
                        reason: new InvalidProviderOutputError({
                          message: "The provider response ended with an unknown finish reason.",
                          classification: "incomplete-stream"
                        })
                      })
                    );
                  case "error":
                    return fail(
                      new AIError({ reason: new UnknownProviderError({ message: "Compaction generation failed" }) })
                    );
                  case "length":
                    return unusable({
                      type: "compaction.failed",
                      message: "Compaction summary reached the output token limit"
                    });
                  case "content-filter":
                    return unusable(contentFilterError("Compaction summary was blocked by the provider", event.detail));
                  default:
                    return succeed(streamed);
                }
              })
            );
          }
        )
      );
    };
    const prepare = (context, messages, budget, webSocket) => {
      const base = transcript(context, messages);
      return requests.compaction({
        session: context.session,
        agent: context.agent.id,
        model: context.model,
        tools: context.tools,
        system: base.system,
        messages: base.messages,
        webSocket,
        inputTokens: { measured: budget, estimated: 0 }
      });
    };
    const fromHook = (context, supplied, background) => {
      const usage = supplied.tokens && {
        tokens: supplied.tokens,
        cost: calculateCost(context.model.cost, supplied.tokens)
      };
      return spend(context.session.id, usage, background?.usage).pipe(
        as({
          text: supplied.summary,
          native: supplied.native,
          metadata: supplied.metadata
        })
      );
    };
    const spent = /* @__PURE__ */ new Map();
    const addSpent = (sessionID, usage) => {
      const total2 = spent.get(sessionID);
      spent.set(sessionID, total2 ? add(total2, usage) : usage);
    };
    const spend = (sessionID, usage, record = (recorded) => addSpent(sessionID, recorded)) => gen(function* () {
      if (!usage) return;
      record(usage);
      yield* bus.publish(UsageRecorded, { sessionID, source: "compaction", ...usage });
    });
    const publish = fnUntraced(function* (trigger, outcome) {
      const context = trigger.context;
      const sessionID = context.session.id;
      const reason = trigger.reason === "manual" ? "manual" : "auto";
      const usage = spent.get(sessionID);
      if ("error" in outcome) {
        yield* bus.publish(Compaction.Failed, {
          sessionID,
          reason,
          inputID: trigger.reason === "manual" ? trigger.inputID : void 0,
          error: outcome.error,
          ...usage
        });
        return { status: "failed", error: outcome.error };
      }
      const lists = (yield* flags.enabled("compaction_jobs")) ? {
        subagents: yield* collect$1(store, jobs, sessionID),
        background: yield* collect(jobs, sessionID)
      } : {};
      const listed = Object.fromEntries(Object.entries(lists).filter(([, items]) => items.length > 0));
      const metadata = Object.keys(listed).length > 0 ? { ...listed, ...outcome.metadata } : outcome.metadata;
      yield* bus.publish(
        Compaction.Ended,
        {
          sessionID,
          reason,
          model: context.model.ref,
          native: outcome.native,
          text: outcome.text,
          ...usage
        },
        { metadata }
      );
      return { status: "completed" };
    });
    return Service.of({
      transform: state.transform,
      reload: state.reload,
      // A manual compaction settles through its `/compact` inbox item, which the runner owns.
      compact: (trigger) => compact(trigger).pipe(
        onInterrupt(
          () => trigger.reason === "manual" ? void_ : publish(trigger, { error: { type: "compaction.interrupted", message: "Compaction was interrupted" } })
        ),
        ensuring(sync(() => spent.delete(trigger.context.session.id)))
      ),
      precompute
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
    node$9
  ]
});
const heldIndex = (held, context) => {
  if (held.firstID !== context.messages[0]?.id) return -1;
  return context.messages.findIndex((message) => message.id === held.keepID);
};
const tailTokens = (context, index) => estimate(context.messages.slice(index).map(messageToText).filter(Boolean).join("\n\n"));
const tailLimit = (budget) => Math.floor(budget * PRECOMPUTED_TAIL_SHARE);
const promptTokens = (tokens) => tokens.input + tokens.cache.read + tokens.cache.write;
const DURATION_UNITS = { ms: 1, s: 1e3, m: 6e4, h: 36e5, d: 864e5 };
const cacheLifetime = (ttl) => {
  const match = ttl?.match(/^(\d+)(ms|s|m|h|d)$/);
  return match ? Number(match[1]) * DURATION_UNITS[match[2]] : CACHE_LIFETIME;
};
const previousCompaction = (messages) => {
  const [first] = messages;
  return first?.type === "compaction" && first.status === "completed" ? first : void 0;
};
const transcript = (context, messages) => baseTranscript({
  agent: context.agent.info,
  model: context.model,
  tools: context.tools,
  initial: context.initial,
  messages
});
const splitConversation = (messages, keep) => {
  const entries = messages.flatMap((message) => {
    const text = messageToText(message);
    return text ? [{ message, text }] : [];
  });
  if (entries.length === 0) return void 0;
  const first = entries[recentStart(entries, keep, previousCompaction(messages))];
  return {
    keepID: first?.message.id
  };
};
const withoutTail = (request, from) => {
  const index = from === void 0 ? -1 : request.messages.findIndex((message) => message.id === from);
  if (index < 0) return request;
  return { ...request, messages: request.messages.slice(0, index) };
};
const recentStart = (entries, keep, previous) => {
  const start = oldestToDrop(entries, (entry) => estimate(entry.text) + 1, keep);
  if (start > 0) return start;
  const latestUser = entries.findLastIndex((entry) => entry.message.type === "user");
  if (latestUser > 0) return latestUser;
  return previous && kept(previous) ? 0 : entries.length;
};
const oldestToDrop = (items, size, budget) => {
  let total2 = 0;
  let start = items.length;
  while (start > 0) {
    const next = total2 + size(items[start - 1]);
    if (next > budget) break;
    total2 = next;
    start--;
  }
  return start;
};
const flattenMessage = (message, level) => {
  if (message.role === "system" || level === OMITTED) return "";
  if (level >= USER_ONLY && message.role !== "user") return "";
  return message.content.flatMap((part) => {
    if (part.type === "text") {
      if (!part.text) return [];
      const text = level >= USER_ONLY ? clip(part.text) : part.text;
      return [`[${message.role === "user" ? "User" : "Assistant"}]: ${text}`];
    }
    if (level >= USER_ONLY) return [];
    if (part.type === "media") return [`[${part.media.mediaType} omitted]`];
    if (part.type === "tool-call") {
      const input = JSON.stringify(part.input) ?? "";
      return [`[Assistant tool call]: ${part.name}(${level >= OUTPUTS_REMOVED ? clip(input) : input})`];
    }
    if (part.type !== "tool-result") return [];
    const result = part.result;
    const label = result.type === "error" ? "Tool error" : "Tool result";
    if (level >= OUTPUTS_REMOVED) return [`[${label} omitted]`];
    const output = result.type === "content" ? serializeToolContent(result.value) : typeof result.value === "string" ? result.value : JSON.stringify(result.value) ?? "";
    return [`[${label}]: ${level >= OUTPUTS_CLIPPED ? clip(output) : output}`];
  }).join("\n");
};
const clip = (value) => {
  if (value.length <= TRANSCRIPT_CLIP) return value;
  const chars = Array.from(value);
  if (chars.length <= TRANSCRIPT_CLIP) return value;
  const half = TRANSCRIPT_CLIP / 2;
  const omitted = chars.length - TRANSCRIPT_CLIP;
  return `${chars.slice(0, half).join("")}
[… ${omitted} characters omitted …]
${chars.slice(-half).join("")}`;
};
const recentUserMessages = (messages, model, keep) => {
  const users = messages.filter((message) => message.type === "user").map((message) => ({ ...message, skills: void 0 }));
  const sendable = boundImages(
    unsupportedParts(toLLMMessages(users, model.ref), model.capabilities)
  );
  return sendable.slice(oldestToDrop(sendable, estimateMessage, keep));
};
const total = (estimate) => estimate.measured + estimate.estimated;
const estimatePrompt = (context) => {
  const anchorIndex = context.messages.findLastIndex((message) => hasMeasuredPrompt(message, context.model.ref));
  const anchor = context.messages[anchorIndex];
  const base = transcript(context, context.messages.slice(Math.max(0, anchorIndex)));
  const sent = boundImages(
    unsupportedParts(base.messages, context.model.capabilities)
  );
  const unmeasured = sent.filter((message) => message.role !== "assistant" || message.id !== anchor?.id);
  if (anchor?.type !== "assistant" || !anchor.tokens)
    return {
      measured: 0,
      estimated: estimateRequest({ system: base.system, tools: context.tools.definitions, messages: unmeasured })
    };
  const tokens = anchor.tokens;
  return {
    measured: tokens.input + tokens.cache.read + tokens.cache.write + tokens.output + tokens.reasoning,
    estimated: unmeasured.reduce((sum, message) => sum + estimateMessage(message), 0)
  };
};
const calculateCeiling = (limit, buffer) => {
  const window = inputWindow(limit);
  if (window <= 0) return Number.POSITIVE_INFINITY;
  const tokens = typeof buffer === "string" ? Math.round(window * Number.parseFloat(buffer) / 100) : buffer;
  if (tokens !== void 0 && tokens < window) return window - tokens;
  return window - Math.max(Math.floor(window * RESERVE_SHARE), window >= 2 * RESERVE_MIN ? RESERVE_MIN : 0);
};
const summaryRoom = (limit, output = RESERVE_MIN) => Math.max(0, inputWindow(limit) - Math.min(RESERVE_MIN, output));
const inputWindow = (limit) => limit.input && limit.context ? Math.min(limit.input, limit.context) : limit.input || limit.context;
const hasMeasuredPrompt = (message, model) => message.type === "assistant" && message.model.providerID === model.providerID && !message.error && message.tokens !== void 0 && promptTokens(message.tokens) > 0;
const measuredPrompt = (context) => {
  const anchor = context.messages.findLast((message) => hasMeasuredPrompt(message, context.model.ref));
  if (anchor?.type !== "assistant" || anchor.model.id !== context.model.ref.id || anchor.model.variant !== context.model.ref.variant || anchor.agent !== context.agent.id)
    return void 0;
  return estimatePrompt(context);
};
const fitOutput = (request, limit, size) => {
  const current = request.maxTokens;
  if (current === void 0) return request;
  const input = size ?? { measured: 0, estimated: estimateRequest(request) };
  const maxTokens = Math.min(
    current,
    Math.max(
      outputLimit(limit, input),
      Math.min(SUMMARY_OUTPUT_FLOOR, outputLimit(limit, { measured: total(input), estimated: 0 }))
    )
  );
  if (maxTokens === current) return request;
  return { ...request, maxTokens };
};
const estimateRequest = (request) => request.system.reduce((sum, part) => sum + estimate(part.text), 0) + request.tools.reduce((sum, tool) => sum + estimateTool(tool), 0) + request.messages.reduce((sum, message) => sum + estimateMessage(message), 0);
const estimateTool = (tool) => {
  if (tool.type === "tool") return estimate(tool.name + tool.description + JSON.stringify(tool.inputSchema));
  return estimate(tool.name + (tool.description ?? "")) + tool.tools.reduce((sum, entry) => sum + estimateTool(entry), 0);
};
const estimateMessage = (message) => message.content.reduce((sum, part) => sum + estimatePart(part), 0);
const estimatePart = (part) => {
  if (part.type === "compaction") return estimate(part.text ?? "");
  if (part.type === "effort") return 0;
  if (part.type === "text" || part.type === "reasoning") return estimate(part.text);
  if (part.type === "media") return estimateMedia(part.media.mediaType);
  if (part.type === "tool-call") return estimate(part.name + (JSON.stringify(part.input) ?? ""));
  if (part.result.type === "content")
    return part.result.value.reduce(
      (sum, content) => sum + (content.type === "text" ? estimate(content.text) : estimateMedia(content.mime)),
      0
    );
  const value = part.result.value;
  return estimate(typeof value === "string" ? value : JSON.stringify(value) ?? "");
};
const estimateMedia = (mime) => {
  const type = mime.toLowerCase();
  if (type.startsWith("image/")) return IMAGE_TOKEN_ESTIMATE;
  if (type === "application/pdf") return PDF_TOKEN_ESTIMATE;
  return 0;
};

export { Service, buildPrompt, estimatePrompt, layer, node, recentUserMessages };
