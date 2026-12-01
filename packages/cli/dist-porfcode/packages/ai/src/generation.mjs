import { AIError, TimeoutError } from './schema/errors.mjs';
import { fromInputUnsafe, toMillis, minutes, millis, min, format, seconds } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';
import { unwrap, filter, concat, fromIterableEffect, make, fromEffectSchedule, takeUntil, map as map$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { currentTimeMillis } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';
import { map, flatMap, fail, timeoutOrElse, succeed, void as void_, repeat } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { modifyDelay, spaced } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schedule.mjs';
import { Literals, Struct, String, optional, Number as Number$1, tag } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

Literals(["running", "completed", "error"]);
Literals(["failed", "cancelled", "expired"]);
const DEFAULT_POLL_INTERVAL = seconds(5);
const DEFAULT_POLL_TIMEOUT = minutes(10);
const ProgressEvent = Struct({
  type: tag("generation-progress"),
  id: String,
  progress: optional(Number$1)
}).annotate({ identifier: "Generation.Event.Progress" });
const isTerminal = (status) => status !== "running";
class Generation {
  constructor(route, token, snapshot) {
    this.route = route;
    this.token = token;
    this.id = snapshot.id;
    this.status = snapshot.status;
    this.reason = snapshot.reason;
    this.progress = snapshot.progress;
  }
  id;
  status;
  reason;
  progress;
  get snapshot() {
    return {
      id: this.id,
      status: this.status,
      reason: this.reason,
      progress: this.progress
    };
  }
  get terminal() {
    return isTerminal(this.status);
  }
  refresh() {
    return this.route.status.pipe(map((snapshot) => new Generation(this.route, this.token, snapshot)));
  }
  /** Fetch the result without polling; non-completed terminal generations fail with the provider's terminal body. */
  result() {
    return this.route.result;
  }
  /** Poll until the generation reaches a terminal status, then fetch the result. Fails with a `Timeout` reason on deadline. */
  await(options) {
    const timeout = fromInputUnsafe(options?.poll?.timeout ?? DEFAULT_POLL_TIMEOUT);
    const settled = this.terminal ? succeed(this) : this.poll(options?.poll);
    return settled.pipe(
      // Non-completed terminal states also go through `result` so the route can surface its provider failure body.
      flatMap((generation) => generation.result()),
      timeoutOrElse({ duration: timeout, orElse: () => timeoutError(this.id, timeout) })
    );
  }
  cancel() {
    return this.route.cancel ?? void_;
  }
  /**
   * Status observations as a stream, ending after the first terminal observation. Each poll and each sleep between polls
   * is bounded by the time remaining until `poll.timeout`, so a hung status request or a long interval fails the stream at
   * the deadline instead of stalling it. (`Stream.interruptWhen` would express this directly but deadlocks under
   * `TestClock` when the source completes while the timer sleeps.)
   */
  events(options) {
    if (this.terminal) return make(this.event());
    const timeout = fromInputUnsafe(options?.poll?.timeout ?? DEFAULT_POLL_TIMEOUT);
    return unwrap(
      currentTimeMillis.pipe(
        map((start) => {
          const deadline = start + toMillis(timeout);
          const refresh = within(this.refresh(), this.id, timeout, deadline);
          const schedule = this.schedule(options?.poll).pipe(
            modifyDelay(
              (meta) => succeed(min(meta.duration, millis(Math.max(0, deadline - meta.now))))
            )
          );
          return fromEffectSchedule(refresh, schedule).pipe(
            takeUntil((generation) => generation.terminal),
            map$1((generation) => generation.event())
          );
        })
      )
    );
  }
  event() {
    if (this.terminal) return { type: "generation-finished", id: this.id, status: this.status, reason: this.reason };
    return { type: "generation-progress", id: this.id, progress: this.progress };
  }
  poll(poll) {
    return this.refresh().pipe(
      repeat({ schedule: this.schedule(poll), until: (generation) => generation.terminal })
    );
  }
  schedule(poll) {
    return spaced(poll?.interval ?? DEFAULT_POLL_INTERVAL);
  }
}
const resultEvents = (generation, expand, options) => {
  const timeout = fromInputUnsafe(options?.poll?.timeout ?? DEFAULT_POLL_TIMEOUT);
  return unwrap(
    currentTimeMillis.pipe(
      map(
        (start) => generation.events(options).pipe(
          filter((event) => event.type !== "generation-finished"),
          concat(
            fromIterableEffect(
              within(generation.result(), generation.id, timeout, start + toMillis(timeout)).pipe(
                map(expand)
              )
            )
          )
        )
      )
    )
  );
};
const within = (effect, id, timeout, deadline) => currentTimeMillis.pipe(
  flatMap(
    (now) => now >= deadline ? fail(timeoutError(id, timeout)) : effect.pipe(
      timeoutOrElse({
        duration: millis(deadline - now),
        orElse: () => fail(timeoutError(id, timeout))
      })
    )
  )
);
const timeoutError = (id, timeout) => new AIError({
  reason: new TimeoutError({
    message: `Generation ${id} did not finish within ${format(timeout)}`,
    timeoutMs: Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.ceil(toMillis(timeout))))
  })
});

export { Generation, ProgressEvent, isTerminal, resultEvents };
