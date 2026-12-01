import * as Rpc from "./rpc.mjs";
import { ID } from '../../schema/src/event.mjs';
import { makeLocationNode } from '../../util/src/effect/app-node.mjs';
import { node as node$1, Service as Service$1 } from './bus.mjs';
import { node as node$2, Service as Service$2 } from './location.mjs';
import { statics, optional } from '../../schema/src/schema.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fn, acquireRelease, sync, fail, asVoid, mapError, suspend, catch as catch_, catchDefect, logError, andThen, raceFirst, flatMap, die, try as try_, tryPromise, succeed as succeed$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Ref } from '../../schema/src/location.mjs';
import { make, isDone, await as _await, succeed } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Deferred.mjs';
import { fail as fail$1, provideService, mapEffect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { Service as Service$3 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { isSchema, encodeUnknownEffect, decodeUnknownEffect, make as make$1, Struct, Finite, Literal, Record, Unknown, String } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fromJsonSchemaDocument } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/SchemaRepresentation.mjs';
import { fromSchemaDraft2020_12 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/JsonSchema.mjs';

class Service extends Service$3()("@opencode/Rpc") {
}
class DeclaredError extends Error {
  constructor(type, message, data) {
    super(message);
    this.type = type;
    this.data = data;
  }
}
const layer = effect(
  Service,
  gen(function* () {
    const bus = yield* Service$1;
    const location$1 = yield* Service$2;
    const ref = Ref.make({ directory: location$1.directory, workspaceID: location$1.workspaceID });
    const closed = yield* make();
    const callContext = {
      error: (type, message, data) => new DeclaredError(type, message, data)
    };
    const registrations = /* @__PURE__ */ new Map();
    const definitions = /* @__PURE__ */ new WeakMap();
    const eventsFor = (definition) => {
      const existing = definitions.get(definition);
      if (existing) return existing;
      const events = new Map(
        Object.entries(definition.events).map(([name, event]) => [
          name,
          { event, definition: eventDefinition(eventType(definition, name)) }
        ])
      );
      definitions.set(definition, events);
      return events;
    };
    const register = fn("Rpc.register")(function* (definition, handlers) {
      const entry = { definition, handlers };
      const dispose = sync(() => {
        const remaining = (registrations.get(definition.id) ?? []).filter((candidate) => candidate !== entry);
        if (remaining.length === 0) {
          registrations.delete(definition.id);
          return;
        }
        registrations.set(definition.id, remaining);
      });
      yield* acquireRelease(
        sync(() => registrations.set(definition.id, [...registrations.get(definition.id) ?? [], entry])),
        () => dispose
      );
      const events = eventsFor(definition);
      return {
        dispose,
        events: {
          emit: fn("Rpc.emit")(function* (...args) {
            const registered = events.get(args[0]);
            if (!registered) return yield* fail(new Error(`Unknown RPC event: ${definition.id}.${args[0]}`));
            const event = registered.event;
            const data = yield* encode(event.schema, args[1]);
            return yield* bus.publish(registered.definition, data, {
              location: ref
            }).pipe(asVoid);
          })
        }
      };
    });
    const call = fn("Rpc.call")(function* (rpcID, name, input) {
      if (yield* isDone(closed))
        return yield* fail(failure("rpc.unavailable", `RPC is unavailable: ${rpcID}`));
      const entry = registrations.get(rpcID)?.at(-1);
      if (!entry) return yield* fail(failure("rpc.unavailable", `RPC is unavailable: ${rpcID}`));
      if (!Object.hasOwn(entry.definition.methods, name) || !Object.hasOwn(entry.handlers, name))
        return yield* fail(failure("rpc.method_not_found", `Unknown RPC method: ${rpcID}.${name}`));
      const method = entry.definition.methods[name];
      const handler = entry.handlers[name];
      const parsed = yield* parse(method.input, input).pipe(
        mapError((error) => failure("rpc.invalid_input", errorMessage(error, "Invalid RPC input")))
      );
      const result = yield* suspend(() => {
        const execution = handler(parsed, callContext);
        return execution;
      }).pipe(
        catch_((error) => encodeError(method, error)),
        // Normalize handler bugs here so direct callers can recover just like HTTP callers.
        catchDefect(
          (defect) => logError("rpc handler failed", { rpc: rpcID, method: name, defect }).pipe(
            andThen(fail(failure("rpc.internal", "RPC call failed")))
          )
        ),
        // A long-lived RPC must release its location when the routing cache invalidates it.
        raceFirst(
          _await(closed).pipe(
            andThen(fail(failure("rpc.unavailable", `RPC is unavailable: ${rpcID}`)))
          )
        )
      );
      return yield* encode(method.output, result).pipe(
        mapError((error) => failure("rpc.invalid_output", errorMessage(error, "Invalid RPC output")))
      );
    });
    const client = (definition) => {
      const events = eventsFor(definition);
      const methods = Object.fromEntries(
        Object.entries(definition.methods).map(([name, method]) => [
          name,
          (input) => call(definition.id, name, input).pipe(
            catch_((error) => decodeError(method, error)),
            flatMap((value) => read(method.output, value).pipe(catch_((cause) => die(cause))))
          )
        ])
      );
      return {
        ...methods,
        events: {
          subscribe: (name) => {
            const registered = events.get(name);
            if (!registered) return fail$1(new Error(`Unknown RPC event: ${definition.id}.${name}`));
            return bus.subscribe(registered.definition).pipe(
              provideService(Service$2, location$1),
              mapEffect((payload) => logicalEvent(definition, name, payload, ref))
            );
          }
        }
      };
    };
    return Service.of({ register, call, client, close: succeed(closed, void 0).pipe(asVoid) });
  })
);
const node = makeLocationNode({ service: Service, layer, deps: [node$1, node$2] });
const fields = {
  id: ID,
  created: Finite,
  metadata: optional(Record(String, Unknown)),
  location: optional(Ref)
};
const EventData = Record(String, Unknown);
const jsonSchemas = /* @__PURE__ */ new WeakMap();
function eventType(definition, name) {
  return `rpc.${definition.id}.${name}`;
}
function eventDefinition(type) {
  const data = EventData;
  return Struct({ ...fields, type: Literal(type), data }).pipe(
    statics(() => ({ type, durability: "ephemeral", durable: void 0, data }))
  );
}
function parse(schema, value) {
  if (isSchema(schema)) return decodeUnknownEffect(schema)(value);
  if (isStandardSchema(schema)) {
    return gen(function* () {
      const parsed = yield* try_({ try: () => schema["~standard"].validate(value), catch: (cause) => cause });
      const result = parsed instanceof Promise ? yield* tryPromise({ try: () => parsed, catch: (cause) => cause }) : parsed;
      if (result.issues) return yield* fail(new Error(result.issues.map((issue) => issue.message).join("\n")));
      return result.value;
    });
  }
  return try_({
    try: () => {
      const existing = jsonSchemas.get(schema);
      if (existing) return existing;
      const codec = make$1(
        fromJsonSchemaDocument(fromSchemaDraft2020_12(schema)).ast
      );
      jsonSchemas.set(schema, codec);
      return codec;
    },
    catch: (cause) => cause
  }).pipe(flatMap((codec) => decodeUnknownEffect(codec)(value)));
}
function encode(schema, value) {
  return isSchema(schema) ? encodeUnknownEffect(schema)(value) : parse(schema, value);
}
function encodeError(method, error) {
  if (!(error instanceof DeclaredError)) return die(error);
  if (!method.errors || !Object.hasOwn(method.errors, error.type)) {
    return die(new Error(`Undeclared RPC error: ${error.type}`));
  }
  return encode(method.errors[error.type], error.data).pipe(
    catch_((cause) => die(cause)),
    flatMap((data) => fail(failure(error.type, error.message, data)))
  );
}
function decodeError(method, error) {
  if (!method.errors || !Object.hasOwn(method.errors, error.type)) return fail(error);
  return read(method.errors[error.type], error.data).pipe(
    catch_((cause) => die(cause)),
    flatMap((data) => fail(failure(error.type, error.message, data)))
  );
}
function failure(type, message, data) {
  return data === void 0 ? { type, message } : { type, message, data };
}
function errorMessage(error, fallback) {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  return fallback;
}
function isStandardSchema(schema) {
  return "~standard" in schema;
}
function read(schema, value) {
  return isSchema(schema) ? decodeUnknownEffect(schema)(value) : succeed$1(value);
}
const logicalEvent = fn("Rpc.logicalEvent")(function* (definition, name, payload, ref) {
  const event = definition.events[name];
  const data = yield* read(event.schema, payload.data);
  return {
    ...payload,
    type: eventType(definition, name),
    data,
    location: ref
  };
});

export { Service, eventDefinition, node };
