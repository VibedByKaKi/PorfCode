import * as Event from "./event.mjs";
import { statics, optional } from './schema.mjs';
import { ascending } from './identifier.mjs';
import { Ref } from './location.mjs';
import { String, isStartingWith, brand, annotate, Int, isGreaterThanOrEqualTo, Struct, Literal, Record, decodeTo, toType, Unknown, Finite } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { transform } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/SchemaTransformation.mjs';

const ID = String.check(isStartingWith("evt_")).pipe(
  brand("Event.ID"),
  annotate({ identifier: "Event.ID" }),
  statics((schema) => ({ create: () => schema.make("evt_" + ascending()) }))
);
const Seq = Int.check(isGreaterThanOrEqualTo(0)).pipe(
  brand("Event.Seq"),
  annotate({ identifier: "Event.Seq" })
);
const Version = Int.check(isGreaterThanOrEqualTo(1)).pipe(
  brand("Event.Version"),
  annotate({ identifier: "Event.Version" })
);
const DurableEnvelope = Struct({ aggregateID: String, seq: Seq, version: Version });
function durable(input) {
  const data = Struct(input.schema);
  const durable2 = Struct({
    aggregateID: DurableEnvelope.fields.aggregateID,
    seq: DurableEnvelope.fields.seq,
    version: Literal(input.durable.version).pipe(
      decodeTo(
        toType(Version),
        transform({
          decode: () => Version.make(input.durable.version),
          encode: () => input.durable.version
        })
      )
    )
  });
  return Struct({
    id: ID,
    created: Finite,
    metadata: optional(Record(String, Unknown)),
    type: Literal(input.type),
    durable: durable2,
    location: optional(Ref),
    data
  }).annotate({ identifier: input.identifier ?? input.type }).pipe(
    statics(() => ({
      type: input.type,
      durability: "durable",
      durable: input.durable,
      data
    }))
  );
}
function ephemeral(input) {
  const data = Struct(input.schema);
  return Struct({
    id: ID,
    created: Finite,
    metadata: optional(Record(String, Unknown)),
    type: Literal(input.type),
    location: optional(Ref),
    data
  }).annotate({ identifier: input.identifier ?? input.type }).pipe(
    statics(() => ({
      type: input.type,
      durability: "ephemeral",
      durable: void 0,
      data
    }))
  );
}
function inventory(...definitions) {
  return Object.freeze(definitions);
}
function latest(definitions) {
  return readonlyMap(
    definitions.reduce((result, definition) => {
      const existing = result.get(definition.type);
      if (!existing) {
        result.set(definition.type, definition);
        return result;
      }
      if (definition.durable && existing.durable && definition.durable.version !== existing.durable.version) {
        if (definition.durable.version > existing.durable.version) result.set(definition.type, definition);
        return result;
      }
      if (definition !== existing) throw new Error(`Duplicate latest event definition for ${definition.type}`);
      return result;
    }, /* @__PURE__ */ new Map())
  );
}
function versionedType(type, version) {
  return `${type}.${version}`;
}
function durableMap(definitions) {
  return readonlyMap(
    definitions.reduce((result, definition) => {
      if (definition.durability !== "durable") return result;
      const key = versionedType(definition.type, definition.durable.version);
      if (result.has(key)) throw new Error(`Duplicate durable event definition for ${key}`);
      result.set(key, definition);
      return result;
    }, /* @__PURE__ */ new Map())
  );
}
function readonlyMap(map) {
  const result = Object.freeze({
    get size() {
      return map.size;
    },
    entries: () => map.entries(),
    forEach: (callback, thisArg) => map.forEach((value, key) => callback.call(thisArg, value, key, result)),
    get: (key) => map.get(key),
    has: (key) => map.has(key),
    keys: () => map.keys(),
    values: () => map.values(),
    [Symbol.iterator]: () => map[Symbol.iterator]()
  });
  return result;
}

export { ID, Seq, Version, durable, durableMap, ephemeral, inventory, latest, versionedType };
