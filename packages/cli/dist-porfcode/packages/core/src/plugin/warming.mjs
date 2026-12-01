import * as WarmingPlugin from "./warming.mjs";
import { define } from '../../../plugin/src/effect/plugin.mjs';
import { Warming } from '../../../schema/src/config/warming.mjs';
import { Service, latest } from '../config.mjs';
import { resolveModel } from './optimize.mjs';
import { decodeUnknownOption } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { minutes, times, isFinite, isGreaterThanOrEqualTo, isGreaterThan, zero, isLessThan, max, toMillis, millis } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';
import { taggedEnum } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Data.mjs';
import { fn, orElseSucceed, logWarning, sleep, timeoutOption, logInfo, catchCause, failCause, as, gen, forkScoped, orDie, andThen } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { getOrUndefined, isNone } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { make, remove, has, run } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/FiberMap.mjs';
import { currentTimeMillis } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';
import { await as _await, succeed, make as make$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Deferred.mjs';
import { hasInterruptsOnly } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';
import { runForEach } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';

const decodeWarming = decodeUnknownOption(Warming);
const defaults = {
  prompt: "This is a keep-alive request. Do not perform any work or use tools. Reply with exactly: OK",
  interval: "auto",
  duration: minutes(30)
};
const Decision = taggedEnum();
const fallbackInterval = minutes(4);
const fallbackTTL = minutes(5);
const Plugin = define({
  id: "opencode.warming",
  effect: fn(function* (ctx) {
    const config = yield* Service;
    const decide = fn("WarmingPlugin.decide")(function* (event) {
      const cache = (yield* resolveModel(ctx, event).pipe(orElseSucceed(() => void 0)))?.settings?.cache;
      const local = cache?.warming === void 0 ? void 0 : getOrUndefined(decodeWarming(cache.warming));
      if (cache?.warming !== void 0 && local === void 0)
        yield* logWarning("invalid cache.warming setting; using the top-level warming setting", {
          model: event.model
        });
      const global = latest(yield* config.entries(), "warming");
      if (!(local ?? global)) return Decision.Off();
      const settings = {
        ...defaults,
        ...typeof global === "object" ? global : {},
        ...typeof local === "object" ? local : {}
      };
      const { duration } = settings;
      const ttl = parseTTL(cache?.ttl);
      const interval = settings.interval === "auto" ? ttl ? times(ttl, 0.9) : fallbackInterval : settings.interval;
      if (settings.interval === "auto" && isFinite(duration) && isGreaterThanOrEqualTo(interval, duration))
        return Decision.CacheOutlivesWindow();
      const valid = isFinite(duration) && isGreaterThan(interval, zero) && isLessThan(interval, duration);
      if (valid)
        return Decision.Warm({
          settings: { ...settings, interval, ttl: ttl ?? max(fallbackTTL, interval) }
        });
      return Decision.InvalidInterval({ interval, duration });
    });
    const loops = yield* make();
    const running = /* @__PURE__ */ new Map();
    const outlived = /* @__PURE__ */ new Set();
    const warm = fn("WarmingPlugin.warm")(function* (sessionID, settings, sent) {
      const expires = sent + toMillis(settings.duration);
      while (true) {
        const due = Math.min(sent + toMillis(settings.interval), expires);
        yield* sleep(millis(due - (yield* currentTimeMillis)));
        if ((yield* currentTimeMillis) >= expires) return;
        const request = running.get(sessionID);
        if (request) {
          const remaining = sent + toMillis(settings.ttl) - (yield* currentTimeMillis);
          const ended = yield* _await(request).pipe(
            timeoutOption(millis(Math.max(0, remaining)))
          );
          if (isNone(ended)) return;
        }
        sent = yield* currentTimeMillis;
        yield* logInfo("warming session", { sessionID });
        const result = yield* ctx.session.generate({ sessionID, prompt: settings.prompt }).pipe(
          catchCause(
            (cause) => hasInterruptsOnly(cause) ? failCause(cause) : logWarning("failed to warm session", { sessionID, cause }).pipe(as(void 0))
          )
        );
        if (result && result.tokens.cache.read < result.tokens.cache.write)
          return yield* logInfo("stopped warming session after a cache miss", {
            sessionID,
            read: result.tokens.cache.read,
            write: result.tokens.cache.write
          });
      }
    });
    const hook = (tracked) => (event) => gen(function* () {
      const session = yield* ctx.session.get({ sessionID: event.sessionID }).pipe(orDie);
      if (session.parentID) return;
      if (tracked && !running.has(event.sessionID)) running.set(event.sessionID, yield* make$1());
      const stop = remove(loops, event.sessionID);
      yield* Decision.$match(yield* decide(event), {
        Warm: ({ settings }) => gen(function* () {
          if (text(event) === settings.prompt) return;
          outlived.delete(event.sessionID);
          if (!(yield* has(loops, event.sessionID)))
            yield* logInfo("scheduled session warming", {
              sessionID: event.sessionID,
              interval: settings.interval
            });
          yield* run(
            loops,
            event.sessionID,
            warm(event.sessionID, settings, yield* currentTimeMillis)
          );
        }),
        Off: () => stop,
        InvalidInterval: (decision) => logWarning("warming interval must be positive and shorter than a finite duration", {
          interval: decision.interval,
          duration: decision.duration
        }).pipe(andThen(stop)),
        CacheOutlivesWindow: () => gen(function* () {
          yield* stop;
          if (outlived.has(event.sessionID)) return;
          outlived.add(event.sessionID);
          yield* logInfo("not warming: the prompt cache outlives the warming window", {
            sessionID: event.sessionID,
            model: event.model
          });
        })
      });
    });
    yield* ctx.session.hook("context", hook(true));
    yield* ctx.session.hook("compaction", hook(true));
    yield* ctx.session.hook("generate", hook(false));
    yield* ctx.event.subscribe({
      types: [
        "session.step.streamed",
        "session.step.failed",
        "session.compaction.ended",
        "session.compaction.failed",
        "session.execution.succeeded",
        "session.execution.failed",
        "session.execution.interrupted",
        "session.deleted"
      ]
    }).pipe(
      runForEach(
        (event) => gen(function* () {
          const sessionID = event.data.sessionID;
          const request = running.get(sessionID);
          running.delete(sessionID);
          if (request) yield* succeed(request, void 0);
          if (event.type !== "session.deleted") return;
          outlived.delete(sessionID);
          yield* remove(loops, sessionID);
        })
      ),
      forkScoped({ startImmediately: true })
    );
  })
});
function text(event) {
  const message = event.messages.at(-1);
  if (message?.role !== "user" || message.content.length !== 1) return;
  const part = message.content[0];
  return part?.type === "text" ? part.text : void 0;
}
const units = { ms: 1, s: 1e3, m: 6e4, h: 36e5, d: 864e5 };
function parseTTL(ttl) {
  const match = ttl?.match(/^([\d.]+)(ms|s|m|h|d)$/);
  if (match) return millis(Number(match[1]) * units[match[2]]);
}

export { Plugin };
