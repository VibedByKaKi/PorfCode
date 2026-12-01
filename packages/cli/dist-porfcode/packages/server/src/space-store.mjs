import * as SpaceStore from "./space-store.mjs";
import { epoch, resetEpoch, write, purge, read } from '../../core/src/space.mjs';
import { node as node$1, Service as Service$1 } from '../../core/src/database/database.mjs';
import { makeUnsafe } from '../../core/src/effect/keyed-mutex.mjs';
import { Event } from '../../schema/src/space.mjs';
import { ID } from '../../schema/src/event.mjs';
import { makeGlobalNode } from '../../util/src/effect/app-node.mjs';
import './event-feed.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, catchCause, logWarning, as, sync, fn, forEach, ensuring, acquireRelease, asVoid, uninterruptible, suspend, void as void_, andThen } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { currentTimeMillis } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';
import { Service as Service$2 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';

const BatchSize = 500;
const PurgeInterval = 64;
class Service extends Service$2()("@opencode/server/SpaceStore") {
}
const layer = effect(
  Service,
  gen(function* () {
    const db = (yield* Service$1).db;
    let epoch$1 = yield* epoch(db).pipe(
      catchCause(
        (cause) => logWarning("Could not read the space epoch", { cause }).pipe(as(crypto.randomUUID()))
      )
    );
    const listeners = new Array();
    const locks = makeUnsafe();
    const deletes = /* @__PURE__ */ new Map();
    const tombstoned = (space, count) => suspend(() => {
      if (count === 0) return void_;
      const since = (deletes.get(space) ?? PurgeInterval - 1) + count;
      if (since < PurgeInterval) return sync(() => deletes.set(space, since));
      return purge(db, space).pipe(
        andThen(sync(() => deletes.set(space, 0))),
        catchCause((cause) => logWarning("Could not purge space tombstones", { space, cause }))
      );
    });
    const streams = /* @__PURE__ */ new Map();
    const deliver = (stream, change2) => suspend(() => {
      const subscription = stream.spaces.get(change2.data.space);
      if (!subscription) return void_;
      if (subscription.pending) {
        subscription.pending.push(change2);
        return void_;
      }
      return change2.data.revision > subscription.covered ? stream.send(change2) : void_;
    });
    const page = (space, cursor, limit) => gen(function* () {
      const position = cursor === void 0 ? void 0 : parse(epoch$1, cursor);
      const from = position?.head === void 0 ? position ? { type: "delta", since: position.since, snapshot: true } : { type: "snapshot", since: 0 } : position.since > position.head ? { type: "snapshot", since: 0 } : { type: "snapshot", since: position.since, until: position.head };
      const read$1 = yield* read(db, space, from, limit + 1);
      const more = read$1.rows.length > limit;
      const kept = read$1.rows.slice(0, limit);
      if (read$1.continued && from.type === "delta") {
        const revision2 = kept.at(-1)?.revision ?? from.since;
        const delta = {
          type: "delta",
          space,
          epoch: epoch$1,
          revision: revision2,
          entries: entries(kept),
          deleted: deleted(kept),
          cursor: `${epoch$1}.${revision2}`,
          next: more ? `${epoch$1}.${revision2}` : void 0
        };
        return delta;
      }
      const since = read$1.continued ? from.since : 0;
      const until = read$1.continued && from.type === "snapshot" ? from.until ?? read$1.head : read$1.head;
      const revision = more ? kept.at(-1)?.revision ?? since : until;
      const snapshot = {
        type: "snapshot",
        space,
        epoch: epoch$1,
        revision,
        entries: entries(kept),
        cursor: `${epoch$1}.${revision}`,
        next: more ? `${epoch$1}.${revision}.${until}` : read$1.head > until ? `${epoch$1}.${until}` : void 0
      };
      return snapshot;
    });
    const catchUp = (space, cursor, budget) => gen(function* () {
      const position = parse(epoch$1, cursor);
      const created = yield* currentTimeMillis;
      const resync = (read2) => ({
        covered: 0,
        read: read2,
        events: [{ id: ID.create(), created, type: Event.Resync.type, data: { space } }]
      });
      if (budget === 0 || !position || position.head !== void 0) return resync(0);
      const read$1 = yield* read(
        db,
        space,
        { type: "delta", since: position.since, snapshot: false },
        budget + 1
      );
      if (!read$1.continued || read$1.rows.length > budget) return resync(read$1.rows.length);
      return {
        covered: read$1.rows.at(-1)?.revision ?? position.since,
        read: read$1.rows.length,
        events: read$1.rows.map((row) => change(space, row, created))
      };
    });
    return Service.of({
      write: fn("SpaceStore.write")(function* (changes) {
        return yield* [...new Set(changes.map((change2) => change2.space))].toSorted().reduceRight(
          (effect, space) => locks.withLock(space)(effect),
          // A dropped request must not commit changes that listeners never hear about.
          uninterruptible(
            gen(function* () {
              const result = yield* write(db, changes);
              const tombstones = Map.groupBy(
                result.written.filter((row) => row.value === null),
                (row) => row.space
              );
              yield* forEach(tombstones, ([space, rows]) => tombstoned(space, rows.length), { discard: true });
              const created = yield* currentTimeMillis;
              for (const row of result.written) {
                const committed = change(row.space, row, created);
                yield* forEach(listeners, (listener) => listener(committed), { discard: true });
                yield* forEach(streams.values(), (stream) => deliver(stream, committed), { discard: true });
              }
              return result.heads.map((head) => ({ ...head, cursor: `${epoch$1}.${head.revision}` }));
            })
          )
        );
      }),
      get epoch() {
        return epoch$1;
      },
      resetEpoch: fn("SpaceStore.resetEpoch")(function* () {
        epoch$1 = yield* resetEpoch(db);
      })(),
      sync: fn("SpaceStore.sync")(function* (requests) {
        const pages = new Array();
        let budget = BatchSize;
        for (const request of requests) {
          if (budget === 0) break;
          const next = yield* page(request.space, request.cursor, budget);
          budget -= next.entries.length + (next.type === "delta" ? next.deleted.length : 0);
          pages.push(next);
        }
        return pages;
      }),
      attach: (id, send) => acquireRelease(
        sync(() => streams.set(id, { send, spaces: /* @__PURE__ */ new Map() })),
        () => sync(() => streams.delete(id))
      ).pipe(asVoid),
      subscribe: fn("SpaceStore.subscribe")(function* (id, requests) {
        const stream = streams.get(id);
        if (!stream) return false;
        const subscriptions = requests.map((request) => {
          const subscription = { covered: 0, pending: [] };
          stream.spaces.set(request.space, subscription);
          return { request, subscription };
        });
        let budget = BatchSize;
        yield* forEach(
          subscriptions,
          ({ request, subscription }) => gen(function* () {
            const current = () => stream.spaces.get(request.space) === subscription;
            const first = yield* catchUp(request.space, request.cursor, budget);
            budget = Math.max(0, budget - first.read);
            if (!subscription.pending) return;
            subscription.covered = first.covered;
            for (const event of first.events) if (current()) yield* stream.send(event);
            for (let change2 = subscription.pending.shift(); change2 && current(); change2 = subscription.pending.shift())
              if (change2.data.revision > subscription.covered) yield* stream.send(change2);
            subscription.pending = void 0;
          }),
          { discard: true }
        ).pipe(
          // A subscribe that fails or is dropped before its catch-up goes out leaves nothing holding changes.
          ensuring(
            sync(() => {
              for (const { request, subscription } of subscriptions)
                if (subscription.pending && stream.spaces.get(request.space) === subscription)
                  stream.spaces.delete(request.space);
            })
          )
        );
        return true;
      }),
      unsubscribe: (id, spaces) => sync(() => {
        const stream = streams.get(id);
        for (const space of spaces) stream?.spaces.delete(space);
        return stream !== void 0;
      }),
      listen: (listener) => sync(() => {
        listeners.push(listener);
        return sync(() => {
          const index = listeners.indexOf(listener);
          if (index >= 0) listeners.splice(index, 1);
        });
      })
    });
  })
);
const node = makeGlobalNode({ service: Service, layer, deps: [node$1] });
const extension = gen(function* () {
  const store = yield* Service;
  return { open: (stream, send) => store.attach(stream, send) };
});
function change(space, row, created) {
  return row.value === null ? {
    id: ID.create(),
    created,
    type: Event.Deleted.type,
    data: { space, key: row.key, revision: row.revision }
  } : {
    id: ID.create(),
    created,
    type: Event.Updated.type,
    data: { space, key: row.key, value: row.value, revision: row.revision }
  };
}
function entries(rows) {
  return rows.flatMap((row) => row.value === null ? [] : [{ key: row.key, value: row.value }]);
}
function deleted(rows) {
  return rows.flatMap((row) => row.value === null ? [row.key] : []);
}
function parse(epoch, cursor) {
  if (!cursor.startsWith(`${epoch}.`)) return void 0;
  const parts = cursor.slice(epoch.length + 1).split(".");
  if (parts.length > 2 || !parts.every((part) => /^\d+$/u.test(part) && Number.isSafeInteger(Number(part))))
    return void 0;
  return { since: Number(parts[0]), head: parts[1] === void 0 ? void 0 : Number(parts[1]) };
}

export { BatchSize, PurgeInterval, Service, extension, node };
