import * as Workspace from "./workspace.mjs";
import { ID as ID$1 } from '../../schema/src/workspace.mjs';
import { makeGlobalNode } from '../../util/src/effect/app-node.mjs';
import { eq } from '../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/conditions.mjs';
import { node as node$1, Service as Service$3 } from './database/database.mjs';
import { makeUnsafe } from './effect/keyed-mutex.mjs';
import { lazy } from './environment/driver.mjs';
import { Service as Service$1 } from './environment/workspace-connector.mjs';
import { node as node$2, Service as Service$4, scanAll } from './kv.mjs';
import { node as node$3, Service as Service$5, InvalidKey } from './machine/identity.mjs';
import { node as node$4, RegistryService, Binding } from './workspace/driver.mjs';
import { WorkspaceTable } from './workspace/sql.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { map, gen, fail, fn, suspend, provideService, raceFirst, onExit, sync, exit, asVoid, onError, catchCause, undefined as undefined_, forEach, interrupt, logError, andThen, flatMap, as, repeat, forkScoped, catchTag, void as void_, orDie, succeed, acquireRelease, tap } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Service as Service$2 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { Scope, fork, close } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Scope.mjs';
import { makeRuntime } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/FiberSet.mjs';
import { toMillis, minutes } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';
import { make, get, updateAndGet, set, update } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Ref.mjs';
import { await as _await, doneUnsafe, makeUnsafe as makeUnsafe$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Deferred.mjs';
import { failCause, fail as fail$1, void as void_$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Exit.mjs';
import { currentTimeMillis } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';
import { hasInterruptsOnly } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';
import { spaced } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schedule.mjs';
import { makeUnsafe as makeUnsafe$2 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Semaphore.mjs';
import { TaggedError, String, Class, Number as Number$1, is } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const ID = ID$1;
const isWorkspaceID = is(ID);
const isID = (value) => isWorkspaceID(value);
const IDLE_PREFIX = "workspace.idle:";
const idleKey = (workspaceID) => `${IDLE_PREFIX}${workspaceID}`;
const parseDeadline = (value) => typeof value === "number" && Number.isFinite(value) ? value : void 0;
class Info extends Class("Workspace.Info")({
  id: ID,
  provider: String,
  binding: Binding,
  createdAt: Number$1,
  lastUsedAt: Number$1
}) {
}
class NotFound extends TaggedError()("Workspace.NotFound", { workspaceID: ID }) {
  get message() {
    return `No workspace named ${JSON.stringify(this.workspaceID)}.`;
  }
}
class CreateConflict extends TaggedError()("Workspace.CreateConflict", {
  workspaceID: ID,
  provider: String,
  existingProvider: String
}) {
}
class Service extends Service$2()("@opencode/Workspace") {
}
const configured = (options = {}) => makeGlobalNode({
  service: Service,
  layer: layer(options),
  deps: [node$1, node$2, node$3, node$4]
});
const layer = (options) => effect(
  Service,
  gen(function* () {
    const db = (yield* Service$3).db;
    const kv = yield* Service$4;
    const hostIdentity = yield* Service$5;
    const identity = Service$5.of({
      publicKey: hostIdentity.publicKey,
      sign: hostIdentity.sign,
      seed: () => fail(
        new InvalidKey({ file: "workspace", reason: "seed is not exposed to workspace drivers" })
      )
    });
    const registry = yield* RegistryService;
    const lifetime = yield* Scope;
    const connections = /* @__PURE__ */ new Map();
    const homes = /* @__PURE__ */ new Map();
    const attempts = /* @__PURE__ */ new Map();
    const locks = makeUnsafe();
    const idleAlarmSemaphore = makeUnsafe$2(1);
    const fork$1 = yield* makeRuntime();
    const idleThreshold = toMillis(options.idleThreshold ?? minutes(20));
    const keepWarm = options.keepWarm === void 0 ? idleThreshold : toMillis(options.keepWarm);
    const scheduledIdleAt = yield* make(void 0);
    const find = (workspaceID) => db.select().from(WorkspaceTable).where(eq(WorkspaceTable.id, workspaceID)).get().pipe(orDie);
    const load = fn("Workspace.load")(function* (workspaceID) {
      const row = yield* find(workspaceID);
      if (!row) return yield* new NotFound({ workspaceID });
      return row;
    });
    const saveBinding = (workspaceID, binding) => db.update(WorkspaceTable).set({ binding }).where(eq(WorkspaceTable.id, workspaceID)).run().pipe(orDie);
    const touch = (workspaceID, lastUsedAt) => db.update(WorkspaceTable).set({ last_used_at: lastUsedAt }).where(eq(WorkspaceTable.id, workspaceID)).run().pipe(orDie);
    const closeScope = (scope) => close(scope, void_$1).pipe(
      catchCause((cause) => logError("workspace connection close failed", cause))
    );
    const dropConnection = (workspaceID) => suspend(() => {
      const connection = connections.get(workspaceID);
      if (!connection) return void_;
      connections.delete(workspaceID);
      return closeScope(connection.scope);
    });
    const info = (row, binding) => new Info({
      id: row.id,
      provider: row.provider,
      binding,
      createdAt: row.created_at,
      lastUsedAt: row.last_used_at
    });
    const readIdleDue = (workspaceID) => map(kv.get(idleKey(workspaceID)), parseDeadline);
    const listPendingIdle = () => map(
      scanAll(kv, IDLE_PREFIX, 1e3),
      (entries) => entries.flatMap((entry) => {
        const id = entry.key.slice(IDLE_PREFIX.length);
        const dueAt = parseDeadline(entry.value);
        return isID(id) && dueAt !== void 0 ? [{ id, dueAt }] : [];
      })
    );
    const scheduleNextIdle = (force = false) => {
      if (!options.onIdleScheduled && !options.onIdleCleared) return void_;
      return idleAlarmSemaphore.withPermits(1)(
        gen(function* () {
          const pending = yield* listPendingIdle();
          if (pending.length === 0) {
            if (!options.onIdleCleared) {
              yield* set(scheduledIdleAt, void 0);
              return;
            }
            const previous = yield* get(scheduledIdleAt);
            if (!force && previous === void 0) return;
            yield* options.onIdleCleared().pipe(
              tap(() => set(scheduledIdleAt, void 0)),
              catchCause((cause) => logError("workspace idle clearing failed", cause))
            );
            return;
          }
          if (!options.onIdleScheduled) return;
          const earliest = pending.reduce((min, entry) => Math.min(min, entry.dueAt), Number.POSITIVE_INFINITY);
          if (!force && earliest === (yield* get(scheduledIdleAt))) return;
          yield* options.onIdleScheduled(earliest).pipe(
            tap(() => set(scheduledIdleAt, earliest)),
            catchCause(
              (cause) => set(scheduledIdleAt, void 0).pipe(
                andThen(logError("workspace idle scheduling failed", cause))
              )
            )
          );
        })
      );
    };
    const provision = fn("Workspace.provision")(
      (workspaceID) => suspend(() => {
        const existing = attempts.get(workspaceID);
        if (existing) return _await(existing);
        const attempt = makeUnsafe$1();
        attempts.set(workspaceID, attempt);
        fork$1(
          locks.withLock(workspaceID)(
            gen(function* () {
              const row = yield* load(workspaceID);
              if (row.binding) return info(row, row.binding);
              const driver = yield* registry.get(row.provider);
              const result = yield* driver.create({ workspaceID }).pipe(provideService(Service$5, identity));
              yield* saveBinding(workspaceID, result.binding);
              return info(row, result.binding);
            })
          ).pipe(
            raceFirst(_await(attempt)),
            onExit(
              (exit) => sync(() => {
                if (attempts.get(workspaceID) === attempt) attempts.delete(workspaceID);
                doneUnsafe(attempt, exit);
              })
            ),
            exit,
            asVoid
          )
        );
        return _await(attempt);
      })
    );
    const open = fn("Workspace.open")(function* (workspaceID) {
      const existing = connections.get(workspaceID);
      if (existing) return existing;
      const row = yield* load(workspaceID);
      if (!row.binding) return void 0;
      const driver = yield* registry.get(row.provider);
      const scope = yield* fork(lifetime);
      const environment = yield* driver.connect({ workspaceID, binding: row.binding, saveBinding: (binding) => saveBinding(workspaceID, binding) }).pipe(
        provideService(Service$5, identity),
        provideService(Scope, scope),
        onError((cause) => close(scope, failCause(cause)))
      );
      const now = yield* currentTimeMillis;
      const connection = {
        driver,
        environment,
        lastActivity: yield* make(now),
        active: yield* make(0),
        scope
      };
      connections.set(workspaceID, connection);
      if (!(driver.options && "home" in driver.options) && environment.options?.home) {
        const resolved = yield* environment.options.home.pipe(catchCause(() => undefined_));
        if (resolved !== void 0) homes.set(workspaceID, resolved);
      }
      yield* touch(workspaceID, now);
      yield* kv.set(idleKey(workspaceID), now + idleThreshold);
      yield* scheduleNextIdle();
      return connection;
    });
    const suspendIdle = fn("Workspace.suspendIdle")(function* () {
      const now = yield* currentTimeMillis;
      const pending = yield* listPendingIdle();
      const candidates = /* @__PURE__ */ new Set([...connections.keys(), ...pending.map((entry) => entry.id)]);
      const results = yield* forEach(
        candidates,
        (workspaceID) => locks.withLock(workspaceID)(
          gen(function* () {
            const connection = connections.get(workspaceID);
            const dueAt = yield* readIdleDue(workspaceID);
            if (connection && (yield* get(connection.active)) > 0) {
              if (dueAt !== void 0 && now >= dueAt) {
                yield* kv.set(idleKey(workspaceID), now + idleThreshold);
              }
              return void 0;
            }
            const lastActivity = connection ? yield* get(connection.lastActivity) : void 0;
            const suspendAt = dueAt ?? (lastActivity !== void 0 ? lastActivity + idleThreshold : void 0);
            if (suspendAt === void 0 || now < suspendAt) {
              if (lastActivity !== void 0 && now - lastActivity >= keepWarm) {
                if (dueAt === void 0) yield* kv.set(idleKey(workspaceID), lastActivity + idleThreshold);
                yield* dropConnection(workspaceID);
                yield* touch(workspaceID, lastActivity);
              }
              return void 0;
            }
            const row = yield* find(workspaceID);
            if (!row || !row.binding) {
              yield* dropConnection(workspaceID);
              yield* kv.remove(idleKey(workspaceID));
              return void 0;
            }
            const driver = connection?.driver ?? (yield* registry.get(row.provider));
            yield* driver.suspendForIdle({
              workspaceID,
              binding: row.binding,
              saveBinding: (binding) => saveBinding(workspaceID, binding)
            });
            yield* dropConnection(workspaceID);
            yield* touch(workspaceID, lastActivity ?? row.last_used_at);
            yield* kv.remove(idleKey(workspaceID));
            return workspaceID;
          }).pipe(
            catchCause(
              (cause) => hasInterruptsOnly(cause) ? interrupt : logError("workspace idle suspension failed", cause).pipe(
                // Evict any cached connection so a broken or half-suspended handle is not reused.
                andThen(dropConnection(workspaceID)),
                // Back off so a broken/missing provider never spams retries on every poll or scheduled wake.
                andThen(
                  flatMap(
                    currentTimeMillis,
                    (failedAt) => kv.set(idleKey(workspaceID), failedAt + idleThreshold)
                  )
                ),
                as(void 0)
              )
            )
          )
        ),
        { concurrency: "unbounded" }
      );
      yield* scheduleNextIdle(true);
      return results.filter((id) => id !== void 0);
    });
    yield* scheduleNextIdle();
    if (options.pollInterval !== null) {
      yield* suspendIdle().pipe(
        asVoid,
        repeat(spaced(options.pollInterval ?? minutes(1))),
        forkScoped
      );
    }
    return Service.of({
      create: fn("Workspace.create")(function* (input) {
        const workspaceID = input.id ?? ID.create();
        return yield* locks.withLock(workspaceID)(
          gen(function* () {
            const existing = yield* db.select({ provider: WorkspaceTable.provider }).from(WorkspaceTable).where(eq(WorkspaceTable.id, workspaceID)).get().pipe(orDie);
            if (existing) {
              if (existing.provider === input.provider) return workspaceID;
              return yield* new CreateConflict({
                workspaceID,
                provider: input.provider,
                existingProvider: existing.provider
              });
            }
            yield* registry.get(input.provider);
            const now = yield* currentTimeMillis;
            const inserted = yield* db.insert(WorkspaceTable).values({
              id: workspaceID,
              provider: input.provider,
              binding: null,
              created_at: now,
              last_used_at: now
            }).onConflictDoNothing().returning({ id: WorkspaceTable.id }).get().pipe(orDie);
            if (inserted) return workspaceID;
            const row = yield* load(workspaceID).pipe(orDie);
            if (row.provider !== input.provider)
              return yield* new CreateConflict({
                workspaceID,
                provider: input.provider,
                existingProvider: row.provider
              });
            return workspaceID;
          })
        );
      }),
      attach: fn("Workspace.attach")(function* (input) {
        yield* registry.get(input.provider);
        const workspaceID = input.id ?? ID.create();
        return yield* locks.withLock(workspaceID)(
          gen(function* () {
            const now = yield* currentTimeMillis;
            const inserted = yield* db.insert(WorkspaceTable).values({
              id: workspaceID,
              provider: input.provider,
              binding: input.binding,
              created_at: now,
              last_used_at: now
            }).onConflictDoNothing().returning({ id: WorkspaceTable.id }).get().pipe(orDie);
            if (inserted) return workspaceID;
            const existing = yield* load(workspaceID).pipe(orDie);
            if (existing.provider !== input.provider) {
              return yield* new CreateConflict({
                workspaceID,
                provider: input.provider,
                existingProvider: existing.provider
              });
            }
            homes.delete(workspaceID);
            const old = connections.get(workspaceID);
            if (old) {
              connections.delete(workspaceID);
              if ((yield* get(old.active)) === 0) yield* closeScope(old.scope);
            }
            yield* db.update(WorkspaceTable).set({ binding: input.binding, last_used_at: now }).where(eq(WorkspaceTable.id, workspaceID)).run().pipe(orDie);
            yield* kv.remove(idleKey(workspaceID));
            yield* scheduleNextIdle(true);
            return workspaceID;
          })
        );
      }),
      provision,
      connect: fn("Workspace.connect")(function* (workspaceID) {
        const row = yield* find(workspaceID);
        const providerOptions = row ? yield* registry.get(row.provider).pipe(
          map((driver) => driver.options),
          catchTag("WorkspaceDriver.ProviderNotFound", () => undefined_)
        ) : void 0;
        const home = providerOptions !== void 0 && "home" in providerOptions ? providerOptions.home : suspend(() => {
          const cached = homes.get(workspaceID);
          if (cached !== void 0) return succeed(cached);
          return connections.get(workspaceID)?.environment.options?.home ?? undefined_;
        });
        const acquire = acquireRelease(
          gen(function* () {
            while (true) {
              const connection = yield* locks.withLock(workspaceID)(
                gen(function* () {
                  const connection2 = yield* open(workspaceID);
                  if (!connection2) return void 0;
                  yield* set(connection2.lastActivity, yield* currentTimeMillis);
                  yield* update(connection2.active, (active) => active + 1);
                  return connection2;
                })
              );
              if (connection) return connection;
              yield* provision(workspaceID);
            }
          }),
          (connection) => locks.withLock(workspaceID)(
            gen(function* () {
              const active = yield* updateAndGet(connection.active, (count) => count - 1);
              const now = yield* currentTimeMillis;
              yield* set(connection.lastActivity, now);
              if (active > 0) return;
              if (connections.get(workspaceID) !== connection) return yield* closeScope(connection.scope);
              yield* touch(workspaceID, now);
              yield* kv.set(idleKey(workspaceID), now + idleThreshold);
              if (keepWarm === 0) yield* dropConnection(workspaceID);
              yield* scheduleNextIdle();
            })
          )
        );
        return lazy(
          map(acquire, (connection) => connection.environment),
          {
            module: "Workspace",
            spawnDescription: `Failed to wake workspace ${workspaceID}`,
            options: { ...providerOptions, home }
          }
        );
      }),
      exists: fn("Workspace.exists")(function* (workspaceID) {
        return (yield* find(workspaceID)) !== void 0;
      }),
      connected: (workspaceID) => sync(() => connections.has(workspaceID)),
      suspendIdle,
      destroy: fn("Workspace.destroy")(function* (workspaceID) {
        const attempt = attempts.get(workspaceID);
        if (attempt) {
          attempts.delete(workspaceID);
          doneUnsafe(attempt, fail$1(new NotFound({ workspaceID })));
        }
        return yield* locks.withLock(workspaceID)(
          gen(function* () {
            const row = yield* find(workspaceID);
            if (!row) return { destroyed: false };
            homes.delete(workspaceID);
            yield* dropConnection(workspaceID);
            yield* registry.get(row.provider).pipe(
              flatMap((driver) => driver.destroy({ workspaceID, binding: row.binding })),
              catchTag(
                "WorkspaceDriver.ProviderNotFound",
                (error) => row.binding ? fail(error) : void_
              )
            );
            yield* db.delete(WorkspaceTable).where(eq(WorkspaceTable.id, workspaceID)).run().pipe(orDie);
            yield* kv.remove(idleKey(workspaceID));
            yield* scheduleNextIdle(true);
            return { destroyed: true };
          })
        );
      })
    });
  })
);
const node = configured();
const connectorNode = makeGlobalNode({
  service: Service$1,
  layer: effect(
    Service$1,
    map(Service, (workspaces) => Service$1.of({ connect: workspaces.connect }))
  ),
  deps: [node]
});

export { CreateConflict, ID, Info, NotFound, Service, configured, connectorNode, isID, node };
