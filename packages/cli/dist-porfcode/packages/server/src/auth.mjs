import * as ServerAuth from "./auth.mjs";
import { timingSafeEqual, createHmac } from 'node:crypto';
import { Service as Service$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { succeed } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { none, isNone, isSome } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { value } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Redacted.mjs';

const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;
class Config extends Service$1()("@opencode/ServerAuthConfig") {
  static configLayer(input) {
    return succeed(this, this.of({ ...input, username: "opencode" }));
  }
  static get layer() {
    return this.configLayer({ password: none() });
  }
}
function required(config) {
  return isSome(config.password) && config.password.value !== "";
}
function authorized(credentials, config) {
  if (isNone(config.password) || credentials.username !== config.username) return false;
  const password = value(credentials.password);
  return password === config.password.value || verifySession(password, config);
}
function issueSession(config, now = Date.now()) {
  if (isNone(config.password)) return;
  const expires = String(Math.floor(now / 1e3) + SESSION_TTL_SECONDS);
  return `${expires}.${sign(config.password.value, expires)}`;
}
function verifySession(token, config, now = Date.now()) {
  if (isNone(config.password)) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const expires = Number(parts[0]);
  if (!Number.isSafeInteger(expires) || expires * 1e3 <= now) return false;
  const expected = Buffer.from(sign(config.password.value, parts[0]));
  const actual = Buffer.from(parts[1]);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
function sessionCookieName(host) {
  const port = URL.parse(`http://${host ?? ""}`)?.port;
  return port ? `opencode_session_${port}` : "opencode_session";
}
function sign(password, payload) {
  const key = createHmac("sha256", password).update("opencode-session-v1").digest();
  return createHmac("sha256", key).update(payload).digest("base64url");
}

export { Config, SESSION_TTL_SECONDS, authorized, issueSession, required, sessionCookieName, verifySession };
