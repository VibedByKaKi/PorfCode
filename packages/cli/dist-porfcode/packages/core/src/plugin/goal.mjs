import * as GoalPlugin from "./goal.mjs";
import '../../../ai/src/decision.mjs';
import '../../../ai/src/embedding.mjs';
import '../../../ai/src/image.mjs';
import '../../../ai/src/route/media.mjs';
import '../../../ai/src/schema/ids.mjs';
import '../../../ai/src/schema/options.mjs';
import { Message } from '../../../ai/src/schema/messages.mjs';
import '../../../ai/src/schema/events.mjs';
import '../../../ai/src/schema/errors.mjs';
import '../../../ai/src/route/client.mjs';
import '../../../ai/src/utils/json.mjs';
import '../../../ai/src/protocols/shared.mjs';
import '../../../ai/src/speech.mjs';
import '../../../ai/src/transcription.mjs';
import '../../../ai/src/video.mjs';
import '../../../ai/src/ai.mjs';
import '../../../ai/src/route/executor.mjs';
import '../../../ai/src/media.mjs';
import '../../../ai/src/generation.mjs';
import { isContextOverflowFailure } from '../../../ai/src/provider-error.mjs';
import { define } from '../../../plugin/src/effect/plugin.mjs';
import { State, Definition } from '../../../schema/src/goal.mjs';
import { ID } from '../../../schema/src/session.mjs';
import { isExactRootFallback } from '../../../util/src/session-title-fallback.mjs';
import { scanAll } from '../kv.mjs';
import CONTINUATION from './goal/continuation.txt.mjs';
import JUDGE from './goal/judge.txt.mjs';
import KICKOFF from './goal/kickoff.txt.mjs';
import REMINDER from './goal/reminder.txt.mjs';
import { minutes, toMinutes } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';
import { decodeUnknownOption, Struct, String, optionalKey, Literals, fromJsonString } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, map, orDie, catchCause, logWarning, catchIf, succeed, interrupt, andThen, void as void_, forkScoped, gen, forEach, option, fail, asVoid, flatMap, sleep } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { getOrUndefined, isNone } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { currentTimeMillis } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';
import { hasInterruptsOnly } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';
import { make, size, has, remove, run } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/FiberMap.mjs';
import { runForEach } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { toEpochMillis } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/DateTime.mjs';

