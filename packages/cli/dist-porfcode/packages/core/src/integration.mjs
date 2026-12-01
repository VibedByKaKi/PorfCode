import * as Integration from "./integration.mjs";
import { makeLocationNode } from '../../util/src/effect/app-node.mjs';
import { ID as ID$1, MethodID as MethodID$1, AttemptID as AttemptID$1, Attempt as Attempt$1, CommandAttempt as CommandAttempt$1, Event, Info as Info$1, Method as Method$1 } from '../../schema/src/integration.mjs';
import { node as node$1, Service as Service$1, Key, External, expiring } from './credential.mjs';
import { create, changes } from './state.mjs';
import { node as node$2, Service as Service$2 } from './bus.mjs';
import { key } from './integration/connection.mjs';
import { node as node$3, Service as Service$3, collectStream } from '../../util/src/process.mjs';
import { validateFields, validateAnswer } from './form.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fnUntraced, uninterruptible, suspend, asVoid, exit, ensuring, forEach, void as void_, sleep, forkIn, logInfo, andThen, fn, die, onExit, flatMap, forkScoped, fail, catchCause, logWarning, mapError } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Scope, close, fork, provide } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Scope.mjs';
import { makeUnsafe, modify, update, get } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/SynchronizedRef.mjs';
import { currentTimeMillis } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';
import { isSuccess, isFailure, void as void_$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Exit.mjs';
import { sliding, clear, take, offerUnsafe } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Queue.mjs';
import { make } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/process/ChildProcess.mjs';
import { decodeText, tap, runDrain } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { join } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Fiber.mjs';
import { equals } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Equal.mjs';
import { squash } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';
import { Service as Service$4 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { toMillis, minutes, seconds } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';
import { TaggedError, Defect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const ID = ID$1;
const MethodID = MethodID$1;
const AttemptID = AttemptID$1;
const Method = Method$1;
const Info = Info$1;
const Attempt = Attempt$1;
const CommandAttempt = CommandAttempt$1;
class CodeRequiredError extends TaggedError()("Integration.CodeRequired", {
  attemptID: AttemptID
}) {
}
class AuthorizationError extends TaggedError()("Integration.Authorization", {
  cause: Defect()
}) {
  get message() {
    const cause = this.cause;
    if (cause instanceof Error && cause.message) return cause.message;
    return "Authorization failed";
  }
}
class AttemptNotFoundError extends TaggedError()("Integration.AttemptNotFound", {
  integrationID: ID,
  attemptID: AttemptID
}) {
}
class Service extends Service$4()("@opencode/Integration") {
}
const attemptLifetime = toMillis(minutes(10));
const terminalRetention = toMillis(minutes(1));
const scrubInterval = seconds(30);
const layer = effect(
  Service,
  gen(function* () {
    const credentials = yield* Service$1;
    const bus = yield* Service$2;
    const processes = yield* Service$3;
    const scope = yield* Scope;
    const attempts = makeUnsafe(/* @__PURE__ */ new Map());
    const commandAttempts = makeUnsafe(/* @__PURE__ */ new Map());
    const statuses = /* @__PURE__ */ new Map();
    const statusKey = (integrationID, connection) => `${integrationID}:${key(connection)}`;
    const state = create({
      name: "integration",
      initial: () => ({ integrations: /* @__PURE__ */ new Map() }),
      editor: (editor) => {
        const ensure = (id) => {
          const current = editor.integrations.get(id) ?? {
            ref: { id, name: id },
            methods: [],
            implementations: /* @__PURE__ */ new Map()
          };
          if (!editor.integrations.has(id)) editor.integrations.set(id, current);
          return current;
        };
        return {
          list: () => Array.from(editor.integrations.values(), (entry) => entry.ref),
          get: (id) => editor.integrations.get(id)?.ref,
          update: (id, update) => {
            const current = ensure(id);
            update(current.ref);
            current.ref.id = id;
          },
          remove: (id) => editor.integrations.delete(id),
          method: {
            list: (integrationID) => editor.integrations.get(integrationID)?.methods ?? [],
            update: (implementation) => {
              const current = ensure(implementation.integrationID);
              const index = current.methods.findIndex((method) => sameMethod(method, implementation.method));
              if (index === -1) current.methods.push(implementation.method);
              else current.methods[index] = implementation.method;
              if ("authorize" in implementation) {
                current.implementations.set(implementation.method.id, implementation);
              }
            },
            remove: (integrationID, method) => {
              const current = editor.integrations.get(integrationID);
              if (!current) return;
              const index = current.methods.findIndex((candidate) => sameMethod(candidate, method));
              if (index !== -1) current.methods.splice(index, 1);
              if (method.type === "oauth") current.implementations.delete(method.id);
            }
          }
        };
      },
      notify: changes(
        (data) => Array.from(data.integrations.values(), (entry) => project(entry, resolveConnections(entry, []))).toSorted(
          (a, b) => a.name.localeCompare(b.name)
        ),
        () => bus.publish(Event.Updated, {}).pipe(asVoid)
      )
    });
    const sorted = /* @__PURE__ */ new WeakMap();
    const sortedEntries = () => {
      const integrations = state.get().integrations;
      const cached = sorted.get(integrations);
      if (cached) return cached;
      const entries = Array.from(integrations.values()).toSorted((a, b) => a.ref.name.localeCompare(b.ref.name));
      sorted.set(integrations, entries);
      return entries;
    };
    const createCredential = fnUntraced(function* (input) {
      if (input.label !== void 0) return yield* credentials.create(input);
      const name = state.get().integrations.get(input.integrationID)?.ref.name ?? input.integrationID;
      const labels = new Set((yield* credentials.list(input.integrationID)).map((credential) => credential.label));
      const label = Array.from({ length: labels.size + 1 }, (_, index) => index === 0 ? name : `${name} ${index + 1}`).find(
        (candidate) => !labels.has(candidate)
      ) ?? name;
      return yield* credentials.create({ ...input, label });
    });
    const resolveConnections = (entry, saved) => {
      const credentials2 = saved.map((credential) => ({
        type: "credential",
        id: credential.id,
        label: credential.label,
        method: credential.value.type
      })).toReversed();
      const env = (entry?.methods ?? []).filter((method) => method.type === "env").flatMap((method) => method.names.filter((name) => process.env[name])).map((name) => ({ type: "env", name }));
      return [...credentials2, ...env];
    };
    const project = (entry, connections) => Info.make({
      id: entry.ref.id,
      name: entry.ref.name,
      ...entry.ref.metadata === void 0 ? {} : { metadata: entry.ref.metadata },
      methods: entry.methods,
      connections: connections.map((connection) => {
        const status = statuses.get(statusKey(entry.ref.id, connection));
        return status ? { ...connection, status } : connection;
      })
    });
    const authorize = (effect) => effect.pipe(mapError((cause) => new AuthorizationError({ cause })));
    const close$1 = (attemptScope) => close(attemptScope, void_$1).pipe(forkIn(scope, { startImmediately: true }), asVoid);
    const message = (cause) => {
      const error = squash(cause);
      return error instanceof Error ? error.message : String(error);
    };
    const claim = fnUntraced(function* (ref, attemptID, exit) {
      const now = yield* currentTimeMillis;
      const attempt = yield* modify(ref, (current) => {
        const match = current.get(attemptID);
        if (!match || match.status !== "pending" || match.persisting) return [void 0, current];
        const next = isSuccess(exit) ? { ...match, persisting: true } : {
          status: "failed",
          integrationID: match.integrationID,
          message: message(exit.cause),
          time: match.time,
          removeAt: now + terminalRetention
        };
        return [match, new Map(current).set(attemptID, next)];
      });
      if (attempt && isFailure(exit)) yield* close$1(attempt.scope);
      return attempt;
    });
    const record = fnUntraced(function* (ref, attemptID, attempt, persistence) {
      const settledAt = yield* currentTimeMillis;
      const terminal = isSuccess(persistence) ? {
        status: "complete",
        integrationID: attempt.integrationID,
        time: attempt.time,
        removeAt: settledAt + terminalRetention
      } : {
        status: "failed",
        integrationID: attempt.integrationID,
        message: message(persistence.cause),
        time: attempt.time,
        removeAt: settledAt + terminalRetention
      };
      yield* update(ref, (current) => new Map(current).set(attemptID, terminal));
    });
    const settle = fnUntraced(function* (attemptID, exit$1) {
      const attempt = yield* claim(attempts, attemptID, exit$1);
      if (!attempt || isFailure(exit$1)) return;
      yield* gen(function* () {
        const persistence = yield* suspend(() => {
          const implementation = state.get().integrations.get(attempt.integrationID)?.implementations.get(attempt.methodID);
          return createCredential({
            integrationID: attempt.integrationID,
            label: attempt.label ?? implementation?.label?.(exit$1.value),
            value: exit$1.value
          });
        }).pipe(asVoid, exit);
        yield* record(attempts, attemptID, attempt, persistence);
        yield* persistence;
      }).pipe(ensuring(close$1(attempt.scope)));
    }, uninterruptible);
    const settleCommand = fnUntraced(function* (attemptID, exit$1) {
      const attempt = yield* claim(commandAttempts, attemptID, exit$1);
      if (!attempt || isFailure(exit$1)) return;
      const persistence = yield* createCredential({
        integrationID: attempt.integrationID,
        label: attempt.label,
        value: Key.make({ type: "key", key: exit$1.value })
      }).pipe(asVoid, exit);
      yield* record(commandAttempts, attemptID, attempt, persistence);
      yield* close$1(attempt.scope);
    }, uninterruptible);
    const scrub = fnUntraced(function* (ref, expire) {
      const now = yield* currentTimeMillis;
      const expired = yield* modify(ref, (current) => {
        const next = new Map(current);
        const closed = [];
        for (const [id, attempt] of current) {
          if (attempt.status === "pending" && !attempt.persisting && attempt.time.expires <= now) {
            closed.push([id, attempt]);
            next.set(id, {
              status: "expired",
              integrationID: attempt.integrationID,
              time: attempt.time,
              removeAt: now + terminalRetention
            });
            continue;
          }
          if (attempt.status !== "pending" && attempt.removeAt <= now) next.delete(id);
        }
        return [closed, next];
      });
      yield* forEach(expired, ([id, attempt]) => expire(id, attempt), { discard: true });
    });
    const cancel = fnUntraced(function* (ref, input, before = void_) {
      const attempt = yield* modify(ref, (current) => {
        const match = current.get(input.attemptID);
        if (!match || match.integrationID !== input.integrationID || match.status !== "pending" || match.persisting)
          return [void 0, current];
        const next = new Map(current);
        next.delete(input.attemptID);
        return [match, next];
      });
      if (!attempt) return;
      yield* before;
      yield* close(attempt.scope, void_$1);
    });
    const startScrubber = fnUntraced(function* (ref, expire) {
      const wake = yield* sliding(1);
      yield* gen(function* () {
        while (true) {
          yield* clear(wake);
          if ((yield* get(ref)).size === 0) {
            yield* take(wake);
            continue;
          }
          yield* sleep(scrubInterval);
          yield* scrub(ref, expire);
        }
      }).pipe(forkIn(scope, { startImmediately: true }));
      return () => offerUnsafe(wake, void 0);
    });
    const wakeOAuth = yield* startScrubber(
      attempts,
      (attemptID, attempt) => logInfo("integration oauth attempt closed", {
        integrationID: attempt.integrationID,
        attemptID,
        reason: "expired"
      }).pipe(andThen(close$1(attempt.scope)))
    );
    const wakeCommand = yield* startScrubber(commandAttempts, (_, attempt) => close$1(attempt.scope));
    const connectOAuth = fn("Integration.oauth.connect")(function* (input) {
      const method = state.get().integrations.get(input.integrationID)?.implementations.get(input.methodID);
      if (!method) {
        return yield* die(new Error(`OAuth method not found: ${input.integrationID}/${input.methodID}`));
      }
      const answer = input.answer ?? {};
      const invalid = answerError(method.method.form, answer);
      if (invalid) return yield* new AuthorizationError({ cause: new Error(invalid) });
      const attemptScope = yield* fork(scope);
      const authorization = yield* authorize(method.authorize(answer)).pipe(
        provide(attemptScope),
        onExit((exit) => isFailure(exit) ? close(attemptScope, exit) : void_)
      );
      const id = AttemptID.create();
      const created = yield* currentTimeMillis;
      const time = { created, expires: authorization.expiresAt ?? created + attemptLifetime };
      yield* update(
        attempts,
        (current) => new Map(current).set(id, {
          status: "pending",
          completing: authorization.mode === "auto",
          persisting: false,
          authorization,
          integrationID: input.integrationID,
          methodID: input.methodID,
          label: input.label,
          scope: attemptScope,
          time
        })
      );
      wakeOAuth();
      if (authorization.mode === "auto") {
        yield* authorization.callback.pipe(
          exit,
          flatMap((exit) => settle(id, exit)),
          forkIn(attemptScope, { startImmediately: true })
        );
      }
      return new Attempt({
        attemptID: id,
        url: authorization.url,
        instructions: authorization.instructions,
        mode: authorization.mode,
        ...authorization.mode === "auto" && authorization.submit ? { paste: true } : {},
        time
      });
    });
    const connectCommand = fn("Integration.command.connect")(function* (input) {
      const method = state.get().integrations.get(input.integrationID)?.methods.find((method2) => method2.type === "command" && method2.id === input.methodID);
      if (!method || method.type !== "command" || !method.command[0]) {
        return yield* die(new Error(`Command method not found: ${input.integrationID}/${input.methodID}`));
      }
      const attemptScope = yield* fork(scope);
      const attemptID = AttemptID.create();
      const created = yield* currentTimeMillis;
      const time = { created, expires: created + attemptLifetime };
      yield* update(
        commandAttempts,
        (current) => new Map(current).set(attemptID, {
          status: "pending",
          integrationID: input.integrationID,
          label: input.label,
          persisting: false,
          scope: attemptScope,
          time
        })
      );
      wakeCommand();
      yield* gen(function* () {
        const handle = yield* processes.spawn(
          make(method.command[0], method.command.slice(1), {
            extendEnv: true,
            stdin: "ignore"
          })
        );
        const stdout = yield* collectStream(handle.stdout, void 0).pipe(forkScoped);
        yield* handle.stderr.pipe(
          decodeText,
          tap(
            (chunk) => update(commandAttempts, (current) => {
              const attempt = current.get(attemptID);
              if (!attempt || attempt.status !== "pending") return current;
              const message2 = (attempt.message ?? "") + chunk;
              return new Map(current).set(attemptID, { ...attempt, message: message2 });
            })
          ),
          runDrain
        );
        const exitCode = yield* handle.exitCode;
        if (exitCode !== 0) {
          const attempt = (yield* get(commandAttempts)).get(attemptID);
          return yield* fail(new Error(attempt?.message?.trim() || `Authentication command exited ${exitCode}`));
        }
        const credential = (yield* join(stdout)).buffer.toString("utf8").trim();
        if (!credential) return yield* fail(new Error("Authentication command returned no credential"));
        return credential;
      }).pipe(
        provide(attemptScope),
        exit,
        flatMap((exit) => settleCommand(attemptID, exit)),
        forkIn(attemptScope, { startImmediately: true })
      );
      return CommandAttempt.make({ attemptID, time });
    });
    return Service.of({
      transform: state.transform,
      reload: state.reload,
      revision: state.revision,
      get: fn("Integration.get")(function* (id) {
        const entry = state.get().integrations.get(id);
        if (!entry) return void 0;
        return project(entry, resolveConnections(entry, yield* credentials.list(id)));
      }),
      list: fn("Integration.list")(function* () {
        const saved = Map.groupBy(yield* credentials.all(), (credential) => credential.integrationID);
        return sortedEntries().map((entry) => project(entry, resolveConnections(entry, saved.get(entry.ref.id) ?? [])));
      }),
      connection: {
        active: fn("Integration.connection.active")(function* (id) {
          const entry = state.get().integrations.get(id);
          return resolveConnections(entry, yield* credentials.list(id))[0];
        }),
        resolve: fn("Integration.connection.resolve")(function* (connection) {
          if (connection.type === "env") {
            const key = process.env[connection.name];
            return key ? Key.make({ type: "key", key }) : void 0;
          }
          const credential = yield* credentials.get(connection.id);
          if (!credential) return void 0;
          if (credential.value.type !== "oauth") return credential.value;
          const refresh = state.get().integrations.get(credential.integrationID)?.implementations.get(credential.value.methodID)?.refresh;
          if (!refresh || !expiring(credential.value, yield* currentTimeMillis))
            return credential.value;
          return yield* authorize(credentials.refresh(credential.id, { stale: expiring, refresh }));
        }),
        key: fn("Integration.connection.key")(function* (input) {
          const method = state.get().integrations.get(input.integrationID)?.methods.find((method2) => method2.type === "key");
          if (!method) return yield* die(new Error(`Key method not found: ${input.integrationID}`));
          const answer = input.answer ?? {};
          const invalid = answerError(method.form, answer, "Key");
          if (invalid) return yield* new AuthorizationError({ cause: new Error(invalid) });
          yield* createCredential({
            integrationID: input.integrationID,
            label: input.label,
            value: Key.make({
              type: "key",
              key: input.key,
              ...Object.keys(answer).length > 0 ? { metadata: answer } : {}
            })
          });
        }),
        external: fn("Integration.connection.external")(function* (input) {
          const method = state.get().integrations.get(input.integrationID)?.methods.find((method2) => method2.type === "external" && method2.id === input.methodID);
          if (method?.type !== "external")
            return yield* new AuthorizationError({ cause: new Error(`External method not found: ${input.methodID}`) });
          const answer = input.answer ?? {};
          const invalid = answerError(method.form, answer, "External");
          if (invalid) return yield* new AuthorizationError({ cause: new Error(invalid) });
          yield* createCredential({
            integrationID: input.integrationID,
            label: input.label,
            value: External.make({
              type: "external",
              methodID: method.id,
              ...Object.keys(answer).length > 0 ? { metadata: answer } : {}
            })
          });
        }),
        activate: fn("Integration.connection.activate")((credentialID) => credentials.activate(credentialID)),
        remove: fn("Integration.connection.remove")(function* (credentialID) {
          const credential = yield* credentials.get(credentialID);
          const value = credential?.value;
          const revoke = credential && value?.type === "oauth" ? state.get().integrations.get(credential.integrationID)?.implementations.get(value.methodID)?.revoke : void 0;
          if (credential && value?.type === "oauth" && revoke)
            yield* revoke(value).pipe(
              catchCause(
                (cause) => logWarning("remote sign-out was not confirmed; removing the local credential", {
                  integrationID: credential.integrationID,
                  cause
                })
              )
            );
          yield* credentials.remove(credentialID);
        }),
        status: fn("Integration.connection.status")(function* (input) {
          const key = statusKey(input.integrationID, input.connection);
          if (equals(statuses.get(key), input.status)) return;
          if (input.status) statuses.set(key, input.status);
          if (!input.status) statuses.delete(key);
          yield* bus.publish(Event.Updated, {});
        })
      },
      oauth: {
        connect: connectOAuth,
        status: fn("Integration.oauth.status")(function* (input) {
          const attempt = (yield* get(attempts)).get(input.attemptID);
          if (!attempt || attempt.integrationID !== input.integrationID) return yield* new AttemptNotFoundError(input);
          if (attempt.status === "failed") {
            return { status: attempt.status, message: attempt.message ?? "Authorization failed", time: attempt.time };
          }
          return { status: attempt.status, time: attempt.time };
        }),
        complete: fn("Integration.oauth.complete")(function* (input) {
          const attempt = yield* modify(attempts, (current) => {
            const match = current.get(input.attemptID);
            if (!match || match.integrationID !== input.integrationID) return [void 0, current];
            if (match.status !== "pending" || match.completing) return [match, current];
            if (match.authorization.mode === "code" && input.code === void 0) return [match, current];
            return [match, new Map(current).set(input.attemptID, { ...match, completing: true })];
          });
          if (!attempt) return yield* new AttemptNotFoundError(input);
          if (attempt.status !== "pending") return;
          if (attempt.authorization.mode === "auto" && attempt.authorization.submit && input.code !== void 0)
            return yield* authorize(attempt.authorization.submit(input.code));
          if (attempt.authorization.mode === "code" && input.code === void 0) {
            return yield* new CodeRequiredError({ attemptID: input.attemptID });
          }
          if (attempt.completing)
            return yield* die(new Error(`OAuth attempt already completing: ${input.attemptID}`));
          const callback = attempt.authorization.mode === "auto" ? attempt.authorization.callback : attempt.authorization.callback(input.code);
          const exit$1 = yield* authorize(callback).pipe(exit);
          yield* settle(input.attemptID, exit$1);
          if (isFailure(exit$1)) return yield* exit$1;
        }),
        cancel: fn("Integration.oauth.cancel")(
          (input) => cancel(
            attempts,
            input,
            logInfo("integration oauth attempt closed", {
              integrationID: input.integrationID,
              attemptID: input.attemptID,
              reason: "cancelled"
            })
          )
        )
      },
      command: {
        connect: connectCommand,
        status: fn("Integration.command.status")(function* (input) {
          const attempt = (yield* get(commandAttempts)).get(input.attemptID);
          if (!attempt || attempt.integrationID !== input.integrationID) return yield* new AttemptNotFoundError(input);
          if (attempt.status === "pending") {
            return {
              status: attempt.status,
              ...attempt.message ? { message: attempt.message } : {},
              time: attempt.time
            };
          }
          if (attempt.status === "failed") {
            return { status: attempt.status, message: attempt.message ?? "Authentication failed", time: attempt.time };
          }
          return { status: attempt.status, time: attempt.time };
        }),
        cancel: fn("Integration.command.cancel")((input) => cancel(commandAttempts, input))
      }
    });
  })
);
const sameMethod = (a, b) => a.type === b.type && (!("id" in a) || !("id" in b) || a.id === b.id);
const answerError = (form, answer, method) => {
  if (form) return validateFields(form) ?? validateAnswer(form, answer);
  if (method && Object.keys(answer).length > 0) return `${method} method does not accept a form answer`;
};
const node = makeLocationNode({
  service: Service,
  layer,
  deps: [node$1, node$2, node$3]
});

export { Attempt, AttemptID, AttemptNotFoundError, AuthorizationError, CodeRequiredError, CommandAttempt, Event, ID, Info, Method, MethodID, Service, node };
