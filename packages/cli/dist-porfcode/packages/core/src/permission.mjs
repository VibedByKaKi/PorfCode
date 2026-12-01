import * as Permission from "./permission.mjs";
import { makeLocationNode } from '../../util/src/effect/app-node.mjs';
import { isRecord } from '../../util/src/record.mjs';
import { Event, ID as ID$1, Ruleset } from '../../schema/src/permission.mjs';
export { Rule } from '../../schema/src/permission.mjs';
import { node as node$1, Service as Service$2 } from './bus.mjs';
import { node as node$2, Service as Service$3 } from './location.mjs';
import { node as node$3, Service as Service$4 } from './agent.mjs';
import { NotFoundError as NotFoundError$1 } from './session/error.mjs';
import '../../schema/src/session.mjs';
import { node as node$4, Service as Service$5 } from './session/store.mjs';
import { fromRules, evaluateAll, fallback, override, relevant, evaluate as evaluate$1 } from './permission/policy.mjs';
export { ignoresCase, pathActions } from './permission/policy.mjs';
import { node as node$5, Service as Service$6 } from './permission/saved.mjs';
import { node as node$6, Service as Service$7 } from './plugin/hooks.mjs';
import { Service as Service$1, Reference } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, forEach, ensuring, uninterruptible, addFinalizer, fnUntraced, fn, die, uninterruptibleMask, catchTag, sync, undefined as undefined_, acquireRelease, onError } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { fail, await as _await, succeed, make } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Deferred.mjs';
import { TaggedError, String, optional, Array as ArraySchema } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const missingAgentPermissions = [{ action: "*", resource: "*", effect: "deny" }];
const ID = ID$1;
const invocation = (context) => ({
  sessionID: context.sessionID,
  agent: context.agent,
  source: { type: "tool", messageID: context.messageID, id: context.id }
});
const Unattended = Reference("@opencode/Permission/Unattended", {
  defaultValue: () => void 0
});
class DeclinedError extends TaggedError()("Permission.DeclinedError", {}) {
}
class CorrectedError extends TaggedError()("Permission.CorrectedError", {
  feedback: String
}) {
  get message() {
    return this.feedback;
  }
}
class BlockedError extends TaggedError()("Permission.BlockedError", {
  rules: Ruleset,
  permission: String,
  resources: ArraySchema(String),
  reason: String.pipe(optional)
}) {
  get message() {
    return this.reason ?? `Permission denied: ${this.permission}`;
  }
}
class NotFoundError extends TaggedError()("Permission.NotFoundError", {
  requestID: ID
}) {
}
function site(url) {
  const origin = /^https?:\/\/[^/\\?#@\s*]+(?=[/\\?#]|$)/i.exec(url)?.[0];
  if (origin) return [origin, `${origin}/*`];
  return /[*?]/.test(url) ? [] : [url];
}
function evaluate(action, resource, ...rulesets) {
  return evaluate$1(fromRules(...rulesets), action, resource);
}
class Service extends Service$1()("@opencode/Permission") {
}
const layer = effect(
  Service,
  gen(function* () {
    const bus = yield* Service$2;
    const location$1 = yield* Service$3;
    const agents = yield* Service$4;
    const sessions = yield* Service$5;
    const saved = yield* Service$6;
    const hooks = yield* Service$7;
    const pending = /* @__PURE__ */ new Map();
    const parents = /* @__PURE__ */ new Map();
    let closed = false;
    const close = gen(function* () {
      closed = true;
      yield* forEach(
        Array.from(pending.values()),
        (item) => bus.publish(Event.Replied, {
          sessionID: item.request.sessionID,
          requestID: item.request.id,
          reply: "reject"
        }).pipe(ensuring(fail(item.deferred, new DeclinedError())))
      );
      pending.clear();
    }).pipe(uninterruptible);
    yield* addFinalizer(() => close);
    const savedPolicy = fnUntraced(function* () {
      return fromRules(
        (yield* saved.list({ projectID: location$1.project.id })).map(
          (item) => ({
            action: item.action,
            resource: item.resource,
            effect: "allow"
          })
        )
      );
    });
    const configured = fnUntraced(function* (sessionID, agentID) {
      const session = yield* sessions.get(sessionID);
      if (!session) return yield* new NotFoundError$1({ sessionID });
      const agent = yield* agents.resolve(agentID ?? session.agent);
      return fromRules(agent?.permissions ?? missingAgentPermissions, session.permissions ?? []);
    });
    const nested = (call, parent) => acquireRelease(
      // A call nested in a nested call shows on the row the outer one shows on.
      sync(() => void parents.set(call, parents.get(parent) ?? parent)),
      () => sync(() => void parents.delete(call))
    );
    function row(source) {
      const parent = source && parents.get(source.id);
      return parent ? { ...source, id: parent } : source;
    }
    const evaluateInput = fnUntraced(function* (input) {
      const base = yield* configured(input.sessionID, input.agent);
      if (evaluateAll(base, input.action, input.resources) === "deny")
        return { effect: "deny", policy: base };
      const effective = fallback(base, yield* savedPolicy());
      const effect = evaluateAll(effective, input.action, input.resources);
      const event = yield* hooks.trigger("permission", "evaluate", {
        sessionID: input.sessionID,
        agent: input.agent,
        action: input.action,
        resources: input.resources,
        metadata: input.metadata,
        source: row(input.source),
        effect
      });
      const unattended = yield* Unattended;
      if (event.effect !== "ask" || unattended === void 0)
        return { effect: event.effect, message: event.message, policy: effective };
      const settled = effect === "ask" ? override(effective, unattended) : fromRules(unattended);
      if ((effect === "ask" || input.resources.length > 0) && evaluateAll(settled, input.action, input.resources) === "allow")
        return { effect: "allow", policy: effective };
      return {
        effect: "deny",
        message: `Permission ${input.action} needs approval, and nobody is present to give it`,
        policy: effective
      };
    });
    const blocked = (input, result) => new BlockedError({
      rules: relevant(result.policy, input.action),
      permission: input.action,
      resources: input.resources,
      reason: result.message
    });
    function request(input, message) {
      return {
        id: input.id ?? ID.create(),
        sessionID: input.sessionID,
        action: input.action,
        resources: input.resources,
        save: input.save,
        metadata: input.metadata && withoutUndefined(input.metadata),
        source: row(input.source),
        message
      };
    }
    const create = (request2, agent) => uninterruptible(
      gen(function* () {
        const deferred = yield* make();
        const item = { request: request2, agent, deferred };
        if (closed) {
          yield* fail(deferred, new DeclinedError());
          return item;
        }
        if (pending.has(request2.id))
          return yield* die(new Error(`Duplicate pending permission ID: ${request2.id}`));
        pending.set(request2.id, item);
        yield* bus.publish(Event.Asked, request2).pipe(onError(() => sync(() => pending.delete(request2.id))));
        return item;
      })
    );
    const ask = fn("Permission.ask")(function* (input) {
      if (closed) return { id: input.id ?? ID.create(), effect: "deny" };
      const result = yield* evaluateInput(input);
      const value = request(input, result.message);
      if (result.effect === "ask") yield* create(value, input.agent);
      return { id: value.id, effect: result.effect };
    });
    const assert = fn("Permission.assert")(
      (input) => gen(function* () {
        if (closed) return yield* die(new DeclinedError());
        const result = yield* evaluateInput(input);
        return yield* uninterruptibleMask(
          (restore) => gen(function* () {
            if (result.effect === "deny") return yield* blocked(input, result);
            if (result.effect === "allow") return;
            const item = yield* create(request(input, result.message), input.agent);
            return yield* restore(_await(item.deferred)).pipe(
              // Deliberate defect tunnel: leaves wrap execution in blanket `mapError`, which
              // must not convert a user's decline into model-facing tool output. The decline
              // resurfaces as a typed failure at SessionModelRequest.executeTool. A decline
              // WITH feedback (CorrectedError) intentionally stays typed so the leaf can turn
              // it into ToolFailure and the model continues.
              catchTag("Permission.DeclinedError", (error) => die(error)),
              ensuring(
                sync(() => {
                  pending.delete(item.request.id);
                })
              )
            );
          })
        );
      })
    );
    const assertNotDenied = fn("Permission.assertNotDenied")(function* (input) {
      const result = yield* evaluateInput(input);
      if (result.effect !== "deny") return;
      return yield* blocked(input, result);
    });
    const allows = fn("Permission.allows")(function* (input) {
      if (closed) return false;
      return (yield* evaluateInput(input)).effect === "allow";
    });
    const reply = fn("Permission.reply")(
      (input) => uninterruptible(
        gen(function* () {
          const existing = pending.get(input.requestID);
          if (!existing) return yield* new NotFoundError({ requestID: input.requestID });
          yield* bus.publish(Event.Replied, {
            sessionID: existing.request.sessionID,
            requestID: existing.request.id,
            reply: input.reply
          });
          if (input.reply === "reject") {
            yield* fail(
              existing.deferred,
              input.message ? new CorrectedError({ feedback: input.message }) : new DeclinedError()
            );
            pending.delete(input.requestID);
            for (const [id, item] of pending) {
              if (item.request.sessionID !== existing.request.sessionID) continue;
              if (item.request.source?.messageID !== existing.request.source?.messageID) continue;
              yield* bus.publish(Event.Replied, {
                sessionID: item.request.sessionID,
                requestID: item.request.id,
                reply: "reject"
              });
              yield* fail(
                item.deferred,
                input.message ? new CorrectedError({ feedback: input.message }) : new DeclinedError()
              );
              pending.delete(id);
            }
            return;
          }
          if (input.reply === "always" && existing.request.save?.length) {
            yield* saved.add({
              projectID: location$1.project.id,
              action: existing.request.action,
              resources: existing.request.save
            });
          }
          yield* succeed(existing.deferred, void 0);
          pending.delete(input.requestID);
          if (input.reply !== "always" || !existing.request.save?.length) return;
          for (const [id, item] of pending) {
            const result = yield* evaluateInput({ ...item.request, agent: item.agent }).pipe(
              catchTag("Session.NotFoundError", () => undefined_)
            );
            if (result?.effect !== "allow") continue;
            yield* bus.publish(Event.Replied, {
              sessionID: item.request.sessionID,
              requestID: item.request.id,
              reply: "always"
            });
            yield* succeed(item.deferred, void 0);
            pending.delete(id);
          }
        })
      )
    );
    const list = fn("Permission.list")(function* () {
      return Array.from(pending.values(), (item) => item.request);
    });
    const get = fn("Permission.get")(function* (id) {
      return pending.get(id)?.request;
    });
    const forSession = fn("Permission.forSession")(function* (sessionID) {
      return Array.from(pending.values(), (item) => item.request).filter((request2) => request2.sessionID === sessionID);
    });
    return Service.of({ ask, assert, assertNotDenied, allows, reply, get, forSession, list, nested, close });
  })
);
function withoutUndefined(record) {
  return Object.fromEntries(
    Object.entries(record).filter(([, value]) => value !== void 0).map(([key, value]) => [key, isRecord(value) ? withoutUndefined(value) : value])
  );
}
const node = makeLocationNode({
  service: Service,
  layer,
  deps: [node$1, node$2, node$3, node$4, node$5, node$6]
});

export { BlockedError, CorrectedError, DeclinedError, Event, ID, NotFoundError, Ruleset, Service, Unattended, evaluate, invocation, node, site };
