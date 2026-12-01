import * as PushSender from "./sender.mjs";
import { makeGlobalNode } from '../../../util/src/effect/app-node.mjs';
import { httpClient } from '../../../util/src/effect/app-node-platform.mjs';
import { node as node$2, Service as Service$2, scanAll } from '../kv.mjs';
import { seal } from './crypto.mjs';
import { node as node$1, Service as Service$1 } from './list.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fn, logWarning, sleep, forEach, ignoreCause, forkIn, asVoid, flatMap, ignore, as, timeout, provideService, orElseSucceed } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { HttpClient, TracerDisabledWhen } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClient.mjs';
import { Scope } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Scope.mjs';
import { getOrUndefined, isSome } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { post, bodyJsonUnsafe } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientRequest.mjs';
import { RequestInit } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/FetchHttpClient.mjs';
import { Service as Service$3 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { decodeUnknownOption, Struct, String, Array as ArraySchema } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

class Service extends Service$3()("@opencode/PushSender") {
}
const maxMessageBytes = 2600;
const maxBodyChars = 200;
const attempts = 3;
const Sent = Struct({ sessionID: String, devices: ArraySchema(String) });
const decodeSent = decodeUnknownOption(Sent);
const sentKey = (id) => `push:sent:${id}`;
const sentPrefix = "push:sent:";
const shorten = (text, bytes) => {
  const chars = Array.from(text);
  let dropped = 0;
  while (chars.length > 0 && dropped < bytes + 3) {
    dropped += Buffer.byteLength(JSON.stringify(chars.pop()), "utf8") - 2;
  }
  if (chars.length === 0) return void 0;
  return chars.join("") + "…";
};
const cutResources = (data, over) => {
  const all = data.resources;
  if (!all) return data;
  const cut = (kept2) => ({
    ...data,
    resources: kept2,
    ...kept2.length < all.length && { resourceCount: all.length },
    truncated: true
  });
  const kept = [];
  for (const item of all) {
    const bytes = over(cut([...kept, item]));
    if (bytes > 0) {
      const short = shorten(item, bytes);
      return cut(short === void 0 ? kept : [...kept, short]);
    }
    kept.push(item);
  }
  return cut(kept);
};
const cutField = (change) => (data, over) => {
  const [field] = data.fields ?? [];
  const cut = (field2) => ({ ...data, fields: [field2], truncated: true });
  const next = field && change(field, (field2) => over(cut(field2)));
  return next ? cut(next) : data;
};
const steps = [
  (data) => data.inlineReply ? { ...data, inlineReply: void 0, truncated: true } : data,
  (data) => data.text === void 0 ? data : { ...data, text: void 0, truncated: true },
  (data, over) => {
    if (data.error?.message === void 0) return data;
    const marked = { ...data, truncated: true };
    return { ...marked, error: { ...data.error, message: shorten(data.error.message, over(marked)) } };
  },
  cutResources,
  cutField(
    (field) => field.options?.some((option) => option.description !== void 0) ? { ...field, options: field.options.map((option) => ({ label: option.label, value: option.value })) } : void 0
  ),
  cutField(
    (field, over) => field.description === void 0 ? void 0 : { ...field, description: shorten(field.description, over(field)) }
  )
];
const message = (notification) => {
  const chars = Array.from(notification.body);
  const body = chars.length > maxBodyChars ? chars.slice(0, maxBodyChars - 1).join("") + "…" : notification.body;
  const make = (data2, directory) => JSON.stringify({
    v: 1,
    type: notification.type,
    id: notification.id,
    time: notification.time,
    sessionID: notification.sessionID,
    directory,
    ...notification.attention && { attention: true },
    title: notification.title,
    body,
    data: data2
  });
  const over = (data2) => Buffer.byteLength(make(data2, notification.directory), "utf8") - maxMessageBytes;
  const data = steps.reduce((data2, step) => over(data2) > 0 ? step(data2, over) : data2, notification.data);
  if (over(data) <= 0) return make(data, notification.directory);
  return make({
    requestID: data.requestID,
    formID: data.formID,
    replySessionID: data.replySessionID,
    kind: data.kind,
    fieldCount: data.fieldCount,
    decisions: data.decisions,
    outcome: data.outcome,
    messageID: data.messageID,
    idleMessageID: data.idleMessageID,
    background: data.background,
    truncated: true
  });
};
const level = (device, sessions, sessionID) => device.sessions[sessionID]?.level ?? sessions[sessionID]?.level ?? device.settings.default;
const layer = effect(
  Service,
  gen(function* () {
    const list = yield* Service$1;
    const kv = yield* Service$2;
    const http = yield* HttpClient;
    const scope = yield* Scope;
    const post$1 = (url, box, silent) => http.execute(post(url).pipe(bodyJsonUnsafe(silent ? { box, silent } : { box }))).pipe(
      flatMap((response) => response.text.pipe(ignore, as(response.status))),
      timeout("10 seconds"),
      provideService(RequestInit, { redirect: "manual" }),
      provideService(TracerDisabledWhen, () => true),
      orElseSucceed(() => void 0)
    );
    const push = fn("PushSender.push")(function* (device, text, silent) {
      const box = seal(device.secret, device.id, text);
      for (let attempt = 1; attempt <= attempts; attempt++) {
        const status = yield* post$1(device.callbackURL, box, silent);
        if (status === 404 || status === 410) return yield* list.removeGone(device.id, device.callbackURL);
        if (status !== void 0 && status < 300) return;
        if (status !== void 0 && status < 500)
          return yield* logWarning("relay rejected a push notification", { deviceID: device.id, status });
        if (attempt < attempts) yield* sleep("1 second");
      }
      yield* logWarning("gave up sending a push notification", { deviceID: device.id, attempts });
    });
    const getSent = fn("PushSender.getSent")(function* (id) {
      return getOrUndefined(decodeSent(yield* kv.get(sentKey(id))));
    });
    const deliver = fn("PushSender.deliver")(function* (notification) {
      const targets = yield* list.targets();
      if (targets.settings.paused) return;
      const devices = targets.devices.filter((device) => {
        if (device.paused) return false;
        const wanted = level(device, targets.sessions, notification.sessionID);
        if (wanted === "none") return false;
        if (wanted === "attention" && !notification.attention) return false;
        return true;
      });
      if (devices.length === 0) return;
      const previous = yield* getSent(notification.id);
      yield* kv.set(sentKey(notification.id), {
        sessionID: notification.sessionID,
        devices: Array.from(/* @__PURE__ */ new Set([...previous?.devices ?? [], ...devices.map((device) => device.id)]))
      });
      yield* forEach(
        devices,
        (device) => push(device, message(notification), false).pipe(
          ignoreCause({ log: "Warn", message: "Failed to send a push notification" })
        ),
        { concurrency: "unbounded", discard: true }
      );
    });
    const clear = fn("PushSender.clear")(function* (ids, time) {
      const cleared = [];
      for (const id of ids) {
        const sent = yield* getSent(id);
        yield* kv.remove(sentKey(id));
        if (sent) cleared.push({ id, ...sent });
      }
      if (cleared.length === 0) return;
      const targets = yield* list.targets();
      yield* forEach(
        cleared.flatMap(
          (item) => targets.devices.filter((device) => item.devices.includes(device.id)).map((device) => push(device, JSON.stringify({ v: 1, type: "clear", ids: [item.id], time }), true))
        ),
        ignoreCause({ log: "Warn", message: "Failed to clear a push notification" }),
        { concurrency: "unbounded", discard: true }
      );
    });
    const clearSession = fn("PushSender.clearSession")(function* (sessionID, time) {
      const ids = (yield* scanAll(kv, sentPrefix, 1e3)).flatMap((entry) => {
        const sent = decodeSent(entry.value);
        return isSome(sent) && sent.value.sessionID === sessionID ? [entry.key.slice(sentPrefix.length)] : [];
      });
      yield* clear(ids, time);
    });
    return Service.of({
      send: (notification) => deliver(notification).pipe(forkIn(scope), asVoid),
      clear: (ids, time) => clear(ids, time).pipe(forkIn(scope), asVoid),
      clearSession: (sessionID, time) => clearSession(sessionID, time).pipe(forkIn(scope), asVoid)
    });
  })
);
const node = makeGlobalNode({ service: Service, layer, deps: [node$1, node$2, httpClient] });

export { Service, level, message, node };
