import * as Bus from "./bus.mjs";
import { Seq, ID, Version, versionedType as versionedType$1, ephemeral as ephemeral$1 } from '../../schema/src/event.mjs';
import { sql } from '../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/sql.mjs';
import { eq, and, lte, gt } from '../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/conditions.mjs';
import { asc } from '../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/select.mjs';
import { node as node$1, Service as Service$2 } from './database/database.mjs';
import { EventSequenceTable, EventTable } from './event/sql.mjs';
import { makeUnsafe } from './effect/keyed-mutex.mjs';
import { makeGlobalNode } from '../../util/src/effect/app-node.mjs';
import { isDeepStrictEqual } from 'node:util';
import { isSqlError } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/sql/SqlError.mjs';
import { Durable } from '../../schema/src/durable-event-manifest.mjs';
import { All } from '../../schema/src/session-event.mjs';
import { event } from '../../schema/src/session-legacy.mjs';
import { AbsolutePath } from '../../schema/src/schema.mjs';
import { Service as Service$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, promise, fnUntraced, orDie, addFinalizer, forEach, die, uninterruptible, catchIf, tap, sync, acquireRelease, andThen, flatMap, map, serviceOption, void as void_, suspend, catchCauseIf, logError, succeed, fn } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { unbounded, shutdown, publish, subscribe, sliding } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/PubSub.mjs';
import { encodeUnknownSync, TaggedError, String, decodeUnknownSync } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { unwrap, fromSubscription, fromPubSub, concat, make, mapEffect, filter, flatMap as flatMap$1, paginate } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { some, none, getOrUndefined, match } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { currentTimeMillis } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';
import { hasInterrupts } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';

