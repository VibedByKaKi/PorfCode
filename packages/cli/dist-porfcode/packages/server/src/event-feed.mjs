import * as EventFeed from "./event-feed.mjs";
import { Service as Service$1 } from '../../core/src/bus.mjs';
import { ID } from '../../schema/src/event.mjs';
import { isOpenCodeEvent } from '../../protocol/src/groups/event.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, all, fn, fnUntraced, try as try_, catch as catch_, logError, andThen, as, addFinalizer, acquireRelease, sync, asVoid, tap, forEach, catchCause, suspend, void as void_$1, flatMap } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { shutdown, dropping, failCauseUnsafe, offerUnsafe } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Queue.mjs';
import { Scope, fork, provide, close } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Scope.mjs';
import { void as void_ } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Exit.mjs';
import { fromQueue } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { Service as Service$2 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { TaggedError, String, Defect, Int } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fail } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';

const SubscriberCapacity = 4096;
class SubscriberOverflowError extends TaggedError()(
  "EventFeed.SubscriberOverflow",
  { capacity: Int }
) {
}
class EncodingError extends TaggedError()("EventFeed.EncodingError", {
  eventID: ID,
  eventType: String,
  cause: Defect()
}) {
}
class Service extends Service$2()("@opencode/server/EventFeed") {
}
function frame(event) {
  return `data: ${JSON.stringify(event)}

`;
}
const make = fn("EventFeed.make")(function* (observe, options) {
  const capacity = options?.capacity ?? SubscriberCapacity;
  const render = options?.encode ?? frame;
  const subscribers = /* @__PURE__ */ new Map();
  const fail$1 = (error) => sync(() => {
    const current = Array.from(subscribers.keys());
    subscribers.clear();
    for (const subscriber of current) failCauseUnsafe(subscriber, fail(error));
  });
  const offer = (subscriber, encoded) => {
    if (offerUnsafe(subscriber, encoded)) return;
    subscribers.delete(subscriber);
    failCauseUnsafe(subscriber, fail(new SubscriberOverflowError({ capacity })));
  };
  const publish = fnUntraced(function* (event) {
    if (!isOpenCodeEvent(event)) return;
    let encoded;
    for (const [subscriber, types] of subscribers) {
      if (types && !types.has(event.type)) continue;
      encoded ??= yield* try_({
        try: () => render(event),
        catch: (cause) => new EncodingError({ eventID: event.id, eventType: event.type, cause })
      }).pipe(
        catch_(
          (error) => logError("Failed to encode public event", {
            eventID: error.eventID,
            eventType: error.eventType,
            cause: error.cause
          }).pipe(andThen(fail$1(error)), as(void 0))
        )
      );
      if (encoded === void 0) return;
      offer(subscriber, encoded);
    }
  });
  const unsubscribe = yield* observe(publish);
  yield* addFinalizer(() => unsubscribe);
  return Service.of({
    subscribe: (types) => gen(function* () {
      const queue = yield* acquireRelease(
        dropping(capacity).pipe(
          tap(
            (queue2) => sync(() => subscribers.set(queue2, types?.length ? new Set(types) : void 0))
          )
        ),
        (queue2) => sync(() => subscribers.delete(queue2)).pipe(andThen(shutdown(queue2)), asVoid)
      );
      const id = crypto.randomUUID();
      const send = (event) => suspend(() => {
        if (!subscribers.has(queue)) return void_$1;
        return try_(() => render(event)).pipe(
          flatMap((encoded) => sync(() => offer(queue, encoded))),
          catchCause(
            (cause) => logError("Failed to encode extension event", { type: event.type, cause })
          )
        );
      });
      const scope = yield* Scope;
      yield* forEach(
        options?.extensions ?? [],
        (extension) => gen(function* () {
          const child = yield* fork(scope);
          yield* extension.open(id, send).pipe(
            provide(child),
            catchCause(
              (cause) => logError("Event stream extension failed", { cause }).pipe(
                andThen(close(child, void_))
              )
            )
          );
        }),
        { discard: true }
      );
      return { id, events: fromQueue(queue) };
    })
  });
});
const layer = (...extensions) => effect(
  Service,
  gen(function* () {
    const bus = yield* Service$1;
    return yield* make(bus.listen, { extensions: yield* all(extensions) });
  })
);

export { EncodingError, Service, SubscriberCapacity, SubscriberOverflowError, frame, layer, make };
