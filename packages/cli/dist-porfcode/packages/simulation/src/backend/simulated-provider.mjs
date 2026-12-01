import * as SimulatedProvider from "./simulated-provider.mjs";
import { Service as Service$2 } from '../../../core/src/plugin/sdk.mjs';
import '../../../core/src/tool.mjs';
import { define } from '../../../plugin/src/effect/plugin.mjs';
import '../../../schema/src/agent.mjs';
import '../../../schema/src/artifact.mjs';
import '../../../schema/src/command.mjs';
import '../../../schema/src/connection.mjs';
import '../../../schema/src/credential.mjs';
import '../../../schema/src/integration.mjs';
import '../../../schema/src/location.mjs';
import '../../../schema/src/mcp.mjs';
import '../../../schema/src/model.mjs';
import '../../../schema/src/persistent-pty.mjs';
import '../../../schema/src/provider.mjs';
import '../../../schema/src/reference.mjs';
import '../../../schema/src/skill.mjs';
import { Error } from '../../../schema/src/tool.mjs';
import '../../../schema/src/vcs.mjs';
import '../../../schema/src/websearch.mjs';
import '../../../schema/src/worktree.mjs';
import { createHash } from 'node:crypto';
import { start } from '../control-server.mjs';
import { Backend, Handshake } from '../../../protocol/src/simulation.mjs';
import '../../../protocol/src/simulation/terminal.mjs';
import '../../../protocol/src/simulation/image.mjs';
import { Service as Service$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, addFinalizer, forEach, all, sync, acquireRelease, map, fn, exit, forkScoped, failCause, as, fail, mapError, uninterruptibleMask, flatMap, onInterrupt, ensuring, uninterruptible } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { make, get, update, set } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Ref.mjs';
import { unbounded, shutdown as shutdown$1, subscribe, publish, take } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/PubSub.mjs';
import { make as make$1, makeUnsafe } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Semaphore.mjs';
import { shutdown, bounded, fail as fail$1, offer, end, offerAll } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Queue.mjs';
import { unwrap, concat, fromIterable, fromEffectRepeat, fromQueue, takeUntil, runForEach } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { make as make$2, run } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/FiberSet.mjs';
import { Scope, fork, provide, close } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Scope.mjs';
import { succeed, make as make$3, await as _await, makeUnsafe as makeUnsafe$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Deferred.mjs';
import { void as void_, isFailure } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Exit.mjs';
import { interrupt } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Fiber.mjs';
import { decodeUnknownEffect, Json, TaggedError, String as String$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { pretty } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';

class ProviderDisconnectedError extends TaggedError()(
  "SimulatedProvider.ProviderDisconnectedError",
  { message: String$1 }
) {
}
class Service extends Service$1()("@opencode/simulation/SimulatedProvider") {
}
class InvocationNotFoundError extends TaggedError()(
  "SimulatedProvider.InvocationNotFoundError",
  { id: String$1, message: String$1 }
) {
}
class ControllerDisconnectedError extends TaggedError()(
  "SimulatedProvider.ControllerDisconnectedError",
  { message: String$1 }
) {
}
class ToolInvocationNotFoundError extends TaggedError()(
  "SimulatedProvider.ToolInvocationNotFoundError",
  { id: String$1, message: String$1 }
) {
}
class ToolControllerError extends TaggedError()("SimulatedProvider.ToolControllerError", {
  message: String$1
}) {
}
const layerDrive = (options) => effect(
  Service,
  gen(function* () {
    const state = yield* make({ counter: 0, pending: /* @__PURE__ */ new Map() });
    const opened = yield* unbounded();
    const lock = yield* make$1(1);
    const close = (invocation) => gen(function* () {
      yield* shutdown(invocation.responses);
      yield* lock.withPermit(
        update(
          state,
          (current) => current.pending.get(invocation.id) === invocation ? remove(current, invocation.id) : current
        )
      );
    });
    yield* addFinalizer(
      () => gen(function* () {
        const current = yield* get(state);
        yield* forEach(current.pending.values(), (invocation) => shutdown(invocation.responses), {
          discard: true
        });
        yield* shutdown$1(opened);
      })
    );
    const open = (request) => lock.withPermit(
      gen(function* () {
        const current = yield* get(state);
        const id = `inv_${current.counter + 1}`;
        const responses = yield* bounded(256);
        const invocation = { id, ...request, responses };
        yield* set(state, {
          counter: current.counter + 1,
          pending: new Map(current.pending).set(id, invocation)
        });
        yield* publish(opened, { id, ...request });
        return invocation;
      })
    );
    const requireInvocation = (id) => gen(function* () {
      const current = yield* get(state);
      const invocation = current.pending.get(id);
      if (invocation) return invocation;
      return yield* fail(
        new InvocationNotFoundError({
          id,
          message: `Simulated provider invocation not found or already finished: ${id}`
        })
      );
    });
    const remove = (current, id) => {
      const pending = new Map(current.pending);
      pending.delete(id);
      return { ...current, pending };
    };
    const driver = {
      requests: unwrap(
        lock.withPermit(
          gen(function* () {
            const subscription = yield* subscribe(opened);
            const current = yield* get(state);
            const pending = Array.from(current.pending.values(), ({ id, url, body }) => ({ id, url, body }));
            return concat(fromIterable(pending), fromEffectRepeat(take(subscription)));
          })
        )
      ),
      push: (id, items) => gen(function* () {
        const invocation = yield* lock.withPermit(requireInvocation(id));
        yield* offerAll(invocation.responses, items);
      }),
      finish: (id, reason) => gen(function* () {
        const invocation = yield* lock.withPermit(
          gen(function* () {
            const invocation2 = yield* requireInvocation(id);
            const current = yield* get(state);
            yield* set(state, remove(current, id));
            return invocation2;
          })
        );
        yield* offer(invocation.responses, { type: "finish", reason });
        yield* end(invocation.responses);
      }),
      disconnect: (id) => gen(function* () {
        const invocation = yield* lock.withPermit(
          gen(function* () {
            const invocation2 = yield* requireInvocation(id);
            const current = yield* get(state);
            yield* set(state, remove(current, id));
            return invocation2;
          })
        );
        yield* fail$1(
          invocation.responses,
          new ProviderDisconnectedError({ message: "Simulated model provider disconnected" })
        );
      }),
      pending: () => lock.withPermit(
        get(state).pipe(
          map((current) => Array.from(current.pending.values(), ({ id, url, body }) => ({ id, url, body })))
        )
      )
    };
    const fibers = yield* make$2();
    const activeController = yield* make(void 0);
    const controllerLock = yield* make$1(1);
    const tools = yield* makeToolDriver();
    yield* addFinalizer(() => tools.shutdown);
    const server = yield* start({
      endpoint: options.endpoint,
      label: "opencode drive backend websocket",
      data: () => ({}),
      decode: Backend.decodeRequestEffect,
      handle: (socket, request) => handle(driver, tools, fibers, activeController, controllerLock, socket, request, options.version),
      close: (socket) => all([releaseController(activeController, controllerLock, socket), tools.release(socket)], {
        discard: true
      })
    });
    yield* sync(() => process.stderr.write(`opencode drive backend websocket: ${server.url}
`));
    return Service.of({
      stream: (request) => unwrap(
        acquireRelease(open(request), close).pipe(
          map(
            (invocation) => fromQueue(invocation.responses).pipe(takeUntil((event) => event.type === "finish"))
          )
        )
      )
    });
  })
);
function handle(driver, tools, fibers, activeController, controllerLock, socket, request, version) {
  switch (request.method) {
    case "simulation.handshake":
      return Handshake.dispatch(
        {
          role: "backend",
          server: { name: "opencode", version },
          capabilities: Backend.Capabilities
        },
        request.params
      );
    case "llm.attach":
      return controllerLock.withPermit(
        gen(function* () {
          if (socket.data.closed)
            return yield* fail(
              new ControllerDisconnectedError({ message: "Drive controller disconnected before attachment" })
            );
          const previous = yield* get(activeController);
          if (previous) yield* interrupt(previous);
          const attachment = yield* run(
            fibers,
            driver.requests.pipe(
              runForEach(
                (invocation) => socket.send(JSON.stringify({ jsonrpc: "2.0", method: "llm.request", params: invocation }))
              )
            )
          );
          if (socket.data.closed) {
            yield* interrupt(attachment);
            return yield* fail(
              new ControllerDisconnectedError({ message: "Drive controller disconnected during attachment" })
            );
          }
          socket.data.attachment = attachment;
          yield* set(activeController, attachment);
          return { attached: true };
        })
      );
    case "llm.chunk":
      return driver.push(request.params.id, request.params.items).pipe(as({ ok: true }));
    case "llm.finish":
      return driver.finish(request.params.id, request.params.reason).pipe(as({ ok: true }));
    case "llm.disconnect":
      return driver.disconnect(request.params.id).pipe(as({ ok: true }));
    case "llm.pending":
      return driver.pending().pipe(map((invocations) => ({ invocations })));
    case "tool.attach":
      return tools.attach(socket, request.params.tools);
    case "tool.update":
      return tools.update(socket, request.params).pipe(as({ ok: true }));
    case "tool.finish":
      return tools.finish(socket, request.params).pipe(as({ ok: true }));
    case "tool.fail":
      return tools.fail(socket, request.params).pipe(as({ ok: true }));
  }
}
const makeToolDriver = fn("SimulatedProvider.makeToolDriver")(function* () {
  const completedRetention = 256;
  const plugins = yield* Service$2;
  const state = yield* make({
    counter: 0,
    generation: 0,
    appliedGeneration: 0,
    registrations: [],
    pending: /* @__PURE__ */ new Map(),
    completed: /* @__PURE__ */ new Map(),
    activeOverlays: /* @__PURE__ */ new Set(),
    reconciliation: /* @__PURE__ */ new Map()
  });
  const registrationUpdates = yield* unbounded();
  const lock = yield* make$1(1);
  const attachmentLock = yield* make$1(1);
  const remove = (current, id) => {
    const pending = new Map(current.pending);
    pending.delete(id);
    return { ...current, pending };
  };
  const complete = (current, id, completion) => {
    const completed = new Map(current.completed);
    completed.set(id, completion);
    if (completed.size > completedRetention) {
      const oldest = completed.keys().next().value;
      if (oldest !== void 0) completed.delete(oldest);
    }
    return { ...remove(current, id), completed };
  };
  const notify = (socket, method, params) => socket.send(JSON.stringify({ jsonrpc: "2.0", method, params }));
  const requireController = (socket) => gen(function* () {
    const current = yield* get(state);
    if (current.controller?.socket === socket) return current;
    return yield* fail(new ToolControllerError({ message: "Drive tool controller is not attached" }));
  });
  const requireInvocation = (socket, id) => gen(function* () {
    const current = yield* requireController(socket);
    const invocation = current.pending.get(id);
    if (invocation) return { current, invocation };
    return yield* fail(
      new ToolInvocationNotFoundError({
        id,
        message: `Simulated tool invocation not found or already finished: ${id}`
      })
    );
  });
  const cancel = (id) => gen(function* () {
    const invocation = yield* lock.withPermit(get(state).pipe(map((current) => current.pending.get(id))));
    if (!invocation) return;
    yield* invocation.operations.withPermit(
      lock.withPermit(
        gen(function* () {
          const current = yield* get(state);
          if (current.pending.get(id) !== invocation) return;
          yield* set(state, remove(current, id));
          if (current.controller && !current.controller.socket.data.closed)
            yield* notify(current.controller.socket, "tool.cancel", { id, reason: "interrupted" });
        })
      )
    );
  });
  const invoke = (registrationGeneration, name, input, context) => gen(function* () {
    const encoded = yield* decodeUnknownEffect(Json)(input).pipe(
      mapError((error) => new Error({ message: `Simulated tool input is not JSON: ${error.message}` }))
    );
    const invocation = yield* uninterruptibleMask(
      (restore) => attachmentLock.withPermit(
        lock.withPermit(
          gen(function* () {
            const current = yield* get(state);
            if (current.generation !== registrationGeneration)
              yield* fail(
                new Error({ message: `Simulated tool registration is no longer active: ${name}` })
              );
            const id = `tool_${current.counter + 1}`;
            const completion = yield* make$3();
            const notification = {
              id,
              name,
              input: encoded,
              context: {
                sessionID: context.sessionID,
                agent: context.agent,
                messageID: context.messageID,
                id: context.id
              }
            };
            const pending = {
              id,
              notification,
              progress: context.progress,
              completion,
              operations: makeUnsafe(1)
            };
            yield* set(state, {
              counter: current.counter + 1,
              generation: current.generation,
              appliedGeneration: current.appliedGeneration,
              ...current.controller === void 0 ? {} : { controller: current.controller },
              registrations: current.registrations,
              pending: new Map(current.pending).set(id, pending),
              completed: current.completed,
              activeOverlays: current.activeOverlays,
              reconciliation: current.reconciliation
            });
            if (current.controller && !current.controller.socket.data.closed)
              yield* notify(current.controller.socket, "tool.invocation", notification);
            return pending;
          })
        )
      ).pipe(
        flatMap(
          (pending) => restore(_await(pending.completion)).pipe(
            onInterrupt(() => cancel(pending.id)),
            ensuring(
              lock.withPermit(
                update(
                  state,
                  (current) => current.pending.get(pending.id) === pending ? remove(current, pending.id) : current
                )
              )
            )
          )
        )
      )
    );
    if (invocation.type === "success")
      return {
        output: invocation.output.structured,
        ...invocation.output.content.length === 0 ? {} : {
          content: invocation.output.content.map(
            (part) => part.type === "text" ? part : {
              type: "file",
              uri: `data:${part.mime};base64,${part.data}`,
              mime: part.mime,
              ...part.name === void 0 ? {} : { name: part.name }
            }
          )
        }
      };
    return yield* new Error({ message: invocation.message });
  });
  yield* plugins.register(
    define({
      id: "opencode.simulation.tools",
      effect: (ctx) => gen(function* () {
        const scope = yield* Scope;
        const token = {};
        const registrationLock = makeUnsafe(1);
        let currentScope;
        const reconcile = (generation, nextRegistrations) => registrationLock.withPermit(
          gen(function* () {
            const nextScope = yield* fork(scope);
            const applied = yield* exit(
              ctx.tool.transform((draft) => {
                for (const registration of nextRegistrations)
                  draft.add({
                    name: registration.name,
                    options: registration.permission === void 0 ? registration.options : { ...registration.options, permission: registration.permission },
                    description: registration.description,
                    input: registration.inputSchema,
                    output: registration.outputSchema ?? {},
                    execute: (input, context) => invoke(
                      generation,
                      Backend.exposedToolName(registration),
                      input,
                      context
                    )
                  });
              }).pipe(provide(nextScope))
            );
            if (isFailure(applied)) {
              yield* close(nextScope, applied);
              yield* failCause(applied.cause);
            }
            const previousScope = currentScope;
            currentScope = nextScope;
            if (previousScope) yield* close(previousScope, void_);
          })
        );
        const acknowledge = (generation, result) => lock.withPermit(
          gen(function* () {
            const current = yield* get(state);
            const reconciliation = current.reconciliation.get(token);
            if (reconciliation?.generation !== generation) return;
            yield* succeed(reconciliation.result, result);
          })
        );
        const initialized = yield* lock.withPermit(
          gen(function* () {
            const subscription = yield* subscribe(registrationUpdates);
            const current = yield* get(state);
            const activeOverlays = new Set(current.activeOverlays).add(token);
            yield* set(state, { ...current, activeOverlays });
            return { subscription, generation: current.generation, registrations: current.registrations };
          })
        );
        yield* addFinalizer(
          () => lock.withPermit(
            gen(function* () {
              const current = yield* get(state);
              const activeOverlays = new Set(current.activeOverlays);
              activeOverlays.delete(token);
              const reconciliation = new Map(current.reconciliation);
              const pending = reconciliation.get(token);
              reconciliation.delete(token);
              yield* set(state, { ...current, activeOverlays, reconciliation });
              if (pending) yield* succeed(pending.result, void_);
            })
          )
        );
        yield* reconcile(initialized.generation, initialized.registrations);
        yield* fromEffectRepeat(take(initialized.subscription)).pipe(
          runForEach(
            (update2) => gen(function* () {
              const result = yield* exit(reconcile(update2.generation, update2.registrations));
              yield* acknowledge(update2.generation, result);
            })
          ),
          forkScoped({ startImmediately: true })
        );
      })
    })
  );
  const reconcileRegistrations = (controller, registrations, targetGeneration) => gen(function* () {
    const reconciliation = yield* lock.withPermit(
      gen(function* () {
        const current = yield* get(state);
        const generation = targetGeneration ?? current.generation + 1;
        const reconciliation2 = /* @__PURE__ */ new Map();
        for (const token of current.activeOverlays)
          reconciliation2.set(token, {
            generation,
            result: makeUnsafe$1()
          });
        yield* set(state, {
          counter: current.counter,
          generation,
          appliedGeneration: current.appliedGeneration,
          ...controller === void 0 ? {} : { controller },
          registrations,
          pending: current.pending,
          completed: current.completed,
          activeOverlays: current.activeOverlays,
          reconciliation: reconciliation2
        });
        yield* publish(registrationUpdates, { generation, registrations });
        return { generation, previous: current, reconciliation: reconciliation2 };
      })
    );
    const results = yield* forEach(
      reconciliation.reconciliation.values(),
      (item) => _await(item.result)
    );
    const failure = results.find(isFailure);
    yield* lock.withPermit(
      update(
        state,
        (current) => current.generation === reconciliation.generation ? {
          ...current,
          ...failure === void 0 ? { appliedGeneration: reconciliation.generation } : {},
          reconciliation: /* @__PURE__ */ new Map()
        } : current
      )
    );
    return { failure, previous: reconciliation.previous };
  });
  const attach = (socket, registrations) => attachmentLock.withPermit(
    gen(function* () {
      if (socket.data.closed)
        return yield* fail(
          new ToolControllerError({ message: "Drive tool controller disconnected before attachment" })
        );
      const current = yield* get(state);
      if (current.controller && current.controller.socket !== socket && !current.controller.socket.data.closed)
        return yield* fail(
          new ToolControllerError({ message: "Another Drive tool controller is already attached" })
        );
      const controller = { socket };
      const replay = current.controller?.socket !== socket;
      const sameRegistrations = current.appliedGeneration === current.generation && fingerprintJson(current.registrations) === fingerprintJson(registrations);
      if (replay && current.pending.size > 0 && !sameRegistrations)
        return yield* fail(
          new ToolControllerError({
            message: "A reconnecting Drive tool controller must settle pending invocations before replacing tools"
          })
        );
      if (sameRegistrations) {
        yield* lock.withPermit(
          gen(function* () {
            const current2 = yield* get(state);
            yield* set(state, { ...current2, controller });
            if (replay)
              yield* forEach(
                current2.pending.values(),
                (invocation) => notify(socket, "tool.invocation", invocation.notification),
                { discard: true }
              );
          })
        );
        return { attached: true };
      }
      const reconciled = yield* reconcileRegistrations(controller, registrations);
      if (reconciled.failure) {
        const rolledBack = yield* reconcileRegistrations(
          reconciled.previous.controller,
          reconciled.previous.registrations,
          reconciled.previous.generation
        );
        return yield* fail(
          new ToolControllerError({
            message: rolledBack.failure ? `Failed to apply and restore simulated tools: ${pretty(reconciled.failure.cause)}; ${pretty(rolledBack.failure.cause)}` : `Failed to apply simulated tools: ${pretty(reconciled.failure.cause)}`
          })
        );
      }
      if (replay)
        yield* lock.withPermit(
          gen(function* () {
            const current2 = yield* get(state);
            if (current2.controller?.socket !== socket) return;
            yield* forEach(
              current2.pending.values(),
              (invocation) => notify(socket, "tool.invocation", invocation.notification),
              { discard: true }
            );
          })
        );
      return { attached: true };
    })
  );
  const update$1 = (socket, params) => gen(function* () {
    const { invocation } = yield* lock.withPermit(requireInvocation(socket, params.id));
    yield* invocation.operations.withPermit(
      gen(function* () {
        const current = yield* lock.withPermit(get(state));
        if (current.pending.get(params.id) !== invocation)
          yield* fail(
            new ToolInvocationNotFoundError({
              id: params.id,
              message: `Simulated tool invocation not found or already finished: ${params.id}`
            })
          );
        const fingerprint = fingerprintJson(params.update);
        const applied = invocation.update;
        if (applied?.sequence === params.sequence && applied.fingerprint === fingerprint) return;
        if (applied?.sequence === params.sequence)
          yield* fail(
            new ToolControllerError({
              message: `Simulated tool update sequence ${params.sequence} was reused with different progress`
            })
          );
        const expected = applied === void 0 ? 0 : applied.sequence + 1;
        if (params.sequence !== expected)
          yield* fail(
            new ToolControllerError({
              message: `Expected simulated tool update sequence ${expected}, received ${params.sequence}`
            })
          );
        yield* invocation.progress(params.update);
        invocation.update = { sequence: params.sequence, fingerprint };
      })
    );
  });
  const settle = (socket, id, completion) => gen(function* () {
    const current = yield* lock.withPermit(requireController(socket));
    const fingerprint = fingerprintJson(completion);
    const invocation = current.pending.get(id);
    if (!invocation) {
      if (current.completed.get(id) === fingerprint) return;
      yield* fail(
        new ToolInvocationNotFoundError({
          id,
          message: `Simulated tool invocation not found or already finished: ${id}`
        })
      );
      return;
    }
    yield* invocation.operations.withPermit(
      uninterruptible(
        lock.withPermit(
          gen(function* () {
            const current2 = yield* get(state);
            if (current2.pending.get(id) !== invocation) {
              if (current2.completed.get(id) === fingerprint) return;
              yield* fail(
                new ToolInvocationNotFoundError({
                  id,
                  message: `Simulated tool invocation not found or already finished: ${id}`
                })
              );
              return;
            }
            yield* set(state, complete(current2, id, fingerprint));
            yield* succeed(invocation.completion, completion);
          })
        )
      )
    );
  });
  const release = (socket) => attachmentLock.withPermit(
    lock.withPermit(
      update(
        state,
        (current) => current.controller?.socket !== socket ? current : {
          counter: current.counter,
          generation: current.generation,
          appliedGeneration: current.appliedGeneration,
          registrations: current.registrations,
          pending: current.pending,
          completed: current.completed,
          activeOverlays: current.activeOverlays,
          reconciliation: current.reconciliation
        }
      )
    )
  );
  const shutdown = attachmentLock.withPermit(
    gen(function* () {
      yield* reconcileRegistrations(void 0, []);
      const current = yield* lock.withPermit(
        gen(function* () {
          const current2 = yield* get(state);
          yield* set(state, {
            counter: current2.counter,
            generation: current2.generation,
            appliedGeneration: current2.appliedGeneration,
            registrations: [],
            pending: /* @__PURE__ */ new Map(),
            completed: current2.completed,
            activeOverlays: /* @__PURE__ */ new Set(),
            reconciliation: /* @__PURE__ */ new Map()
          });
          return current2;
        })
      );
      yield* forEach(
        current.pending.values(),
        (invocation) => succeed(invocation.completion, {
          type: "failure",
          message: "Simulated tool controller shut down"
        }),
        { discard: true }
      );
      yield* shutdown$1(registrationUpdates);
    })
  );
  return {
    attach,
    update: update$1,
    finish: (socket, params) => settle(socket, params.id, { type: "success", output: params.output }),
    fail: (socket, params) => settle(socket, params.id, { type: "failure", message: params.message }),
    release,
    shutdown
  };
});
function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (typeof value === "object" && value !== null) {
    const entries = Object.entries(value).sort(([left], [right]) => left.localeCompare(right));
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? String(value);
}
function fingerprintJson(value) {
  return createHash("sha256").update(canonicalJson(value)).digest("base64url");
}
function releaseController(activeController, controllerLock, socket) {
  return controllerLock.withPermit(
    gen(function* () {
      const attachment = socket.data.attachment;
      if (!attachment) return;
      yield* interrupt(attachment);
      yield* update(activeController, (active) => active === attachment ? void 0 : active);
    })
  );
}

export { ProviderDisconnectedError, Service, layerDrive };