const latestSequence = fn("Bus.latestSequence")(function* (db, aggregateID) {
  const row = yield* db.select({ seq: EventSequenceTable.seq }).from(EventSequenceTable).where(eq(EventSequenceTable.aggregate_id, aggregateID)).get().pipe(orDie);
  return row?.seq ?? -1;
});
const reserveSequence = fn("Bus.reserveSequence")(function* (db, aggregateID, seq) {
  yield* db.insert(EventSequenceTable).values([{ aggregate_id: aggregateID, seq }]).onConflictDoUpdate({
    target: EventSequenceTable.aggregate_id,
    set: { seq: sql`max(${EventSequenceTable.seq}, ${seq})` }
  }).run().pipe(orDie);
});
class InvalidDurableEventError extends TaggedError()(
  "Bus.InvalidDurableEvent",
  {
    type: String,
    message: String
  }
) {
}
const envelope = (aggregateID, seq, version) => ({
  aggregateID,
  seq: Seq.make(seq),
  version: Version.make(version)
});
const requireAggregateID = (type, aggregate, data) => {
  const aggregateID = data[aggregate];
  if (typeof aggregateID === "string") return succeed(aggregateID);
  return die(new InvalidDurableEventError({ type, message: `Expected string aggregate field ${aggregate}` }));
};
const decodeStoredData = (definition, data) => decodeUnknownSync(definition.data)(event(definition.type, data));
const decodeSerializedEvent = (event) => {
  const definition = Durable.get(event.type);
  if (!definition?.durable) {
    throw new InvalidDurableEventError({ type: event.type, message: `Unknown durable event type ${event.type}` });
  }
  return {
    id: event.id,
    created: event.created ?? 0,
    type: definition.type,
    durable: envelope(event.aggregateID, event.seq, definition.durable.version),
    data: decodeStoredData(definition, event.data)
  };
};
const versionedType = versionedType$1;
const ephemeral = ephemeral$1;
const isSynced = (item) => item.type === "log.synced";
const isDefinition = (input) => !Array.isArray(input);
class Service extends Service$1()("@opencode/Bus") {
}
function configured(options) {
  return makeGlobalNode({
    service: Service,
    deps: [node$1],
    layer: effect(
      Service,
      gen(function* () {
        const { Location } = yield* promise(() => import('./location.mjs'));
        const { SessionTable } = yield* promise(() => import('./session/sql.mjs'));
        const pubsub = {
          live: yield* unbounded(),
          durable: /* @__PURE__ */ new Map(),
          typed: /* @__PURE__ */ new Map()
        };
        const projectors = /* @__PURE__ */ new Map();
        const listeners = new Array();
        const durableLocks = makeUnsafe();
        const { db } = yield* Service$2;
        const logReadPageSize = options?.logReadPageSize ?? 512;
        const persist = options?.persist ?? false;
        const sessions = /* @__PURE__ */ new Map();
        const routes = /* @__PURE__ */ new WeakMap();
        const isSessionEvent = (event) => Object.hasOwn(All.cases, event.type);
        const prepareRoutes = fnUntraced(function* (events) {
          const updates = /* @__PURE__ */ new Map();
          const resolved = /* @__PURE__ */ new Map();
          for (const event of events) {
            if (!isSessionEvent(event)) continue;
            const id = event.data.sessionID;
            if (event.type === "session.created") {
              updates.set(id, event.data.location);
              resolved.set(event, [event.location ?? event.data.location]);
              continue;
            }
            if (event.location && event.type !== "session.forked" && event.type !== "session.moved") {
              if (event.type === "session.deleted") updates.set(id, void 0);
              continue;
            }
            const owner = event.type === "session.forked" ? event.data.parentID : id;
            let ref = updates.has(owner) ? updates.get(owner) : sessions.get(owner);
            if (!ref && !updates.has(owner)) {
              const row = yield* db.select({ directory: SessionTable.directory, workspaceID: SessionTable.workspace_id }).from(SessionTable).where(eq(SessionTable.id, owner)).get().pipe(orDie);
              ref = row ? { directory: AbsolutePath.make(row.directory), workspaceID: row.workspaceID ?? void 0 } : void 0;
              updates.set(owner, ref);
            }
            if (event.type === "session.moved") {
              updates.set(id, event.data.location);
              resolved.set(event, ref ? [ref, event.data.location] : [event.data.location]);
              continue;
            }
            if (event.type === "session.forked") updates.set(id, ref);
            resolved.set(event, event.location ? [event.location] : ref ? [ref] : []);
            if (event.type === "session.deleted") updates.set(id, void 0);
          }
          return () => {
            for (const [id, ref] of updates) {
              if (ref) sessions.set(id, ref);
              else sessions.delete(id);
            }
            for (const [event, ref] of resolved) routes.set(event, ref);
          };
        });
        yield* addFinalizer(
          () => gen(function* () {
            yield* shutdown(pubsub.live);
            yield* forEach(
              pubsub.durable.values(),
              (pubsubs) => forEach(pubsubs, shutdown, { discard: true }),
              { discard: true }
            );
            yield* forEach(
              pubsub.typed.values(),
              (subscribers) => forEach(subscribers, shutdown, { discard: true }),
              { discard: true }
            );
          })
        );
        function commitDurableEvent(definition, event$1, input, commit) {
          return gen(function* () {
            const durable2 = definition.durable;
            const aggregateID = yield* requireAggregateID(event$1.type, durable2.aggregate, event$1.data);
            if (input && input.aggregateID !== aggregateID) {
              yield* die(
                new InvalidDurableEventError({
                  type: event$1.type,
                  message: `Aggregate mismatch: expected ${input.aggregateID}, got ${aggregateID}`
                })
              );
            }
            const list = projectors.get(versionedType(definition.type, durable2.version)) ?? [];
            return yield* uninterruptible(
              gen(function* () {
                const committed = yield* db.transaction(
                  () => gen(function* () {
                    const row = yield* db.select({ seq: EventSequenceTable.seq, ownerID: EventSequenceTable.owner_id }).from(EventSequenceTable).where(eq(EventSequenceTable.aggregate_id, aggregateID)).get().pipe(orDie);
                    const latest = row?.seq ?? -1;
                    const encode = () => encodeUnknownSync(definition.data)(event$1.data);
                    if (input?.strictOwner && row?.ownerID && row.ownerID !== input.ownerID) {
                      yield* die(
                        new InvalidDurableEventError({
                          type: event$1.type,
                          message: `Replay owner mismatch for aggregate ${aggregateID}: expected ${row.ownerID}, got ${input.ownerID ?? "none"}`
                        })
                      );
                    }
                    if (input && input.seq <= latest) {
                      if (!persist) return;
                      const stored = yield* db.select().from(EventTable).where(and(eq(EventTable.aggregate_id, aggregateID), eq(EventTable.seq, input.seq))).get().pipe(orDie);
                      if (stored?.id === event$1.id && stored.type === versionedType(definition.type, durable2.version) && stored.created === (event$1.created ?? 0) && // Rows written before a payload rename compare in their upgraded shape.
                      isDeepStrictEqual(event(definition.type, stored.data), encode())) {
                        if (input.ownerID && row?.ownerID == null) {
                          yield* db.update(EventSequenceTable).set({ owner_id: input.ownerID }).where(eq(EventSequenceTable.aggregate_id, aggregateID)).run().pipe(orDie);
                        }
                        return;
                      }
                      yield* die(
                        new InvalidDurableEventError({
                          type: event$1.type,
                          message: `Replay diverged at aggregate ${aggregateID} sequence ${input.seq}`
                        })
                      );
                    }
                    if (input && row?.ownerID && row.ownerID !== input.ownerID) {
                      return;
                    }
                    const seq = input?.seq ?? latest + 1;
                    if (input && seq !== latest + 1) {
                      yield* die(
                        new InvalidDurableEventError({
                          type: event$1.type,
                          message: `Sequence mismatch for aggregate ${aggregateID}: expected ${latest + 1}, got ${seq}`
                        })
                      );
                    }
                    if (persist) {
                      const stored = yield* db.select({ aggregateID: EventTable.aggregate_id, seq: EventTable.seq }).from(EventTable).where(eq(EventTable.id, event$1.id)).get().pipe(orDie);
                      if (stored)
                        yield* die(
                          new InvalidDurableEventError({
                            type: event$1.type,
                            message: `Event ${event$1.id} already exists at aggregate ${stored.aggregateID} sequence ${stored.seq}`
                          })
                        );
                    }
                    const committed2 = {
                      ...event$1,
                      durable: { aggregateID, seq, version: durable2.version }
                    };
                    const route = yield* prepareRoutes([committed2]);
                    for (const projector of list) {
                      yield* projector(committed2);
                    }
                    if (commit) yield* commit(seq);
                    yield* db.insert(EventSequenceTable).values([{ aggregate_id: aggregateID, seq, owner_id: input?.ownerID }]).onConflictDoUpdate({
                      target: EventSequenceTable.aggregate_id,
                      set: {
                        seq: sql`max(${EventSequenceTable.seq}, ${seq})`,
                        ...input?.ownerID && row?.ownerID == null ? { owner_id: input.ownerID } : {}
                      }
                    }).run().pipe(orDie);
                    if (persist)
                      yield* db.insert(EventTable).values([
                        {
                          id: event$1.id,
                          aggregate_id: aggregateID,
                          seq,
                          created: event$1.created ?? 0,
                          type: versionedType(definition.type, durable2.version),
                          data: encode()
                        }
                      ]).run().pipe(orDie);
                    return { aggregateID, seq, event: committed2, route };
                  }),
                  { behavior: "immediate" }
                ).pipe(catchIf(isSqlError, die));
                if (committed) {
                  committed.route();
                  yield* forEach(
                    pubsub.durable.get(committed.aggregateID) ?? [],
                    (wake) => publish(wake, void 0),
                    { discard: true }
                  );
                }
                return committed;
              })
            );
          });
        }
        function publishEvent(definition, event, commit) {
          return gen(function* () {
            if (!definition.durable && commit)
              return yield* die(
                new InvalidDurableEventError({
                  type: event.type,
                  message: "Local commit hooks require a durable event"
                })
              );
            if (definition.durable) {
              const aggregateID = yield* requireAggregateID(event.type, definition.durable.aggregate, event.data);
              return yield* durableLocks.withLock(aggregateID)(
                gen(function* () {
                  const committed = yield* commitDurableEvent(definition, event, void 0, commit);
                  if (!committed) return event;
                  event = committed.event;
                  yield* notify(event, true);
                  return event;
                })
              );
            }
            const route = yield* prepareRoutes([event]);
            route();
            yield* notify(event, false);
            return event;
          });
        }
        const observe = (event, observer) => suspend(() => observer(event)).pipe(
          catchCauseIf(
            (cause) => !hasInterrupts(cause),
            (cause) => logError("Event listener failed", { eventID: event.id, eventType: event.type, cause })
          )
        );
        function notify(event, isolateListeners) {
          return gen(function* () {
            yield* forEach(
              listeners,
              (listener) => isolateListeners ? observe(event, listener) : listener(event),
              { discard: true }
            );
            yield* publish(pubsub.live, event);
            const typed = pubsub.typed.get(event.type);
            if (typed)
              yield* forEach(typed, (subscriber) => publish(subscriber, event), { discard: true });
          });
        }
        const makePayload = (definition, data, options2) => gen(function* () {
          const serviceLocation = getOrUndefined(yield* serviceOption(Location.Service));
          const location = options2?.global ? void 0 : options2?.location ?? (serviceLocation ? { directory: serviceLocation.directory, workspaceID: serviceLocation.workspaceID } : void 0);
          return {
            id: options2?.id ?? ID.create(),
            created: yield* currentTimeMillis,
            ...options2?.metadata ? { metadata: options2.metadata } : {},
            type: definition.type,
            ...location ? { location } : {},
            data
          };
        });
        function publish$1(definition, data, options2) {
          return gen(function* () {
            const event = yield* makePayload(definition, data, options2);
            return yield* publishEvent(definition, event, options2?.commit);
          });
        }
        function publishAll(events) {
          return gen(function* () {
            const payloads = yield* forEach(
              events,
              ([definition, data, options2]) => gen(function* () {
                const aggregateID2 = yield* requireAggregateID(definition.type, definition.durable.aggregate, data);
                return {
                  definition,
                  aggregateID: aggregateID2,
                  // The tuple's own commit types are what PublishError<I> reads; the loop erases them to unknown.
                  commit: options2?.commit,
                  event: yield* makePayload(definition, data, options2)
                };
              })
            );
            const aggregateID = payloads[0].aggregateID;
            if (payloads.some((item) => item.aggregateID !== aggregateID)) {
              return yield* die(
                new InvalidDurableEventError({
                  type: payloads[0].definition.type,
                  message: "Published events must belong to the same aggregate"
                })
              );
            }
            return yield* durableLocks.withLock(aggregateID)(
              uninterruptible(
                gen(function* () {
                  const committed = yield* db.transaction(
                    () => gen(function* () {
                      const row = yield* db.select({ seq: EventSequenceTable.seq }).from(EventSequenceTable).where(eq(EventSequenceTable.aggregate_id, aggregateID)).get().pipe(orDie);
                      const firstSeq = (row?.seq ?? -1) + 1;
                      const finalSeq = firstSeq + payloads.length - 1;
                      const queued = payloads.map((item, index) => ({
                        ...item.event,
                        durable: envelope(aggregateID, firstSeq + index, item.definition.durable.version)
                      }));
                      const route = yield* prepareRoutes(queued);
                      const rows = new Array();
                      const ids = /* @__PURE__ */ new Set();
                      for (const [index, item] of payloads.entries()) {
                        const seq = firstSeq + index;
                        if (persist) {
                          if (ids.has(item.event.id))
                            yield* die(
                              new InvalidDurableEventError({
                                type: item.event.type,
                                message: `Event ${item.event.id} appears more than once in the batch`
                              })
                            );
                          ids.add(item.event.id);
                          const stored = yield* db.select({ aggregateID: EventTable.aggregate_id, seq: EventTable.seq }).from(EventTable).where(eq(EventTable.id, item.event.id)).get().pipe(orDie);
                          if (stored)
                            yield* die(
                              new InvalidDurableEventError({
                                type: item.event.type,
                                message: `Event ${item.event.id} already exists at aggregate ${stored.aggregateID} sequence ${stored.seq}`
                              })
                            );
                        }
                        const event = queued[index];
                        for (const projector of projectors.get(
                          versionedType(item.definition.type, item.definition.durable.version)
                        ) ?? []) {
                          yield* projector(event);
                        }
                        if (item.commit) yield* item.commit(seq);
                        if (persist)
                          rows.push({
                            id: event.id,
                            aggregate_id: aggregateID,
                            seq,
                            created: event.created,
                            type: versionedType(item.definition.type, item.definition.durable.version),
                            data: encodeUnknownSync(item.definition.data)(item.event.data)
                          });
                      }
                      yield* db.insert(EventSequenceTable).values([{ aggregate_id: aggregateID, seq: finalSeq }]).onConflictDoUpdate({ target: EventSequenceTable.aggregate_id, set: { seq: finalSeq } }).run().pipe(orDie);
                      if (persist) yield* db.insert(EventTable).values(rows).run().pipe(orDie);
                      return { events: queued, route };
                    }),
                    { behavior: "immediate" }
                  ).pipe(catchIf(isSqlError, die));
                  committed.route();
                  yield* forEach(
                    pubsub.durable.get(aggregateID) ?? [],
                    (wake) => publish(wake, void 0),
                    {
                      discard: true
                    }
                  );
                  yield* forEach(committed.events, (event) => notify(event, true), { discard: true });
                  return committed.events;
                })
              )
            );
          });
        }
        function replay(event, options2) {
          return gen(function* () {
            const definition = Durable.get(event.type);
            if (!definition?.durable)
              return yield* die(
                new InvalidDurableEventError({ type: event.type, message: `Unknown durable event type ${event.type}` })
              );
            yield* durableLocks.withLock(event.aggregateID)(
              gen(function* () {
                const payload = {
                  id: event.id,
                  created: event.created ?? 0,
                  type: definition.type,
                  data: decodeStoredData(definition, event.data)
                };
                const committed = yield* commitDurableEvent(definition, payload, {
                  seq: event.seq,
                  aggregateID: event.aggregateID,
                  ownerID: options2?.ownerID,
                  strictOwner: options2?.strictOwner
                });
                if (committed && options2?.publish) {
                  yield* notify(committed.event, true);
                }
              })
            );
          });
        }
        function remove(aggregateID) {
          return db.transaction(
            () => gen(function* () {
              yield* db.delete(EventSequenceTable).where(eq(EventSequenceTable.aggregate_id, aggregateID)).run();
              yield* db.delete(EventTable).where(eq(EventTable.aggregate_id, aggregateID)).run();
            })
          ).pipe(
            tap(() => sync(() => sessions.delete(aggregateID))),
            orDie
          );
        }
        function claim(aggregateID, ownerID) {
          return db.update(EventSequenceTable).set({ owner_id: ownerID }).where(eq(EventSequenceTable.aggregate_id, aggregateID)).run().pipe(orDie);
        }
        const local = (stream) => unwrap(
          serviceOption(Location.Service).pipe(
            map(
              (location) => match(location, {
                onNone: () => stream,
                onSome: (location2) => {
                  const matches = (ref) => ref.directory === location2.directory && ref.workspaceID === location2.workspaceID;
                  return stream.pipe(
                    filter((event) => {
                      const refs = routes.get(event);
                      if (refs) return refs.some(matches);
                      return !event.location || matches(event.location);
                    })
                  );
                }
              })
            )
          )
        );
        function subscribe$1(input) {
          if (input === void 0) return streamLive();
          const types = new Set((isDefinition(input) ? [input] : input).map((definition) => definition.type));
          return local(
            unwrap(
              acquireRelease(
                unbounded().pipe(
                  tap(
                    (subscriber) => sync(() => {
                      for (const type of types)
                        pubsub.typed.set(type, (pubsub.typed.get(type) ?? /* @__PURE__ */ new Set()).add(subscriber));
                    })
                  )
                ),
                (subscriber) => sync(() => {
                  for (const type of types) {
                    const subscribers = pubsub.typed.get(type);
                    subscribers?.delete(subscriber);
                    if (subscribers?.size === 0) pubsub.typed.delete(type);
                  }
                }).pipe(andThen(shutdown(subscriber)))
              ).pipe(flatMap(subscribe), map(fromSubscription))
            )
          );
        }
        const streamLive = () => local(fromPubSub(pubsub.live));
        const readAfter = (aggregateID, after, input) => (options?.beforeAggregateRead?.(aggregateID) ?? void_).pipe(
          andThen(
            suspend(() => {
              const query = db.select().from(EventTable).where(
                and(
                  eq(EventTable.aggregate_id, aggregateID),
                  gt(EventTable.seq, after),
                  lte(EventTable.seq, input.through)
                )
              ).orderBy(asc(EventTable.seq));
              return query.limit(input.limit).all();
            })
          ),
          orDie,
          // Skip types missing from the durable manifest instead of failing the
          // read: the aggregate may hold events this process cannot decode. The
          // raw tail seq keeps cursors advancing across the resulting gaps.
          map((rows) => ({
            seq: rows.at(-1)?.seq,
            events: rows.flatMap((event) => {
              if (!Durable.get(event.type)?.durable) return [];
              return [
                decodeSerializedEvent({
                  id: event.id,
                  created: event.created,
                  aggregateID: event.aggregate_id,
                  seq: event.seq,
                  type: event.type,
                  data: event.data
                })
              ];
            })
          }))
        );
        const subscribeDurable = (aggregateID) => gen(function* () {
          const wake = yield* sliding(1);
          const subscription = yield* subscribe(wake);
          yield* acquireRelease(
            sync(() => {
              const wakes = pubsub.durable.get(aggregateID) ?? /* @__PURE__ */ new Set();
              wakes.add(wake);
              pubsub.durable.set(aggregateID, wakes);
            }),
            () => sync(() => {
              const wakes = pubsub.durable.get(aggregateID);
              wakes?.delete(wake);
              if (wakes?.size === 0) pubsub.durable.delete(aggregateID);
            }).pipe(andThen(shutdown(wake)))
          );
          return subscription;
        });
        const log = (input) => unwrap(
          gen(function* () {
            let sequence = input.after ?? -1;
            const readThrough = (through) => paginate(
              sequence,
              (cursor) => readAfter(input.aggregateID, cursor, { through, limit: logReadPageSize }).pipe(
                tap(
                  (page) => sync(() => {
                    sequence = page.seq ?? sequence;
                  })
                ),
                map(
                  (page) => [
                    page.events,
                    page.seq !== void 0 && page.seq < through ? some(page.seq) : none()
                  ]
                )
              )
            );
            const wakes = input.follow ? yield* subscribeDurable(input.aggregateID) : void 0;
            const target = yield* latestSequence(db, input.aggregateID);
            const marker = {
              type: "log.synced",
              aggregateID: input.aggregateID,
              ...target >= 0 ? { seq: Seq.make(target) } : {}
            };
            const replay2 = readThrough(target).pipe(concat(make(marker)));
            if (!wakes) return replay2;
            const live = fromSubscription(wakes).pipe(
              mapEffect(() => latestSequence(db, input.aggregateID)),
              filter((target2) => target2 > sequence),
              flatMap$1((target2) => readThrough(target2))
            );
            return concat(replay2, live);
          })
        );
        const listen = (listener) => sync(() => {
          listeners.push(listener);
          return sync(() => {
            const index = listeners.indexOf(listener);
            if (index >= 0) listeners.splice(index, 1);
          });
        });
        const project = (definition, projector) => sync(() => {
          const key = definition.durable ? versionedType(definition.type, definition.durable.version) : definition.type;
          const list = projectors.get(key) ?? [];
          list.push((event) => projector(event));
          projectors.set(key, list);
        });
        return Service.of({
          publish: publish$1,
          publishAll,
          subscribe: subscribe$1,
          log,
          listen,
          project,
          replay,
          remove,
          claim
        });
      })
    )
  });
}
const node = configured();

export { InvalidDurableEventError, Service, configured, ephemeral, isSynced, latestSequence, node, reserveSequence, versionedType };
