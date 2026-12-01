import * as PushList from "./list.mjs";
import { Event, Settings, Bell, DeviceID, Time, DeviceSettings, Platform } from '../../../schema/src/push.mjs';
import { Deleted } from '../../../schema/src/session-event.mjs';
import { makeGlobalNode } from '../../../util/src/effect/app-node.mjs';
import { node as node$1, Service as Service$2 } from '../bus.mjs';
import { node as node$2, Service as Service$1, scanAll } from '../kv.mjs';
import { agree, newServerKey } from './crypto.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, asVoid, fn, ignoreCause, forkScoped } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { isNone, filter, getOrUndefined, isSome } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { currentTimeMillis } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';
import { runForEach } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { makeUnsafe } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Semaphore.mjs';
import { Service as Service$3 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { decodeUnknownOption, TaggedError, String, Struct, Boolean, Record } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Stored = Struct({
  id: DeviceID,
  name: String,
  platform: Platform,
  callbackURL: String,
  expiresAt: Time,
  phoneKey: String,
  serverKey: String,
  secret: String,
  settings: DeviceSettings,
  sessions: Record(String, Bell),
  paused: Boolean,
  createdAt: Time,
  updatedAt: Time
});
class InvalidError extends TaggedError()("PushList.InvalidError", {
  reason: String
}) {
  get message() {
    return this.reason;
  }
}
class NotFoundError extends TaggedError()("PushList.NotFoundError", {
  id: DeviceID
}) {
  get message() {
    return `No phone registered with ID ${this.id}.`;
  }
}
class Service extends Service$3()("@opencode/PushList") {
}
const deviceKey = (id) => `push:device:${id}`;
const devicePrefix = "push:device:";
const settingsKey = "push:settings";
const sessionKey = (sessionID) => `push:session:${sessionID}`;
const sessionPrefix = "push:session:";
const decodeStored = decodeUnknownOption(Stored);
const decodeSettings = decodeUnknownOption(Settings);
const decodeBell = decodeUnknownOption(Bell);
const relays = ["https://opencode-notify-relay.anomalyco.workers.dev", "https://notify.dev.opencode.ai"];
const notifyPath = /^\/v2\/notify\/[A-Za-z0-9_-]+$/;
const validURL = (callbackURL) => {
  const url = URL.parse(callbackURL);
  if (!url || url.href !== callbackURL) return false;
  if (url.protocol !== "https:") return false;
  if (url.username || url.password || url.search || url.hash) return false;
  if (!relays.includes(url.origin)) return false;
  return notifyPath.test(url.pathname);
};
const liveBells = (bells, now) => {
  const live = {};
  for (const [sessionID, bell] of Object.entries(bells)) {
    if (bell.until !== void 0 && bell.until <= now) continue;
    live[sessionID] = bell;
  }
  return live;
};
const toDevice = (stored) => ({
  id: stored.id,
  name: stored.name,
  platform: stored.platform,
  expiresAt: stored.expiresAt,
  settings: stored.settings,
  paused: stored.paused,
  sessions: stored.sessions,
  time: { created: stored.createdAt, updated: stored.updatedAt }
});
const layer = effect(
  Service,
  gen(function* () {
    const kv = yield* Service$1;
    const bus = yield* Service$2;
    const lock = makeUnsafe(1);
    const changed = bus.publish(Event.Updated, {}, { global: true }).pipe(asVoid);
    const scan = fn("PushList.scan")((prefix) => scanAll(kv, prefix, 1e3));
    const readDevice = fn("PushList.readDevice")(function* (id) {
      return decodeStored(yield* kv.get(deviceKey(id)));
    });
    const readDevices = fn("PushList.readDevices")(function* (now) {
      const devices = [];
      for (const entry of yield* scan(devicePrefix)) {
        const stored = decodeStored(entry.value);
        if (isNone(stored) || stored.value.expiresAt <= now) {
          yield* kv.remove(entry.key);
          continue;
        }
        const sessions = liveBells(stored.value.sessions, now);
        if (Object.keys(sessions).length === Object.keys(stored.value.sessions).length) {
          devices.push(stored.value);
          continue;
        }
        const cleaned = { ...stored.value, sessions };
        yield* kv.set(entry.key, cleaned);
        devices.push(cleaned);
      }
      return devices;
    });
    const readSettings = fn("PushList.readSettings")(function* (now) {
      const settings = decodeSettings(yield* kv.get(settingsKey));
      if (isNone(settings)) return { paused: false };
      if (settings.value.until === void 0 || settings.value.until > now) return settings.value;
      yield* kv.remove(settingsKey);
      return { paused: false };
    });
    const readSessionBells = fn("PushList.readSessionBells")(function* (now) {
      const bells = {};
      for (const entry of yield* scan(sessionPrefix)) {
        const bell = decodeBell(entry.value);
        if (isNone(bell) || bell.value.until !== void 0 && bell.value.until <= now) {
          yield* kv.remove(entry.key);
          continue;
        }
        bells[entry.key.slice(sessionPrefix.length)] = bell.value;
      }
      return bells;
    });
    const register = fn("PushList.register")(function* (id, input) {
      const now = yield* currentTimeMillis;
      if (!validURL(input.callbackURL))
        return yield* new InvalidError({ reason: "callbackURL must be a /v2/notify/ URL on a notification relay" });
      if (input.expiresAt <= now) return yield* new InvalidError({ reason: "expiresAt must be in the future" });
      const existing = filter(yield* readDevice(id), (stored2) => stored2.expiresAt > now);
      const settings = input.settings ?? getOrUndefined(existing)?.settings ?? { default: "all" };
      if (isSome(existing) && existing.value.phoneKey === input.publicKey) {
        yield* kv.set(deviceKey(id), {
          ...existing.value,
          name: input.name,
          platform: input.platform,
          callbackURL: input.callbackURL,
          expiresAt: input.expiresAt,
          settings,
          updatedAt: now
        });
        yield* changed;
        return { publicKey: existing.value.serverKey };
      }
      const agreement = agree(newServerKey(), input.publicKey, id);
      if (isNone(agreement))
        return yield* new InvalidError({ reason: "publicKey must be a base64 uncompressed P-256 public key" });
      const stored = {
        id,
        name: input.name,
        platform: input.platform,
        callbackURL: input.callbackURL,
        expiresAt: input.expiresAt,
        phoneKey: input.publicKey,
        serverKey: agreement.value.serverKey,
        secret: agreement.value.secret,
        settings,
        sessions: isSome(existing) ? existing.value.sessions : {},
        paused: isSome(existing) ? existing.value.paused : false,
        createdAt: isSome(existing) ? existing.value.createdAt : now,
        updatedAt: now
      };
      yield* kv.set(deviceKey(id), stored);
      yield* changed;
      return { publicKey: stored.serverKey };
    });
    const remove = fn("PushList.remove")(function* (id) {
      if (isNone(yield* readDevice(id))) return;
      yield* kv.remove(deviceKey(id));
      yield* changed;
    });
    const removeGone = fn("PushList.removeGone")(function* (id, callbackURL) {
      const stored = yield* readDevice(id);
      if (isNone(stored) || stored.value.callbackURL !== callbackURL) return;
      yield* kv.remove(deviceKey(id));
      yield* changed;
    });
    const hasDevices = fn("PushList.hasDevices")(function* () {
      const page = yield* kv.scan({ prefix: devicePrefix, limit: 1 });
      return page.entries.length > 0;
    });
    const requireDevice = fn("PushList.requireDevice")(function* (id) {
      const now = yield* currentTimeMillis;
      const stored = yield* readDevice(id);
      if (isNone(stored) || stored.value.expiresAt <= now) return yield* new NotFoundError({ id });
      return stored.value;
    });
    const checkBell = fn("PushList.checkBell")(function* (bell) {
      const now = yield* currentTimeMillis;
      if (bell.until !== void 0 && bell.until <= now)
        return yield* new InvalidError({ reason: "until must be in the future" });
      return bell;
    });
    const update = fn("PushList.update")(function* (id, patch) {
      const stored = yield* requireDevice(id);
      const now = yield* currentTimeMillis;
      const updated = {
        ...stored,
        paused: patch.paused ?? stored.paused,
        settings: patch.settings ?? stored.settings,
        sessions: liveBells(stored.sessions, now),
        updatedAt: now
      };
      yield* kv.set(deviceKey(id), updated);
      yield* changed;
      return toDevice(updated);
    });
    const setDeviceBell = fn("PushList.setDeviceBell")(function* (id, sessionID, bell) {
      const stored = yield* requireDevice(id);
      const saved = yield* checkBell(bell);
      const now = yield* currentTimeMillis;
      yield* kv.set(deviceKey(id), { ...stored, sessions: { ...stored.sessions, [sessionID]: saved }, updatedAt: now });
      yield* changed;
      return saved;
    });
    const removeDeviceBell = fn("PushList.removeDeviceBell")(function* (id, sessionID) {
      const stored = yield* requireDevice(id);
      if (!(sessionID in stored.sessions)) return;
      const { [sessionID]: _, ...sessions } = stored.sessions;
      const now = yield* currentTimeMillis;
      yield* kv.set(deviceKey(id), { ...stored, sessions, updatedAt: now });
      yield* changed;
    });
    const setSessionBell = fn("PushList.setSessionBell")(function* (sessionID, bell) {
      const saved = yield* checkBell(bell);
      yield* kv.set(sessionKey(sessionID), saved);
      yield* changed;
      return saved;
    });
    const removeSessionBell = fn("PushList.removeSessionBell")(function* (sessionID) {
      if ((yield* kv.get(sessionKey(sessionID))) === void 0) return;
      yield* kv.remove(sessionKey(sessionID));
      yield* changed;
    });
    const setSettings = fn("PushList.setSettings")(function* (input) {
      const now = yield* currentTimeMillis;
      if (input.paused && input.until !== void 0 && input.until <= now)
        return yield* new InvalidError({ reason: "until must be in the future" });
      const saved = input.paused ? input : { paused: false };
      yield* kv.set(settingsKey, saved);
      yield* changed;
      return saved;
    });
    const forgetSession = fn("PushList.forgetSession")(function* (sessionID) {
      let found = (yield* kv.get(sessionKey(sessionID))) !== void 0;
      yield* kv.remove(sessionKey(sessionID));
      for (const stored of yield* readDevices(yield* currentTimeMillis)) {
        if (!(sessionID in stored.sessions)) continue;
        const { [sessionID]: _, ...sessions } = stored.sessions;
        yield* kv.set(deviceKey(stored.id), { ...stored, sessions });
        found = true;
      }
      if (found) yield* changed;
    });
    const targets = fn("PushList.targets")(function* () {
      const now = yield* currentTimeMillis;
      return {
        settings: yield* readSettings(now),
        devices: yield* readDevices(now),
        sessions: yield* readSessionBells(now)
      };
    });
    yield* bus.subscribe([Deleted]).pipe(
      runForEach(
        (event) => lock.withPermit(forgetSession(event.data.sessionID)).pipe(ignoreCause({ log: "Warn", message: "Failed to drop push bells for a deleted session" }))
      ),
      forkScoped({ startImmediately: true })
    );
    const info = fn("PushList.info")(function* () {
      const now = yield* currentTimeMillis;
      return {
        settings: yield* readSettings(now),
        devices: (yield* readDevices(now)).map(toDevice),
        sessions: yield* readSessionBells(now)
      };
    });
    return Service.of({
      register: (id, input) => lock.withPermit(register(id, input)),
      remove: (id) => lock.withPermit(remove(id)),
      removeGone: (id, callbackURL) => lock.withPermit(removeGone(id, callbackURL)),
      hasDevices,
      update: (id, patch) => lock.withPermit(update(id, patch)),
      setDeviceBell: (id, sessionID, bell) => lock.withPermit(setDeviceBell(id, sessionID, bell)),
      removeDeviceBell: (id, sessionID) => lock.withPermit(removeDeviceBell(id, sessionID)),
      setSessionBell: (sessionID, bell) => lock.withPermit(setSessionBell(sessionID, bell)),
      removeSessionBell: (sessionID) => lock.withPermit(removeSessionBell(sessionID)),
      setSettings: (input) => lock.withPermit(setSettings(input)),
      info: () => lock.withPermit(info()),
      targets: () => lock.withPermit(targets())
    });
  })
);
const node = makeGlobalNode({ service: Service, layer, deps: [node$1, node$2] });

export { InvalidError, NotFoundError, Service, Stored, node, relays, toDevice };
