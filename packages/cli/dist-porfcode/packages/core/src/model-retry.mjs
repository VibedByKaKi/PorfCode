import * as ModelRetry from "./model-retry.mjs";
import '../../ai/src/decision.mjs';
import '../../ai/src/embedding.mjs';
import '../../ai/src/image.mjs';
import '../../ai/src/route/media.mjs';
import '../../ai/src/schema/ids.mjs';
import '../../ai/src/schema/options.mjs';
import '../../ai/src/schema/messages.mjs';
import '../../ai/src/schema/events.mjs';
import '../../ai/src/schema/errors.mjs';
import '../../ai/src/route/client.mjs';
import '../../ai/src/utils/json.mjs';
import '../../ai/src/protocols/shared.mjs';
import '../../ai/src/speech.mjs';
import '../../ai/src/transcription.mjs';
import '../../ai/src/video.mjs';
import '../../ai/src/ai.mjs';
import '../../ai/src/route/executor.mjs';
import '../../ai/src/media.mjs';
import '../../ai/src/generation.mjs';
import { isRetryable } from '../../ai/src/provider-error.mjs';
import { gen, result, sleep, succeed } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { millis, toMillis, max as max$1, hours } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';
import { toStep, max, min, exponential, spaced, recurs, jittered, setInputType, modifyDelay, during } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schedule.mjs';
import { currentTimeMillis } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';
import { catchDone } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Pull.mjs';

const RETRY_AFTER_MAX = toMillis("15 minutes");
const retryAfter = (input) => {
  if (input.cause.reason._tag === "RateLimit" || input.cause.reason._tag === "ProviderInternal")
    return input.cause.reason.retryAfterMs === void 0 ? void 0 : Math.min(input.cause.reason.retryAfterMs, RETRY_AFTER_MAX);
  return void 0;
};
const schedule = max([
  min([exponential("2 seconds"), spaced("10 seconds")]),
  recurs(10)
]).pipe(
  jittered,
  setInputType(),
  modifyDelay(({ input, duration: delay }) => {
    const minimum = retryAfter(input);
    const duration = minimum === void 0 ? delay : max$1(delay, millis(minimum));
    return succeed(millis(Math.ceil(toMillis(duration))));
  })
);
const UNREACHABLE_CODES = /* @__PURE__ */ new Set(["ENOTFOUND", "EAI_AGAIN", "ENETUNREACH", "EHOSTUNREACH", "ENETDOWN"]);
const UNREACHABLE_WINDOW = hours(1);
const UNREACHABLE_GAP_MAX = 3e4;
const isUnreachable = (error) => error.reason._tag === "Transport" && error.reason.code !== void 0 && UNREACHABLE_CODES.has(error.reason.code);
const unreachableSchedule = max([
  min([exponential("2 seconds"), spaced(millis(UNREACHABLE_GAP_MAX))]),
  during(UNREACHABLE_WINDOW)
]).pipe(
  jittered,
  setInputType(),
  // Jitter scales the capped gap by up to 1.2, so cap it again after.
  modifyDelay(
    ({ duration }) => succeed(millis(Math.min(Math.ceil(toMillis(duration)), UNREACHABLE_GAP_MAX)))
  )
);
const MAX_TIMEOUT_RETRIES = 3;
const policy = gen(function* () {
  const step = yield* toStep(schedule);
  const unreachable = yield* toStep(unreachableSchedule);
  let attempt = 1;
  let timeouts = 0;
  return (input) => gen(function* () {
    const now = yield* currentTimeMillis;
    const next = yield* (input.retry && isUnreachable(input.cause) ? unreachable : step)(now, input).pipe(
      catchDone(() => succeed(void 0))
    );
    if (!next) return void 0;
    const [, duration] = next;
    attempt++;
    if (input.cause.reason._tag === "Transport" && input.cause.reason.code === "Timeout") timeouts++;
    return {
      attempt,
      delay: Math.ceil(toMillis(duration)),
      retry: input.retry && timeouts <= MAX_TIMEOUT_RETRIES
    };
  });
});
const retry = (effect) => gen(function* () {
  const decide = yield* policy;
  while (true) {
    const result$1 = yield* result(effect);
    if (result$1._tag === "Success") return result$1.success;
    const decision = yield* decide({ cause: result$1.failure, retry: isRetryable(result$1.failure) });
    if (!decision?.retry) return yield* result$1.failure;
    yield* sleep(millis(decision.delay));
  }
});
const ONE_SHOT_RETRIES = 3;
const NOT_SENT_CODES = /* @__PURE__ */ new Set(["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN"]);
const notRun = (error) => {
  if (error.retryHint !== void 0) return error.retryHint;
  const reason = error.reason;
  if (reason._tag === "RateLimit") return true;
  if (reason._tag === "ProviderInternal") return reason.http?.status === 503 || reason.http?.status === 529;
  if (reason._tag === "Transport")
    return reason.delivery === "not-sent" || reason.code !== void 0 && NOT_SENT_CODES.has(reason.code);
  return false;
};
const retryOneShot = (effect) => gen(function* () {
  const decide = yield* policy;
  let retries = 0;
  while (true) {
    const result$1 = yield* result(effect);
    if (result$1._tag === "Success") return result$1.success;
    const decision = yield* decide({ cause: result$1.failure, retry: notRun(result$1.failure) });
    if (!decision?.retry || retries++ >= ONE_SHOT_RETRIES) return yield* result$1.failure;
    yield* sleep(millis(decision.delay));
  }
});

export { UNREACHABLE_WINDOW, isUnreachable, policy, retry, retryOneShot };