const MAX_OBJECTIVE = 4e3;
const MAX_ROUNDS = 50;
const MAX_STALLS = 3;
const WAIT_LIMIT = minutes(30);
let processBoot;
const boot = () => processBoot ??= crypto.randomUUID();
const decodeState = decodeUnknownOption(State);
const PREFIX = "session:";
const Verdict = Struct({
  verdict: Literals(["done", "continue", "blocked", "paused", "wait"]),
  reason: String,
  next_step: optionalKey(String)
});
const decodeVerdict = decodeUnknownOption(fromJsonString(Verdict));
const USAGE = "Usage: /goal <objective> | pause | resume | clear";
const Plugin = define({
  id: "opencode.goal",
  effect: fn(function* (ctx) {
    const read = fn("GoalPlugin.read")(function* (sessionID) {
      return getOrUndefined(decodeState(yield* ctx.storage.get(PREFIX + sessionID)));
    });
    const rpc = yield* ctx.rpc.register(Definition, {
      get: (input) => read(input.sessionID).pipe(map((goal) => goal ?? null))
    }).pipe(orDie);
    const write = fn("GoalPlugin.write")(function* (sessionID, goal) {
      yield* goal ? ctx.storage.set(PREFIX + sessionID, goal) : ctx.storage.remove(PREFIX + sessionID);
      yield* rpc.events.emit("changed", { sessionID, goal: goal ?? null }).pipe(catchCause((cause) => logWarning("failed to publish a goal change", { sessionID, cause })));
    });
    const replace = fn("GoalPlugin.replace")(function* (sessionID, expected, next) {
      const current = yield* read(sessionID);
      if (current?.id !== expected.id || current.updatedAt !== expected.updatedAt || current.status !== expected.status)
        return false;
      yield* write(sessionID, next);
      return true;
    });
    const settle = fn("GoalPlugin.settle")(function* (sessionID, goal, status, reason) {
      yield* replace(sessionID, goal, { ...goal, status, reason, updatedAt: yield* currentTimeMillis });
    });
    const pauseActive = (sessionID, reason) => read(sessionID).pipe(
      flatMap((goal) => goal?.status === "active" ? settle(sessionID, goal, "paused", reason) : void_)
    );
    const compacted = /* @__PURE__ */ new Map();
    const usedTools = fn("GoalPlugin.usedTools")(function* (sessionID, goalID) {
      const messages = yield* ctx.session.context({ sessionID });
      const start = messages.findLastIndex(
        (message) => (message.type === "synthetic" || message.type === "user") && message.metadata?.goalID === goalID
      );
      return start === -1 || messages.slice(start + 1).some((message) => message.type === "assistant" && message.content.some((part) => part.type === "tool"));
    });
    const judge = fn("GoalPlugin.judge")(function* (sessionID, goal, shells) {
      const prompt = render(JUDGE, {
        objective: escape(goal.objective),
        background: shells.length === 0 ? "No background shells are running." : [
          "Background shells still running:",
          ...shells.map((command) => `- ${command}`),
          "",
          'Answer "wait" only when the goal needs the result of one of these shells. Never wait for a long-running server such as a dev server.'
        ].join("\n"),
        wait: shells.length === 0 ? "" : '{"verdict":"wait","reason":"<the running shell whose result the goal needs>"}\n'
      });
      const attempt = ctx.session.generate({ sessionID, prompt }).pipe(
        map((result) => {
          const verdict = parseVerdict(result.text);
          return verdict?.verdict === "wait" && shells.length === 0 ? void 0 : verdict;
        }),
        // The reviewer runs right after the last step, before the next step's automatic compaction, so a long final
        // step can leave more history than the model takes.
        catchIf(isContextOverflowFailure, () => succeed("overflow"))
      );
      const first = yield* attempt;
      if (first !== void 0) return first;
      return yield* attempt;
    });
    const idle = fn("GoalPlugin.idle")(function* (sessionID, background) {
      const goal = yield* read(sessionID);
      if (goal?.status !== "active") return;
      if (goal.boot !== boot())
        return yield* settle(sessionID, goal, "paused", "The server restarted while the goal was active");
      if (background.some(
        (work) => (work.kind === "subagent" || work.kind === "image" || work.kind === "video" || work.kind === "codemode") && work.sessionID === sessionID
      ))
        return;
      if (goal.rounds >= goal.maxRounds)
        return yield* settle(sessionID, goal, "paused", `Reached the limit of ${goal.maxRounds} rounds`);
      const shells = background.flatMap(
        (work) => work.kind === "shell" && work.sessionID === sessionID ? [work.command] : []
      );
      const verdict = yield* judge(sessionID, goal, shells);
      if (verdict !== "overflow") compacted.delete(sessionID);
      const latest = yield* read(sessionID);
      if (latest?.id !== goal.id || latest.status !== "active") return;
      if (verdict === "overflow") {
        const key = `${latest.id}:${latest.rounds}`;
        if (compacted.get(sessionID) === key) {
          compacted.delete(sessionID);
          return yield* settle(sessionID, latest, "paused", "The goal reviewer's request is too large for the model");
        }
        compacted.set(sessionID, key);
        yield* ctx.session.compact({ sessionID });
        return;
      }
      if (verdict === void 0)
        return yield* settle(sessionID, latest, "paused", "The goal reviewer gave no usable verdict");
      if (verdict.verdict === "wait") return;
      if (verdict.verdict === "done") return yield* settle(sessionID, latest, "complete", verdict.reason);
      if (verdict.verdict !== "continue") return yield* settle(sessionID, latest, "paused", verdict.reason);
      const stalled = sameReason(latest.reason, verdict.reason) || !(yield* usedTools(sessionID, latest.id));
      const stalls = stalled ? (latest.stalls ?? 0) + 1 : 0;
      if (stalls >= MAX_STALLS)
        return yield* settle(sessionID, latest, "paused", `Not making progress: ${verdict.reason}`);
      const next = {
        ...latest,
        rounds: latest.rounds + 1,
        stalls,
        reason: verdict.reason,
        updatedAt: yield* currentTimeMillis
      };
      if (!(yield* replace(sessionID, latest, next))) return;
      yield* ctx.session.synthetic({
        sessionID,
        text: continuation(next, [verdict.reason, verdict.next_step && `Next step: ${verdict.next_step}`]),
        metadata: { source: "goal", goalID: next.id }
      });
    });
    yield* ctx.session.hook(
      "experimental.idle",
      (event) => idle(event.sessionID, event.background).pipe(
        catchCause(
          (cause) => hasInterruptsOnly(cause) ? interrupt : logWarning("goal continuation failed", { sessionID: event.sessionID, cause }).pipe(
            andThen(pauseActive(event.sessionID, "The goal stopped after an error")),
            catchCause(() => void_)
          )
        )
      )
    );
    yield* ctx.session.hook(
      "context",
      (event) => read(event.sessionID).pipe(
        map((goal) => {
          if (goal?.status !== "active") return;
          const objective = objectiveBlock(goal.objective);
          if (event.messages.some((message) => message.role === "user" && textOf(message).includes(objective))) return;
          event.messages.splice(
            Math.min(1, event.messages.length),
            0,
            Message.user(render(REMINDER, { objective: escape(goal.objective) }))
          );
        }),
        catchCause((cause) => logWarning("failed to remind the model of the goal", { cause }))
      )
    );
    const timers = yield* make();
    const watch = (sessionID) => read(sessionID).pipe(
      flatMap(
        (goal) => goal?.status !== "active" ? void_ : run(
          timers,
          sessionID,
          sleep(WAIT_LIMIT).pipe(
            andThen(
              settle(
                sessionID,
                goal,
                "paused",
                `Nothing ran for ${toMinutes(WAIT_LIMIT)} minutes while the goal waited on background work`
              )
            ),
            catchCause(
              (cause) => logWarning("failed to pause a waiting goal", { sessionID, cause })
            )
          )
        ).pipe(asVoid)
      )
    );
    const touch = fn("GoalPlugin.touch")(function* (sessionID) {
      if ((yield* size(timers)) === 0) return;
      let current = (yield* ctx.session.get({ sessionID })).parentID;
      while (current !== void 0) {
        if (yield* has(timers, current)) return yield* watch(current);
        current = (yield* ctx.session.get({ sessionID: current })).parentID;
      }
    });
    yield* ctx.event.subscribe({
      types: [
        "session.execution.started",
        "session.execution.succeeded",
        "session.execution.interrupted",
        "session.execution.failed",
        "session.step.started",
        "session.step.ended",
        "session.deleted"
      ]
    }).pipe(
      runForEach((event) => {
        const sessionID = event.data.sessionID;
        if (event.type === "session.deleted")
          return remove(timers, sessionID).pipe(andThen(ctx.storage.remove(PREFIX + sessionID)));
        if (event.type === "session.step.started" || event.type === "session.step.ended")
          return touch(sessionID).pipe(
            catchCause((cause) => logWarning("failed to note goal activity", { sessionID, cause }))
          );
        if (event.type === "session.execution.started") return remove(timers, sessionID);
        if (event.type === "session.execution.succeeded")
          return watch(sessionID).pipe(
            catchCause((cause) => logWarning("failed to watch a waiting goal", { sessionID, cause }))
          );
        if (event.type === "session.execution.interrupted" && event.data.reason !== "user") return void_;
        const reason = event.type === "session.execution.failed" ? `The session failed: ${event.data.error.message}` : "Stopped by the user";
        return pauseActive(event.data.sessionID, reason).pipe(
          catchCause(
            (cause) => logWarning("failed to pause goal", { sessionID: event.data.sessionID, cause })
          )
        );
      }),
      forkScoped({ startImmediately: true })
    );
    yield* gen(function* () {
      const stored = yield* scanAll(ctx.storage, PREFIX, 100);
      yield* forEach(
        stored,
        (entry) => gen(function* () {
          const session = yield* ctx.session.get({ sessionID: ID.make(entry.key.slice(PREFIX.length)) }).pipe(option);
          if (isNone(session)) return yield* ctx.storage.remove(entry.key);
          const goal = getOrUndefined(decodeState(entry.value));
          if (goal?.status !== "active" || goal.boot === boot()) return;
          yield* settle(session.value.id, goal, "paused", "The server restarted while the goal was active");
        }),
        { discard: true }
      );
    }).pipe(
      catchCause((cause) => logWarning("failed to pause goals left by an earlier process", { cause })),
      forkScoped({ startImmediately: true })
    );
    yield* ctx.command.transform((editor) => {
      editor.add({
        name: "goal",
        description: "keep working until an objective is met [pause|resume|clear]",
        execute: (input) => gen(function* () {
          const text = unquote(input.prompt.text.trim());
          const control = text.toLowerCase();
          const goal = yield* read(input.sessionID);
          if (text === "") return yield* fail(new Error(goal ? `${describe(goal)}
${USAGE}` : USAGE));
          if (control === "pause") {
            if (goal?.status !== "active") return yield* fail(new Error("No active goal to pause."));
            return yield* write(input.sessionID, {
              ...goal,
              status: "paused",
              reason: "Paused by the user",
              updatedAt: yield* currentTimeMillis
            });
          }
          if (control === "resume") {
            if (goal?.status !== "paused") return yield* fail(new Error("No paused goal to resume."));
            const resumed = {
              id: goal.id,
              objective: goal.objective,
              status: "active",
              // The resume continuation is the first round of the new budget.
              rounds: 1,
              maxRounds: goal.maxRounds,
              boot: boot(),
              updatedAt: yield* currentTimeMillis
            };
            yield* write(input.sessionID, resumed);
            return yield* ctx.session.synthetic({
              sessionID: input.sessionID,
              text: continuation(resumed, ["The user resumed the goal."]),
              metadata: { source: "goal", goalID: resumed.id }
            });
          }
          if (control === "clear") {
            if (!goal) return yield* fail(new Error("No goal is set."));
            return yield* write(input.sessionID, void 0);
          }
          if (text.length > MAX_OBJECTIVE)
            return yield* fail(
              new Error(`A goal objective is limited to ${MAX_OBJECTIVE} characters (got ${text.length}).`)
            );
          const created = {
            id: crypto.randomUUID(),
            objective: text,
            status: "active",
            rounds: 0,
            maxRounds: MAX_ROUNDS,
            boot: boot(),
            updatedAt: yield* currentTimeMillis
          };
          yield* write(input.sessionID, created);
          const session = yield* ctx.session.get({ sessionID: input.sessionID });
          if (isExactRootFallback({
            title: session.title,
            time: { created: toEpochMillis(session.time.created) }
          }))
            yield* ctx.session.update({ sessionID: input.sessionID, title: truncate(text, 60) });
          const kickoff = render(KICKOFF, { objective: escape(text) });
          const metadata = { source: "goal", goalID: created.id };
          const attached = [input.prompt.files, input.prompt.agents, input.prompt.skills].some(
            (items) => items !== void 0 && items.length > 0
          );
          if (attached)
            return yield* ctx.session.prompt({
              ...input.prompt,
              sessionID: input.sessionID,
              text: kickoff,
              metadata,
              delivery: input.delivery
            });
          yield* ctx.session.synthetic({
            sessionID: input.sessionID,
            text: kickoff,
            description: `Goal: ${truncate(text, 120)}`,
            metadata,
            delivery: input.delivery
          });
        }).pipe(asVoid)
      });
    });
  })
});
function continuation(goal, feedback) {
  return render(CONTINUATION, {
    objective: escape(goal.objective),
    feedback: feedback.filter(Boolean).join("\n")
  });
}
function objectiveBlock(objective) {
  return `<untrusted_objective>
${escape(objective)}
</untrusted_objective>`;
}
function textOf(message) {
  return message.content.flatMap((part) => part.type === "text" ? [part.text] : []).join("\n");
}
function sameReason(previous, next) {
  const normalize = (text) => text.trim().toLowerCase().replace(/\s+/g, " ");
  return previous !== void 0 && normalize(previous) === normalize(next);
}
function describe(goal) {
  const status = goal.status === "active" ? "Goal active" : goal.status === "paused" ? "Goal paused" : "Goal achieved";
  return [`${status}: ${goal.objective}`, goal.reason].filter(Boolean).join("\n");
}
function parseVerdict(text) {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end < start) return void 0;
  return getOrUndefined(decodeVerdict(text.slice(start, end + 1)));
}
function unquote(text) {
  const quoted = /^(["'“‘])([\s\S]*)(["'”’])$/.exec(text);
  if (!quoted) return text;
  const pairs = { '"': '"', "'": "'", "“": "”", "‘": "’" };
  return pairs[quoted[1] ?? ""] === quoted[3] ? (quoted[2] ?? "").trim() : text;
}
function render(template, values) {
  return template.replace(/\$\{(\w+)\}/g, (match, key) => values[key] ?? match);
}
function truncate(text, length) {
  const line = text.replace(/\s+/g, " ");
  return line.length > length ? `${line.slice(0, length - 1)}…` : line;
}
function escape(text) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

export { MAX_OBJECTIVE, MAX_ROUNDS, MAX_STALLS, Plugin, WAIT_LIMIT };
