import * as SessionModelTransport from "./model-transport.mjs";
import '../../../ai/src/route/client.mjs';
import '../../../ai/src/route/executor.mjs';
import '../../../ai/src/schema/ids.mjs';
import '../../../ai/src/schema/options.mjs';
import '../../../ai/src/schema/messages.mjs';
import '../../../ai/src/schema/events.mjs';
import { AIError, AIErrorReason, TransportError } from '../../../ai/src/schema/errors.mjs';
import '../../../ai/src/route/media.mjs';
import '../../../ai/src/media.mjs';
import '../../../ai/src/protocols/shared.mjs';
import { WebSocketTransport } from '../../../ai/src/route/transport/websocket.mjs';
import '../../../ai/src/provider-error.mjs';
import '../../../ai/src/decision.mjs';
import '../../../ai/src/embedding.mjs';
import '../../../ai/src/image.mjs';
import '../../../ai/src/utils/json.mjs';
import '../../../ai/src/speech.mjs';
import '../../../ai/src/transcription.mjs';
import '../../../ai/src/video.mjs';
import '../../../ai/src/ai.mjs';
import '../../../ai/src/generation.mjs';
import { Hash } from '../../../util/src/hash.mjs';
import { makeGlobalNode } from '../../../util/src/effect/app-node.mjs';
import '../../../schema/src/session.mjs';
import { webSocketConstructor } from '../effect/app-node-platform.mjs';
import { unwrap, effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { map, gen, fn, logDebug, logWarning, uninterruptibleMask, timeoutOrElse, withSpan, catch as catch_, void as void_, forkIn, fail as fail$1, andThen, as, tapError, onInterrupt, result, succeed, sync, addFinalizer, suspend, acquireRelease, tap as tap$1, forEach, provideService } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { WebSocketConstructor } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/socket/Socket.mjs';
import { Service as Service$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { Scope } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Scope.mjs';
import { interrupt } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Fiber.mjs';
import { failCauseUnsafe, offerUnsafe, unbounded, size, shutdown } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Queue.mjs';
import { fail } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';
import { currentTimeMillis } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';
import { runForEach, fromQueue, timeoutOrElse as timeoutOrElse$1, fail as fail$2, mapEffect, tap, takeUntil, ensuring, catch as catch_$1, unwrap as unwrap$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { fromInput } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/Headers.mjs';
import { infinity } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';
import { makeUnsafe } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Semaphore.mjs';
import { update, withAttributes, counter } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Metric.mjs';

const ROTATE_AFTER_MS = 55 * 60 * 1e3;
const CONNECT_TIMEOUT = "15 seconds";
const IDLE_TIMEOUT = "30 minutes";
const MAX_STREAM_FAILURES = 5;
const events = counter("opencode_session_websocket_events_total", {
  description: "Session WebSocket lifecycle events",
  incremental: true
});
const metric = (event, attributes = {}) => update(events.pipe(withAttributes({ event, ...attributes })), 1);
class Service extends Service$1()("@opencode/SessionModelTransport") {
}
const transportError = (message, input) => new AIError({
  reason: new TransportError({ message, transport: "websocket", ...input })
});
const annotate = (error, input) => {
  if (error.reason._tag !== "Transport") return error;
  return new AIError({
    reason: new TransportError({
      ...error.reason,
      message: error.message,
      cause: error.reason.cause,
      ...input
    })
  });
};
const affinity = (exchange) => `${exchange.connect.url}:${Hash.sha256(JSON.stringify(Object.entries(exchange.connect.headers).sort(([a], [b]) => a.localeCompare(b))))}`;
const observationFrame = (observation) => {
  if (observation.type === "frame" || observation.type === "completed" || observation.type === "incomplete")
    return succeed(observation.frame);
  return fail$1(observation.error);
};
const observationTerminal = (observation) => observation.type !== "frame";
const makeLayer = (connector) => effect(
  Service,
  gen(function* () {
    const scope = yield* Scope;
    const states = /* @__PURE__ */ new Map();
    const state = (sessionID) => {
      const current = states.get(sessionID);
      if (current) return current;
      const created = { lock: makeUnsafe(1), closed: false, httpFallback: false, streamFailures: 0 };
      states.set(sessionID, created);
      return created;
    };
    const closeChannel = fn("SessionModelTransport.closeChannel")(function* (owner, channel) {
      if (owner.channel === channel) owner.channel = void 0;
      if (channel.closing) return;
      channel.closing = true;
      if (channel.reader) yield* interrupt(channel.reader);
      yield* channel.connection.close;
      if (channel.active)
        failCauseUnsafe(
          channel.active.queue,
          fail(
            transportError("Session WebSocket closed", {
              operation: "read",
              code: "close",
              phase: "close",
              delivery: channel.active.delivery === "provider-observed" || channel.active.delivery === "terminal" ? "accepted" : "ambiguous"
            })
          )
        );
      yield* metric("close");
    });
    const poison = fn("SessionModelTransport.poison")(function* (owner, channel, error) {
      if (owner.channel === channel) owner.channel = void 0;
      if (channel.closing) return;
      channel.closing = true;
      yield* logDebug("session websocket poisoned", {
        sessionTransport: "websocket",
        code: error.reason._tag === "Transport" ? error.reason.code : error.reason._tag,
        active: channel.active !== void 0
      });
      if (channel.active) {
        failCauseUnsafe(channel.active.queue, fail(error));
        yield* streamFailure(owner);
      }
      yield* metric("protocol_failure");
      yield* channel.connection.close;
    });
    const streamFailure = fn("SessionModelTransport.streamFailure")(function* (owner) {
      owner.streamFailures++;
      if (owner.streamFailures < MAX_STREAM_FAILURES) return;
      owner.httpFallback = true;
      yield* logWarning("session websocket failed repeatedly; using http", {
        sessionTransport: "websocket",
        failures: owner.streamFailures
      });
      yield* metric("fallback", { reason: "stream_failures" });
    });
    const open = fn("SessionModelTransport.open")(function* (owner, exchange, key) {
      return yield* uninterruptibleMask(
        (restore) => gen(function* () {
          const connection = yield* restore(
            connector.open(exchange.connect).pipe(
              timeoutOrElse({
                duration: CONNECT_TIMEOUT,
                orElse: () => transportError("Timed out opening the Session WebSocket", {
                  url: exchange.connect.url,
                  operation: "request",
                  code: "connect-timeout",
                  phase: "connect",
                  delivery: "not-sent"
                })
              }),
              withSpan("SessionModelTransport.connect")
            )
          );
          if (owner.closed) {
            yield* connection.close;
            return yield* transportError("Session WebSocket owner closed while connecting", {
              operation: "request",
              code: "owner-closed",
              phase: "connect",
              delivery: "not-sent"
            });
          }
          const channel = {
            affinity: key,
            connection,
            openedAt: yield* currentTimeMillis,
            closing: false
          };
          owner.channel = channel;
          channel.reader = yield* connection.messages.pipe(
            runForEach(
              (message) => gen(function* () {
                const active = channel.active;
                if (!active)
                  return yield* transportError("WebSocket data arrived without an active exchange", {
                    url: exchange.connect.url,
                    operation: "read",
                    code: "idle-data",
                    phase: "receive"
                  });
                active.delivery = "provider-observed";
                if (typeof message !== "string")
                  return yield* transportError("Unsupported binary WebSocket frame", {
                    url: exchange.connect.url,
                    operation: "read",
                    code: "message",
                    phase: "receive"
                  });
                offerUnsafe(active.queue, message);
              })
            ),
            catch_(
              (error) => channel.closing ? void_ : poison(
                owner,
                channel,
                annotate(error, {
                  phase: error.reason._tag === "Transport" && error.reason.phase === "close" ? "close" : "receive",
                  delivery: channel.active?.delivery === "provider-observed" || channel.active?.delivery === "terminal" ? "accepted" : error.reason._tag === "Transport" && error.reason.code === "1009" ? "rejected" : "ambiguous"
                })
              )
            ),
            forkIn(scope, { startImmediately: true })
          );
          yield* logDebug("session websocket connected", {
            sessionTransport: "websocket",
            phase: "connect"
          });
          yield* metric("connect");
          return channel;
        })
      );
    });
    const fallback = (exchange) => ({
      frames: exchange.fallback(),
      complete: void_
    });
    const start = fn("SessionModelTransport.start")(function* (owner, input, interceptor, idleTimeout) {
      if (owner.closed)
        return yield* transportError("Session WebSocket owner is closed", {
          operation: "request",
          code: "owner-closed",
          phase: "queue",
          delivery: "not-sent"
        });
      if (owner.httpFallback) return fallback(input);
      const selected = interceptor?.handshake ? yield* interceptor.handshake({ url: input.connect.url, headers: { ...input.connect.headers } }) : void 0;
      const exchange = selected ? { ...input, connect: { ...input.connect, url: selected.url, headers: fromInput(selected.headers) } } : input;
      const key = affinity(exchange);
      const now = yield* currentTimeMillis;
      const current = owner.channel;
      const rotateAfterMs = exchange.connect.rotateAfterMs ?? ROTATE_AFTER_MS;
      const rotation = current ? current.affinity !== key ? "affinity" : now - current.openedAt >= rotateAfterMs ? "age" : void 0 : void 0;
      if (current && rotation) {
        yield* logDebug("session websocket rotating", {
          sessionTransport: "websocket",
          phase: "connect",
          reason: rotation
        });
        yield* metric("rotation", { reason: rotation });
        yield* metric("reconnect");
        yield* closeChannel(owner, current);
      }
      if (owner.channel)
        yield* logDebug("session websocket reused", {
          sessionTransport: "websocket",
          phase: "connect"
        });
      if (owner.channel) yield* metric("reuse");
      const channel = owner.channel ? owner.channel : yield* open(owner, exchange, key).pipe(
        catch_((error) => {
          if (error.reason._tag === "Transport" && error.reason.code === "owner-closed") return fail$1(error);
          owner.httpFallback = true;
          return logWarning("session websocket connect failed; using http", {
            sessionTransport: "websocket",
            phase: "connect",
            delivery: "not-sent",
            code: error.reason._tag === "Transport" ? error.reason.code : error.reason._tag
          }).pipe(
            andThen(metric("connect_failure")),
            andThen(metric("fallback")),
            as(void 0)
          );
        })
      );
      if (!channel) return fallback(exchange);
      if (channel.pending) {
        channel.pending = void 0;
        channel.checkpoint = void 0;
      }
      const create = yield* exchange.driver.create(channel.checkpoint).pipe(
        tapError(() => closeChannel(owner, channel)),
        onInterrupt(() => closeChannel(owner, channel))
      );
      if (create.mode === "full") channel.checkpoint = void 0;
      const message = interceptor?.send ? yield* interceptor.send(create.message).pipe(onInterrupt(() => closeChannel(owner, channel))) : create.message;
      yield* logDebug("session websocket sending", {
        sessionTransport: "websocket",
        phase: "send",
        mode: create.mode
      });
      const active = {
        queue: yield* unbounded(),
        delivery: "send-attempted"
      };
      channel.active = active;
      const sent = yield* channel.connection.sendText(message).pipe(
        withSpan("SessionModelTransport.send"),
        onInterrupt(() => closeChannel(owner, channel)),
        result
      );
      if (sent._tag === "Failure") {
        const failure = new AIError({
          reason: AIErrorReason.make({
            ...sent.failure.reason,
            message: sent.failure.message,
            cause: sent.failure.reason.cause,
            http: sent.failure.reason.http ?? channel.connection.http
          })
        });
        const notSent = failure.reason._tag === "Transport" && failure.reason.delivery === "not-sent";
        yield* closeChannel(owner, channel);
        if (notSent) {
          yield* metric("fallback");
          return fallback(exchange);
        }
        yield* metric("ambiguous_delivery");
        yield* streamFailure(owner);
        return yield* annotate(failure, { phase: "send", delivery: "ambiguous" });
      }
      yield* metric("send");
      let terminal;
      const token = {};
      const frames = fromQueue(active.queue).pipe(
        timeoutOrElse$1({
          duration: idleTimeout === false ? infinity : idleTimeout ?? IDLE_TIMEOUT,
          orElse: () => fail$2(
            transportError("Timed out waiting for WebSocket data", {
              url: exchange.connect.url,
              operation: "read",
              code: "idle-timeout",
              phase: "receive",
              delivery: active.delivery === "provider-observed" ? "accepted" : "ambiguous"
            })
          )
        }),
        mapEffect((frame) => interceptor?.receive ? interceptor.receive(frame) : succeed(frame)),
        mapEffect((frame) => exchange.driver.observe(create, frame)),
        tap(
          (observation) => sync(() => {
            if (!observationTerminal(observation)) return;
            terminal = observation;
            active.delivery = "terminal";
            const staged = observation.type === "completed" ? observation.checkpoint : void 0;
            if (staged) channel.pending = { token, checkpoint: staged };
            if (observation.type !== "completed" || !staged) channel.checkpoint = void 0;
          })
        ),
        takeUntil(observationTerminal),
        mapEffect(observationFrame),
        ensuring(
          gen(function* () {
            if (channel.active === active) channel.active = void 0;
            const pending = yield* size(active.queue);
            yield* shutdown(active.queue);
            if (terminal && pending === 0) {
              owner.streamFailures = 0;
              yield* metric("terminal", { type: terminal.type });
              if (terminal.type === "rejected") yield* metric("rejection", { recovery: terminal.recovery });
              if (terminal.type !== "completed" && terminal.type !== "incomplete") yield* closeChannel(owner, channel);
              return;
            }
            yield* metric("cancellation");
            channel.checkpoint = void 0;
            channel.pending = void 0;
            const error = terminal ? transportError("WebSocket data arrived after the terminal event", {
              url: exchange.connect.url,
              operation: "read",
              code: "idle-data",
              phase: "receive",
              delivery: "accepted"
            }) : transportError("Session WebSocket exchange did not reach a terminal event", {
              url: exchange.connect.url,
              operation: "read",
              code: "incomplete",
              phase: "receive",
              delivery: active.delivery === "provider-observed" ? "accepted" : "ambiguous"
            });
            yield* poison(owner, channel, error);
          })
        ),
        catch_$1((error) => {
          if (error.reason._tag !== "Transport" || error.reason.code !== "1009" || error.reason.delivery !== "rejected")
            return fail$2(error);
          owner.httpFallback = true;
          return unwrap$1(
            logWarning("session websocket request too large; using http", {
              sessionTransport: "websocket",
              phase: "close",
              delivery: "rejected",
              code: error.reason.code
            }).pipe(
              andThen(metric("fallback", { reason: "message_too_large" })),
              as(exchange.fallback())
            )
          );
        })
      );
      const complete = sync(() => {
        if (owner.channel !== channel || channel.pending?.token !== token) return;
        channel.checkpoint = channel.pending.checkpoint;
        channel.pending = void 0;
      });
      return { frames, complete, http: channel.connection.http };
    });
    const bind = (sessionID, interceptor, idleTimeout) => ({
      execute: (exchange) => {
        const owner = state(sessionID);
        let execution;
        return succeed({
          get http() {
            return execution?.http;
          },
          frames: unwrap$1(
            acquireRelease(owner.lock.take(1), () => owner.lock.release(1), { interruptible: true }).pipe(
              andThen(start(owner, exchange, interceptor, idleTimeout)),
              tap$1(
                (started) => sync(() => {
                  execution = started;
                })
              ),
              map((started) => started.frames)
            )
          ),
          complete: suspend(() => execution?.complete ?? void_)
        });
      }
    });
    const close = fn("SessionModelTransport.close")(function* (sessionID) {
      const owner = states.get(sessionID);
      if (!owner) return;
      states.delete(sessionID);
      owner.closed = true;
      if (owner.channel) yield* closeChannel(owner, owner.channel);
    });
    const closeAll = suspend(() => {
      const owners = Array.from(states.values());
      states.clear();
      return forEach(
        owners,
        (owner) => {
          owner.closed = true;
          return owner.channel ? closeChannel(owner, owner.channel) : void_;
        },
        { discard: true }
      );
    });
    yield* addFinalizer(() => closeAll);
    return Service.of({ bind, close, closeAll });
  })
);
const layer = unwrap(
  map(
    WebSocketConstructor,
    (constructor) => makeLayer({
      open: (input) => WebSocketTransport.open(input).pipe(provideService(WebSocketConstructor, constructor))
    })
  )
);
const node = makeGlobalNode({ service: Service, layer, deps: [webSocketConstructor] });

export { Service, layer, makeLayer, node };
