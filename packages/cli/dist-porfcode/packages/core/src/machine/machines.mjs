import * as Machines from "./machines.mjs";
export { Info, Status } from '../../../schema/src/machine.mjs';
import { makeGlobalNode } from '../../../util/src/effect/app-node.mjs';
import { randomBytes, createHash } from 'node:crypto';
import { eq } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/conditions.mjs';
import { node as node$1, Service as Service$1 } from '../database/database.mjs';
import { makeUnsafe } from '../effect/keyed-mutex.mjs';
import '../../../util/src/process.mjs';
import '../environment/files.mjs';
import { ID, localID } from '../environment/environment.mjs';
import { node as node$3, Service as Service$3 } from '../kv.mjs';
import { node as node$2, Service as Service$2 } from './identity.mjs';
import { make, PeerFailed } from './driver.mjs';
import { PeerLink } from './wire.mjs';
import { encode } from './join.mjs';
import { MachineTable } from './sql.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, orDie, fn, all, tapError, void as void_, uninterruptible, timeout, ignore, onError } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { isNone, isSome } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { currentTimeMillis } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';
import { is, TaggedError, decodeUnknownOption, String, isPattern, makeFilter, Struct, Boolean, Finite } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { Service as Service$4 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';

const Name = String.check(
  isPattern(/^[a-z][a-z0-9-]{1,62}$/),
  makeFilter((name) => name !== localID, { expected: "a name other than local" })
);
class NotFound extends TaggedError()("Machines.NotFound", {
  machine: ID
}) {
  get message() {
    return `No machine named ${JSON.stringify(this.machine)}.`;
  }
}
class InvalidName extends TaggedError()("Machines.InvalidName", {
  name: String
}) {
  get message() {
    return `${JSON.stringify(this.name)} is not a machine name. Use lowercase letters, digits and hyphens, starting with a letter, 2 to 63 characters, and not "local".`;
  }
}
class AlreadyExists extends TaggedError()("Machines.AlreadyExists", {
  machine: ID
}) {
  get message() {
    return `${JSON.stringify(this.machine)} is already a machine.`;
  }
}
class AlreadyPaired extends TaggedError()("Machines.AlreadyPaired", {
  machine: ID
}) {
  get message() {
    return `${JSON.stringify(this.machine)} is already paired. Use replace to pair it again.`;
  }
}
class InvalidJoin extends TaggedError()("Machines.InvalidJoin", {}) {
  get message() {
    return "That join string is not valid.";
  }
}
class UnknownKey extends TaggedError()("Machines.UnknownKey", {}) {
  get message() {
    return "No machine has that key.";
  }
}
class Service extends Service$4()("@opencode/Machines") {
}
const SECRET_BYTES = 32;
const KEY_BYTES = 32;
const INVITE_TTL = 5 * 60 * 1e3;
const PEER_CLOSE_WAIT = "5 seconds";
const INVITE_PREFIX = "machine.invite:";
const inviteKey = (id) => `${INVITE_PREFIX}${id}`;
const Invitation = Struct({
  hash: String,
  expires: Finite,
  replace: Boolean
});
const decodeInvitation = decodeUnknownOption(Invitation);
const digest = (secret) => createHash("sha256").update(secret).digest("base64url");
const token = () => randomBytes(SECRET_BYTES).toString("base64url");
const layer = effect(
  Service,
  gen(function* () {
    const db = (yield* Service$1).db;
    const identity = yield* Service$2;
    const kv = yield* Service$3;
    const locks = makeUnsafe();
    const rows = yield* db.select({ id: MachineTable.id, key: MachineTable.key }).from(MachineTable).all().pipe(orDie);
    const instances = new Map(rows.map((row) => [row.id, make(row.id)]));
    const keys = new Map(
      rows.flatMap((row) => row.key === null ? [] : [[row.id, row.key]])
    );
    const inviteLocks = makeUnsafe();
    const links = /* @__PURE__ */ new Map();
    const linking = makeUnsafe();
    const forwards = /* @__PURE__ */ new Map();
    const status = (id, current) => {
      if (current._tag === "Connected") {
        const online = { type: "online", os: current.hello.os, arch: current.hello.arch };
        return current.connection ? { ...online, connection: current.connection } : online;
      }
      if (current._tag === "Refused") return { type: "incompatible", reason: current.reason };
      return keys.has(id) ? { type: "offline" } : { type: "unpaired" };
    };
    const revoke = (machine, grant) => machine.peer({ type: "peer-revoke", token: grant }).pipe(ignore);
    const paired = (id) => gen(function* () {
      const machine = instances.get(id);
      if (!machine) return yield* new NotFound({ machine: id });
      const key = keys.get(id);
      if (!key) return yield* new PeerFailed({ machine: id, reason: "not paired" });
      return { machine, key };
    });
    const findInvitation = (hash) => gen(function* () {
      const now = yield* currentTimeMillis;
      let after;
      for (; ; ) {
        const page = yield* kv.scan({ prefix: INVITE_PREFIX, limit: 1e3, after });
        for (const entry of page.entries) {
          const invitation = decodeInvitation(entry.value);
          if (isNone(invitation)) continue;
          const id = ID.make(entry.key.slice(INVITE_PREFIX.length));
          if (invitation.value.expires <= now) {
            yield* inviteLocks.withLock(id)(
              gen(function* () {
                const current = decodeInvitation(yield* kv.get(inviteKey(id)));
                if (isSome(current) && current.value.expires <= now) yield* kv.remove(inviteKey(id));
              }).pipe(uninterruptible)
            );
            continue;
          }
          if (invitation.value.hash === hash) return id;
        }
        if (page.next === void 0) return void 0;
        after = page.next;
      }
    });
    const link = (fromID, toID) => gen(function* () {
      if (fromID === toID)
        return yield* new PeerFailed({ machine: fromID, reason: "both ends are on the same machine" });
      const from = yield* paired(fromID);
      const to = yield* paired(toID);
      const pair = [fromID, toID].toSorted().join(" ");
      const id = yield* linking.withLock(pair)(
        gen(function* () {
          const current = links.get(pair);
          if (current && from.machine.links().has(current) && to.machine.links().has(current)) return current;
          if (current)
            yield* all(
              [from, to].map((side) => side.machine.peer({ type: "peer-close", link: current }).pipe(ignore)),
              { concurrency: "unbounded" }
            );
          links.delete(pair);
          const next = PeerLink.make(crypto.randomUUID());
          yield* all(
            [
              to.machine.peer({ type: "peer-accept", link: next, key: from.key }),
              from.machine.peer({ type: "peer-connect", link: next, key: to.key })
            ],
            { concurrency: "unbounded" }
          ).pipe(
            onError(
              () => all(
                [from, to].map((side) => side.machine.peer({ type: "peer-close", link: next }).pipe(ignore)),
                { concurrency: "unbounded" }
              )
            )
          );
          links.set(pair, next);
          return next;
        })
      );
      return { id, from: from.machine, to: to.machine };
    });
    return Service.of({
      add: fn("Machines.add")(function* (name) {
        if (!is(Name)(name)) return yield* new InvalidName({ name });
        const id = ID.make(name);
        yield* locks.withLock(id)(
          gen(function* () {
            if (instances.has(id)) return yield* new AlreadyExists({ machine: id });
            const inserted = yield* db.insert(MachineTable).values({ id, time_created: yield* currentTimeMillis }).onConflictDoNothing().returning({ id: MachineTable.id }).get().pipe(orDie);
            instances.set(id, make(id));
            if (!inserted) return yield* new AlreadyExists({ machine: id });
          }).pipe(uninterruptible)
        );
        return id;
      }),
      remove: fn("Machines.remove")(function* (id) {
        const removed = yield* locks.withLock(id)(
          gen(function* () {
            const machine = instances.get(id);
            if (!machine) return false;
            yield* db.delete(MachineTable).where(eq(MachineTable.id, id)).run().pipe(orDie);
            keys.delete(id);
            instances.delete(id);
            machine.close(new NotFound({ machine: id }));
            yield* inviteLocks.withLock(id)(kv.remove(inviteKey(id)));
            forwards.forEach((forward, key) => {
              if (forward.from === machine || forward.to === machine) forwards.delete(key);
            });
            return true;
          }).pipe(uninterruptible)
        );
        if (!removed) return false;
        const closing = [...links].flatMap(([pair, link2]) => {
          const ends = pair.split(" ");
          if (!ends.includes(id)) return [];
          links.delete(pair);
          return ends.flatMap((end) => {
            const other = end === id ? void 0 : instances.get(ID.make(end));
            return other ? [other.peer({ type: "peer-close", link: link2 }).pipe(timeout(PEER_CLOSE_WAIT), ignore)] : [];
          });
        });
        yield* all(closing, { concurrency: "unbounded", discard: true });
        return true;
      }),
      list: fn("Machines.list")(function* () {
        return [...instances].sort(([left], [right]) => left.localeCompare(right)).map(([id, machine]) => ({ id, status: status(id, machine.status()) }));
      }),
      get: fn("Machines.get")(function* (id) {
        const machine = instances.get(id);
        if (!machine) return yield* new NotFound({ machine: id });
        return machine.environment;
      }),
      home: fn("Machines.home")(function* (id) {
        const machine = instances.get(id);
        if (!machine) return yield* new NotFound({ machine: id });
        return (yield* machine.connected).home;
      }),
      connect: fn("Machines.connect")(function* (id, connection) {
        const machine = instances.get(id);
        if (!machine) return yield* new NotFound({ machine: id });
        yield* machine.connect(connection);
      }),
      refuse: fn("Machines.refuse")(function* (id, reason) {
        instances.get(id)?.refuse(reason);
      }),
      ready: fn("Machines.ready")(function* (id) {
        const machine = instances.get(id);
        if (!machine) return yield* new NotFound({ machine: id });
        yield* machine.connected;
      }),
      invite: fn("Machines.invite")(function* (id, options) {
        const home = yield* identity.publicKey();
        const now = yield* currentTimeMillis;
        const secret = randomBytes(SECRET_BYTES);
        const expires = now + INVITE_TTL;
        yield* inviteLocks.withLock(id)(
          gen(function* () {
            if (!instances.has(id)) return yield* new NotFound({ machine: id });
            if (keys.has(id) && !options.replace) return yield* new AlreadyPaired({ machine: id });
            yield* kv.set(inviteKey(id), { hash: digest(secret), expires, replace: options.replace === true });
          }).pipe(uninterruptible)
        );
        return encode({ v: 1, home, secret, expires, reach: options.reach });
      }),
      join: fn("Machines.join")(function* (input) {
        if (input.key.length !== KEY_BYTES) return yield* new InvalidJoin();
        const hash = digest(input.secret);
        const id = yield* findInvitation(hash);
        if (id === void 0) return yield* new InvalidJoin();
        const key = Buffer.from(input.key).toString("base64url");
        yield* locks.withLock(id)(
          gen(function* () {
            const invitation = yield* inviteLocks.withLock(id)(
              gen(function* () {
                const stored = decodeInvitation(yield* kv.get(inviteKey(id)));
                if (isNone(stored) || stored.value.hash !== hash) return yield* new InvalidJoin();
                yield* kv.remove(inviteKey(id));
                return stored.value;
              }).pipe(uninterruptible)
            );
            const now = yield* currentTimeMillis;
            if (now >= invitation.expires) return yield* new InvalidJoin();
            if (keys.has(id) && !invitation.replace) return yield* new InvalidJoin();
            if ([...keys].some(([other, stored]) => stored === key && other !== id)) return yield* new InvalidJoin();
            const written = yield* db.update(MachineTable).set({ key }).where(eq(MachineTable.id, id)).returning({ id: MachineTable.id }).get().pipe(orDie);
            if (!written) return yield* new InvalidJoin();
            keys.set(id, key);
          }).pipe(uninterruptible)
        );
        return id;
      }),
      identify: fn("Machines.identify")(function* (key) {
        const encoded = Buffer.from(key).toString("base64url");
        const paired2 = [...keys].find(([, stored]) => stored === encoded);
        if (!paired2) return yield* new UnknownKey();
        return paired2[0];
      }),
      copy: fn("Machines.copy")(function* (from, to) {
        const shared = yield* link(from.machine, to.machine);
        const grant = token();
        yield* all(
          [
            shared.to.peer({ type: "peer-receive", link: shared.id, token: grant, path: to.path }),
            shared.from.peer({ type: "peer-send", link: shared.id, token: grant, path: from.path })
          ],
          { concurrency: "unbounded" }
          // A lost answer is no failure: the transfer goes on between the workers.
        ).pipe(
          tapError((error) => error._tag === "Machine.PeerFailed" ? revoke(shared.to, grant) : void_)
        );
      }),
      forward: fn("Machines.forward")(function* (from, to) {
        const shared = yield* link(from.machine, to.machine);
        const grant = token();
        yield* shared.to.peer({ type: "peer-allow", link: shared.id, token: grant, port: to.port });
        yield* shared.from.peer({ type: "peer-forward", link: shared.id, token: grant, port: from.port }).pipe(
          tapError((error) => error._tag === "Machine.PeerFailed" ? revoke(shared.to, grant) : void_)
        );
        const id = crypto.randomUUID();
        forwards.set(id, { from: shared.from, to: shared.to, token: grant });
        return id;
      }),
      unforward: fn("Machines.unforward")(function* (id) {
        const forward = forwards.get(id);
        if (!forward) return false;
        forwards.delete(id);
        yield* all(
          [forward.from, forward.to].map((side) => revoke(side, forward.token)),
          { concurrency: "unbounded" }
        );
        return true;
      })
    });
  })
);
const node = makeGlobalNode({ service: Service, layer, deps: [node$1, node$2, node$3] });

export { AlreadyExists, AlreadyPaired, InvalidJoin, InvalidName, Name, NotFound, Service, UnknownKey, node };
