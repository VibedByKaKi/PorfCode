import * as SessionRunnerRetry from "./retry.mjs";
import '../../../../ai/src/decision.mjs';
import '../../../../ai/src/embedding.mjs';
import '../../../../ai/src/image.mjs';
import '../../../../ai/src/route/media.mjs';
import '../../../../ai/src/schema/ids.mjs';
import '../../../../ai/src/schema/options.mjs';
import '../../../../ai/src/schema/messages.mjs';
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
export { isRetryable } from '../../../../ai/src/provider-error.mjs';
import '../../../../schema/src/agent.mjs';
import '../../../../schema/src/model.mjs';
import '../../../../schema/src/session-error.mjs';
import '../../bus.mjs';
import { policy as policy$1 } from '../../model-retry.mjs';
import { RetryScheduled } from '../../../../schema/src/session-event.mjs';
import '../../../../schema/src/session-message.mjs';
import '../../../../schema/src/session.mjs';
import { gen, sleep } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { currentTimeMillis } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';
import { millis } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';

const policy = (sessionID) => gen(function* () {
  const decide = yield* policy$1;
  return (input) => gen(function* () {
    const next = yield* decide(input);
    if (!next) return { retry: false };
    const event = {
      sessionID,
      agent: input.agent,
      model: input.model,
      error: input.error,
      attempt: next.attempt,
      decision: next.retry ? { retry: true, delay: next.delay } : { retry: false }
    };
    yield* input.hook(event);
    if (!event.decision.retry) return event.decision;
    const normalized = Number.isFinite(event.decision.delay) && event.decision.delay >= 0 ? Math.ceil(event.decision.delay) : next.delay;
    return { retry: true, attempt: next.attempt, delay: normalized };
  });
});
const make = (bus, sessionID) => gen(function* () {
  const decide = yield* policy(sessionID);
  const wait = (input) => gen(function* () {
    const scheduled = yield* currentTimeMillis;
    yield* bus.publish(RetryScheduled, {
      sessionID,
      assistantMessageID: input.assistantMessageID,
      attempt: input.decision.attempt,
      at: scheduled + input.decision.delay,
      error: input.error
    });
    const remaining = Math.max(0, scheduled + input.decision.delay - (yield* currentTimeMillis));
    yield* sleep(millis(remaining));
  });
  return { decide, wait };
});

export { make, policy };
