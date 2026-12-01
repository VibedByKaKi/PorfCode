import * as Credential from "./credential.mjs";
import { eq } from '../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/conditions.mjs';
import { desc, asc } from '../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/select.mjs';
import { ID as ID$1, Event as Event$1, Key as Key$1, External as External$1, Value as Value$2, OAuth as OAuth$1 } from '../../schema/src/credential.mjs';
import { Value as Value$1 } from '../../schema/src/credential-legacy.mjs';
import { ID as ID$2 } from '../../schema/src/integration.mjs';
import { node as node$1, Service as Service$1 } from './database/database.mjs';
import { node as node$2, Service as Service$2 } from './bus.mjs';
import { makeGlobalNode } from '../../util/src/effect/app-node.mjs';
import { EffectFlock } from '../../util/src/effect-flock.mjs';
import { CredentialTable } from './credential/sql.mjs';
import { from } from './util/error-summary.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, scope, fn, logInfo, logWarning, orDie, timeout, map, onError, logError, uninterruptibleMask, ensuring, sync, forkIn } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { decodeUnknownSync, Class, String } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { currentTimeMillis } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';
import { squash } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';
import { join } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Fiber.mjs';
import { Service as Service$3 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { toMillis, minutes } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';

const ID = ID$1;
const OAuth = OAuth$1;
const Key = Key$1;
const External = External$1;
const Value = Value$2;
const Event = Event$1;
const expiring = (value, now, margin = minutes(5)) => value.expires !== 0 && value.expires <= now + toMillis(margin);
class Info extends Class("Credential.Info")({
  id: ID,
  integrationID: ID$2,
  label: String,
  value: Value
}) {
}
class Service extends Service$3()("@opencode/Credential") {
}
const layer = effect(
  Service,
  gen(function* () {
    const db = (yield* Service$1).db;
    const bus = yield* Service$2;
    const flock = yield* EffectFlock.Service;
    const scope$1 = yield* scope;
    const pending = /* @__PURE__ */ new Map();
    const decode = decodeUnknownSync(Value$1);
    const stored = (row) => {
      if (!row.integration_id) return;
      return new Info({
        id: row.id,
        integrationID: row.integration_id,
        label: row.label,
        value: decode(row.value)
      });
    };
    const storedRows = (rows2) => rows2.flatMap((row) => {
      const credential = stored(row);
      return credential ? [credential] : [];
    });
    const rows = (where) => db.select().from(CredentialTable).where(where).orderBy(asc(CredentialTable.active), asc(CredentialTable.time_created), asc(CredentialTable.id)).all().pipe(orDie, map(storedRows));
    const currentActive = (tx, integrationID) => tx.select({ id: CredentialTable.id, active: CredentialTable.active }).from(CredentialTable).where(eq(CredentialTable.integration_id, integrationID)).orderBy(desc(CredentialTable.active), desc(CredentialTable.time_created), desc(CredentialTable.id)).get();
    const deactivateAll = (tx, integrationID) => tx.update(CredentialTable).set({ active: false }).where(eq(CredentialTable.integration_id, integrationID)).run();
    const switchActive = (tx, integrationID, id) => gen(function* () {
      yield* deactivateAll(tx, integrationID);
      yield* tx.update(CredentialTable).set({ active: true }).where(eq(CredentialTable.id, id)).run();
    });
    const logFailure = (message, fields) => (effect) => effect.pipe(
      onError(
        (cause) => logError(message, { ...fields, errors: from(squash(cause)) })
      ),
      orDie
    );
    const lock = (id, operation) => uninterruptibleMask(
      (restore) => gen(function* () {
        const current = pending.get(id);
        if (current) return yield* restore(join(current));
        const fiber = yield* operation.pipe(
          flock.withLock(`credential-refresh:${id}`),
          ensuring(sync(() => pending.delete(id))),
          forkIn(scope$1)
        );
        pending.set(id, fiber);
        return yield* restore(join(fiber));
      })
    );
    const service = Service.of({
      refresh: fn("Credential.refresh")(
        (id, input) => lock(
          id,
          gen(function* () {
            const current = yield* service.get(id);
            if (current?.value.type !== "oauth") return void 0;
            if (!input.stale(current.value, yield* currentTimeMillis)) {
              yield* logInfo("credential refresh skipped", { credentialID: id, reason: "already_refreshed" });
              return current.value;
            }
            const value = yield* input.refresh(current.value).pipe(timeout("30 seconds"));
            const latest = yield* service.get(id);
            if (latest?.value.type !== "oauth") return void 0;
            if (latest.value.access !== current.value.access || latest.value.refresh !== current.value.refresh) {
              yield* logWarning("credential refresh discarded", {
                credentialID: id,
                reason: "changed_meanwhile"
              });
              return latest.value;
            }
            yield* service.update(id, { value });
            return value;
          })
        )
      ),
      all: () => rows(),
      list: fn("Credential.list")((integrationID) => rows(eq(CredentialTable.integration_id, integrationID))),
      get: fn("Credential.get")(function* (id) {
        const row = yield* db.select().from(CredentialTable).where(eq(CredentialTable.id, id)).get().pipe(orDie);
        return row ? stored(row) : void 0;
      }),
      create: fn("Credential.create")(function* (input) {
        const credential = new Info({
          id: input.id ?? ID.create(),
          integrationID: input.integrationID,
          label: input.label ?? "default",
          value: input.value
        });
        const activated = yield* db.transaction(
          (tx) => gen(function* () {
            const current = yield* currentActive(tx, credential.integrationID);
            const activate = input.activate !== false || !current;
            if (activate) yield* deactivateAll(tx, credential.integrationID);
            if (!activate && current && !current.active)
              yield* tx.update(CredentialTable).set({ active: true }).where(eq(CredentialTable.id, current.id)).run();
            yield* tx.insert(CredentialTable).values({
              id: credential.id,
              integration_id: credential.integrationID,
              label: credential.label,
              value: credential.value,
              active: activate
            }).run();
            return activate;
          })
        ).pipe(
          logFailure("credential create failed", {
            credentialID: credential.id,
            integrationID: credential.integrationID
          })
        );
        yield* logInfo("credential created", {
          credentialID: credential.id,
          integrationID: credential.integrationID,
          type: credential.value.type,
          active: activated
        });
        yield* bus.publish(
          Event.Updated,
          { integrationID: credential.integrationID, credentialID: credential.id },
          { global: true }
        );
        if (activated)
          yield* bus.publish(
            Event.Switched,
            { integrationID: credential.integrationID, credentialID: credential.id },
            { global: true }
          );
        return credential;
      }),
      activate: fn("Credential.activate")(function* (id) {
        const integrationID = yield* db.transaction(
          (tx) => gen(function* () {
            const credential = yield* tx.select().from(CredentialTable).where(eq(CredentialTable.id, id)).get();
            if (!credential?.integration_id) return;
            const active = yield* currentActive(tx, credential.integration_id);
            if (active?.id === id) return;
            yield* switchActive(tx, credential.integration_id, id);
            return credential.integration_id;
          })
        ).pipe(logFailure("credential activate failed", { credentialID: id }));
        if (integrationID) {
          yield* logInfo("credential activated", { integrationID, credentialID: id });
          yield* bus.publish(Event.Switched, { integrationID, credentialID: id }, { global: true });
        }
      }),
      update: fn("Credential.update")(function* (id, updates) {
        if (updates.label === void 0 && updates.value === void 0) return;
        const credential = yield* db.select({ integrationID: CredentialTable.integration_id, label: CredentialTable.label }).from(CredentialTable).where(eq(CredentialTable.id, id)).get().pipe(logFailure("credential update lookup failed", { credentialID: id }));
        if (!credential?.integrationID) {
          yield* logWarning("credential update skipped", { credentialID: id, reason: "credential_missing" });
          return;
        }
        if (updates.label === credential.label && updates.value === void 0) return;
        const updated = yield* db.update(CredentialTable).set({ label: updates.label, value: updates.value }).where(eq(CredentialTable.id, id)).returning({ id: CredentialTable.id }).get().pipe(logFailure("credential update failed", { credentialID: id, integrationID: credential.integrationID }));
        if (!updated) {
          yield* logWarning("credential update skipped", { credentialID: id, reason: "credential_removed" });
          return;
        }
        yield* logInfo("credential updated", {
          credentialID: id,
          integrationID: credential.integrationID,
          valueChanged: updates.value !== void 0,
          labelChanged: updates.label !== void 0 && updates.label !== credential.label
        });
        if (updates.label !== void 0 && updates.label !== credential.label)
          yield* bus.publish(
            Event.Updated,
            { integrationID: credential.integrationID, credentialID: id },
            { global: true }
          );
      }),
      remove: fn("Credential.remove")(function* (id) {
        const removed = yield* db.transaction(
          (tx) => gen(function* () {
            const credential = yield* tx.select().from(CredentialTable).where(eq(CredentialTable.id, id)).get();
            if (!credential) return;
            const active = credential.integration_id ? yield* currentActive(tx, credential.integration_id) : void 0;
            yield* tx.delete(CredentialTable).where(eq(CredentialTable.id, id)).run();
            if (!credential.integration_id || active?.id !== id)
              return { switched: false, integrationID: credential.integration_id };
            const replacement = yield* tx.select({ id: CredentialTable.id }).from(CredentialTable).where(eq(CredentialTable.integration_id, credential.integration_id)).orderBy(desc(CredentialTable.time_created), desc(CredentialTable.id)).get();
            if (replacement) yield* switchActive(tx, credential.integration_id, replacement.id);
            return {
              switched: true,
              integrationID: credential.integration_id,
              credentialID: replacement?.id ?? null
            };
          })
        ).pipe(logFailure("credential remove failed", { credentialID: id }));
        if (!removed) return;
        yield* logInfo("credential removed", {
          credentialID: id,
          integrationID: removed.integrationID,
          active: removed.switched,
          ...removed.switched ? { replacementID: removed.credentialID } : {}
        });
        if (removed.integrationID)
          yield* bus.publish(
            Event.Updated,
            { integrationID: removed.integrationID, credentialID: id },
            { global: true }
          );
        if (removed.switched)
          yield* bus.publish(
            Event.Switched,
            { integrationID: removed.integrationID, credentialID: removed.credentialID },
            { global: true }
          );
      })
    });
    return service;
  })
);
const node = makeGlobalNode({ service: Service, layer, deps: [node$1, node$2, EffectFlock.node] });

export { Event, External, ID, Info, Key, OAuth, Service, Value, expiring, node };
