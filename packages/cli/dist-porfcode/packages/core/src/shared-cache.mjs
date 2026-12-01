import * as SharedCache from "./shared-cache.mjs";
import { Hash } from '../../util/src/hash.mjs';
import { makeGlobalNode } from '../../util/src/effect/app-node.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fnUntraced, exit, retry, logWarning, yieldNow, andThen, ensuring, sync } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { makeRuntime } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/FiberSet.mjs';
import { currentTimeMillis } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';
import { exponential } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schedule.mjs';
import { isFailure, isSuccess } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Exit.mjs';
import { hasInterruptsOnly, hasDies, isTimeoutError } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';
import { toMillis, minutes, hours } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';
import { join } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Fiber.mjs';
import { Service as Service$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { isHttpClientError } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientError.mjs';

const interval = minutes(10);
class Service extends Service$1()("@opencode/SharedCache") {
}
const fingerprint = (secret) => Hash.sha256(secret).slice(0, 16);
const transient = (error) => isTimeoutError(error) || isHttpClientError(error) && (error.reason._tag === "TransportError" || error.reason._tag === "StatusCodeError" && [408, 429, 500, 502, 503, 504].includes(error.reason.response.status));
const unread = toMillis(hours(24));
const layer = effect(
  Service,
  gen(function* () {
    const run = yield* makeRuntime();
    const entries = /* @__PURE__ */ new Map();
    const start = fnUntraced(function* (key, entry, load) {
      const time = yield* currentTimeMillis;
      const exit$1 = yield* exit(
        retry(load, { schedule: exponential("1 second"), times: 3, while: transient })
      );
      entry.read = yield* currentTimeMillis;
      if (isFailure(exit$1) && hasInterruptsOnly(exit$1.cause)) return yield* exit$1;
      if (isFailure(exit$1)) yield* logWarning("failed to load shared value", { key, cause: exit$1.cause });
      if (isFailure(exit$1) && hasDies(exit$1.cause)) return yield* exit$1;
      const previous = entry.last?.exit;
      entry.last = { exit: isFailure(exit$1) && previous && isSuccess(previous) ? previous : exit$1, time };
      return yield* entry.last.exit;
    });
    const get = fnUntraced(function* (input) {
      const now = yield* currentTimeMillis;
      const age = toMillis(input.interval ?? interval);
      for (const [key, item] of entries) if (!item.loading && now - item.read > item.unread) entries.delete(key);
      const entry = entries.get(input.key) ?? { read: now, unread };
      entries.set(input.key, entry);
      entry.read = now;
      if (Number.isFinite(age)) entry.unread = Math.max(entry.unread, 2 * age);
      const last = entry.last;
      if (!input.force && last && now - last.time < age) return yield* last.exit;
      entry.loading ??= run(
        yieldNow.pipe(
          andThen(start(input.key, entry, input.load)),
          ensuring(
            sync(() => {
              entry.loading = void 0;
            })
          )
        )
      );
      return yield* join(entry.loading);
    });
    return Service.of({ get });
  })
);
const node = makeGlobalNode({ service: Service, layer, deps: [] });

export { Service, fingerprint, interval, node, transient };
