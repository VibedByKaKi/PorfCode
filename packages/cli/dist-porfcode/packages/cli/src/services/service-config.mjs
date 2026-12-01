import * as ServiceConfig from "./service-config.mjs";
import { Service as Service$1 } from '../../../util/src/global.mjs';
import { OPENCODE_VERSION as version, OPENCODE_CHANNEL as channel } from '../version.mjs';
import { Hash } from '../../../util/src/hash.mjs';
import { Service } from '../../../client/src/effect/service.mjs';
import { randomBytes } from 'crypto';
import path__default from 'path';
import { selfCommand } from '../util/process.mjs';
import { ensure } from './remote-tunnel.mjs';
import { fn, fnUntraced, forEach, catchIf, undefined as undefined_, retry, gen, option, ignore } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { isSuccess, isFailure } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Result.mjs';
import { isNone } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { spaced } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schedule.mjs';
import { FileSystem } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/FileSystem.mjs';
import { decodeUnknownResult, fromJsonString, decodeUnknownOption, Struct, Boolean, TaggedError, String as String$1, decodeUnknownEffect, optional, Record, Array as ArraySchema, Int, isGreaterThanOrEqualTo, isLessThanOrEqualTo, Literal } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Info = Struct({
  disabled: optional(Boolean),
  // Present when remote access is on. The route is generated, never user-set: the secret subdomain the service is
  // served on.
  remote: optional(Struct({ route: String$1 })),
  // Set once the user has accepted exposing the service to the internet, or had remote access on before, so turning
  // remote access off and on again does not ask a second time.
  remoteAccepted: optional(Literal(true)),
  hostname: optional(String$1),
  port: optional(Int.check(isGreaterThanOrEqualTo(1), isLessThanOrEqualTo(65535))),
  password: optional(String$1),
  cors: optional(ArraySchema(String$1)),
  env: optional(Record(String$1, String$1))
});
class InvalidError extends TaggedError()("ServiceConfig.InvalidError", {
  path: String$1,
  issue: String$1
}) {
  get message() {
    return `Invalid service config at ${this.path}: ${this.issue}`;
  }
}
const keys = ["disabled", "remote", "hostname", "port", "password", "cors", "env"];
const decodeInfo = decodeUnknownResult(fromJsonString(Info));
const decodeLegacy = decodeUnknownOption(
  fromJsonString(Struct({ ...Info.fields, remote: Boolean }))
);
const decodeRegistration = decodeUnknownEffect(fromJsonString(Service.Info));
function filename(channel$1 = channel) {
  if (channel$1 === "latest" || channel$1 === "dev" || channel$1 === "beta" || channel$1 === "next") return "service.json";
  return `service-${channel$1.replace(/[^a-zA-Z0-9._-]/g, "-")}.json`;
}
function defaultPort(channel$1 = channel, platform = process.platform) {
  const port = channelPort(channel$1);
  if (platform === "win32" && port >= 32768) return 28672 | port & 4095;
  return port;
}
function channelPort(channel) {
  if (channel === "latest" || channel === "dev" || channel === "beta" || channel === "next") return 49374;
  if (channel === "local") return 49375;
  return 1e4 + Number.parseInt(Hash.fast(channel).slice(0, 8), 16) % 5e4;
}
function legacyFilename(channel$1 = channel) {
  if (channel$1 === "latest" || channel$1 === "local") return;
  return `service-${Hash.fast(channel$1)}.json`;
}
function versionBelongsToChannel(version$1, channel$1 = channel, installedVersion = version) {
  if (version$1 === void 0) return false;
  if (version$1 === installedVersion) return true;
  const prefix = `0.0.0-${channel$1}-`;
  if (!version$1.startsWith(prefix)) return false;
  return /^\d+(?:\.\d+)?$/.test(version$1.slice(prefix.length));
}
const migrateRegistration = fnUntraced(function* (legacy, file, channel$1 = channel, installedVersion = version) {
  const fs = yield* FileSystem;
  const text = yield* fs.readFileString(legacy).pipe(option);
  if (isNone(text)) return;
  const registration = yield* decodeRegistration(text.value).pipe(option);
  if (isNone(registration)) return;
  if (!versionBelongsToChannel(registration.value.version, channel$1, installedVersion)) return;
  yield* fs.writeFileString(file, text.value, { flag: "wx", mode: 384 }).pipe(ignore);
});
const migrateConfig = fnUntraced(function* (legacy, file) {
  const fs = yield* FileSystem;
  const text = yield* fs.readFileString(legacy).pipe(option);
  if (isNone(text)) return;
  if (isFailure(decodeInfo(text.value))) return;
  yield* fs.writeFileString(file, text.value, { flag: "wx", mode: 384 }).pipe(ignore);
});
function configKey(key) {
  const found = keys.find((candidate) => candidate === key);
  if (found !== void 0) return found;
  throw new Error(`Unknown service config key: ${key}`);
}
const paths = gen(function* () {
  const fs = yield* FileSystem;
  const global$1 = yield* Service$1;
  const name = filename();
  const legacy = legacyFilename();
  const file = path__default.join(global$1.state, name);
  return {
    fs,
    file,
    legacyConfigFile: legacy ? path__default.join(global$1.config, legacy) : void 0,
    legacyRegistrationFiles: [
      ...legacy ? [path__default.join(global$1.state, legacy)] : [],
      ...name !== "service.json" && channel !== "local" ? [path__default.join(global$1.state, "service.json")] : []
    ],
    configFile: path__default.join(global$1.config, name)
  };
});
function processEnv(env) {
  if (env === void 0) return void 0;
  const { XDG_STATE_HOME: _state, ...rest } = env;
  return rest;
}
const registrationFile = fnUntraced(function* () {
  const { file, legacyRegistrationFiles } = yield* paths;
  yield* forEach(legacyRegistrationFiles, (legacy) => migrateRegistration(legacy, file));
  return file;
});
const options = fnUntraced(function* (input = {}) {
  return {
    file: yield* registrationFile(),
    version: input.checkVersion ? version : void 0,
    env: processEnv((yield* read()).env),
    command: [...selfCommand(), "serve", "--service"]
  };
});
const read = fn("cli.service-config.read")(function* () {
  const { fs, configFile, legacyConfigFile } = yield* paths;
  if (legacyConfigFile) yield* migrateConfig(legacyConfigFile, configFile);
  const text = yield* fs.readFileString(configFile).pipe(
    catchIf(
      (error) => error.reason._tag === "NotFound",
      () => undefined_
    )
  );
  if (text === void 0) return {};
  const info = decodeInfo(text, { errors: "all" });
  if (isSuccess(info)) return info.success;
  const legacy = decodeLegacy(text);
  if (isNone(legacy)) {
    return yield* new InvalidError({ path: configFile, issue: info.failure.message });
  }
  const { remote: enabled, ...rest } = legacy.value;
  const repaired = enabled ? { ...rest, remote: { route: route() } } : rest;
  yield* write(repaired);
  return repaired;
});
function route() {
  return randomBytes(8).toString("hex");
}
const write = fn("cli.service-config.write")(function* (value) {
  const { fs, configFile } = yield* paths;
  const temp = configFile + "." + process.pid + ".tmp";
  yield* fs.makeDirectory(path__default.dirname(configFile), { recursive: true });
  yield* fs.writeFileString(temp, JSON.stringify(value, null, 2) + "\n", { mode: 384 });
  yield* fs.rename(temp, configFile).pipe(retry({ times: 20, schedule: spaced("10 millis") }));
});
const password = fn("cli.service-config.password")(function* (value) {
  const existing = yield* read();
  if (value === void 0 && existing.password) return existing.password;
  const next = value ?? randomBytes(32).toString("base64url");
  yield* write({ ...existing, password: next });
  return next;
});
const acceptRemote = fn("cli.service-config.accept-remote")(function* () {
  yield* write({ ...yield* read(), remoteAccepted: true });
});
const disableRemote = fnUntraced(function* () {
  const { remote: remote2, ...next } = yield* read();
  yield* write(remote2 === void 0 ? next : { ...next, remoteAccepted: true });
});
const remote = fn("cli.service-config.remote")(function* () {
  const existing = yield* read();
  if (existing.remote) return existing.remote.route;
  const next = route();
  yield* write({ ...existing, remote: { route: next } });
  return next;
});
const get = fn("cli.service-config.get")(function* (key, name) {
  if (key === void 0) {
    const { password: _password, ...safe } = yield* read();
    return JSON.stringify(safe.remote === void 0 ? safe : { ...safe, remote: {} }, null, 2);
  }
  const selected = configKey(key);
  if (selected !== "env" && name !== void 0) throw new Error(`Usage: opencode service get ${selected}`);
  switch (selected) {
    case "disabled": {
      return String((yield* read()).disabled ?? false);
    }
    case "remote": {
      return String((yield* read()).remote !== void 0);
    }
    case "hostname": {
      return (yield* read()).hostname ?? "";
    }
    case "port": {
      const port = (yield* read()).port;
      return port === void 0 ? "" : String(port);
    }
    case "password": {
      return yield* password();
    }
    case "cors": {
      return JSON.stringify((yield* read()).cors ?? [], null, 2);
    }
    case "env": {
      const env = (yield* read()).env ?? {};
      return name === void 0 ? JSON.stringify(env, null, 2) : env[name] ?? "";
    }
  }
});
const set = fn("cli.service-config.set")(function* (key, value, nestedValue) {
  const selected = configKey(key);
  if (selected !== "env" && nestedValue !== void 0)
    throw new Error(`Usage: opencode service set ${selected} <value>`);
  switch (selected) {
    case "disabled": {
      if (value !== "true" && value !== "false") throw new Error("Disabled must be true or false");
      if (value === "true") yield* Service.stop(yield* options());
      yield* write({ ...yield* read(), disabled: value === "true" });
      return;
    }
    case "remote": {
      if (value !== "true" && value !== "false") throw new Error("Remote must be true or false");
      const stopOptions = yield* options();
      if (value === "true") yield* ensure();
      yield* Service.stop(stopOptions);
      if (value === "true") {
        yield* remote();
        return;
      }
      yield* disableRemote();
      return;
    }
    case "hostname": {
      yield* Service.stop(yield* options());
      yield* write({ ...yield* read(), hostname: value });
      return;
    }
    case "port": {
      const port = Number(value);
      if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Port must be between 1 and 65535");
      yield* Service.stop(yield* options());
      yield* write({ ...yield* read(), port });
      return;
    }
    case "password": {
      yield* Service.stop(yield* options());
      yield* password(value);
      return;
    }
    case "env": {
      if (nestedValue === void 0) throw new Error("Usage: opencode service set env <key> <value>");
      yield* Service.stop(yield* options());
      const existing = yield* read();
      yield* write({ ...existing, env: { ...existing.env, [value]: nestedValue } });
      return;
    }
    case "cors": {
      const cors = value.split(",").map((origin) => origin.trim());
      if (cors.some((origin) => {
        const url = URL.parse(origin);
        return !url || url.protocol !== "http:" && url.protocol !== "https:" || url.origin !== origin;
      }))
        throw new Error("CORS must be a comma-separated list of HTTP(S) origins without paths or trailing slashes");
      yield* Service.stop(yield* options());
      yield* write({ ...yield* read(), cors });
      return;
    }
  }
});
const unset = fn("cli.service-config.unset")(function* (key, name) {
  const selected = configKey(key);
  if (selected !== "env" && name !== void 0) throw new Error(`Usage: opencode service unset ${selected}`);
  switch (selected) {
    case "disabled": {
      const { disabled: _disabled, ...next } = yield* read();
      yield* write(next);
      return;
    }
    case "remote": {
      yield* Service.stop(yield* options());
      yield* disableRemote();
      return;
    }
    case "hostname": {
      yield* Service.stop(yield* options());
      const { hostname: _hostname, ...next } = yield* read();
      yield* write(next);
      return;
    }
    case "port": {
      yield* Service.stop(yield* options());
      const { port: _port, ...next } = yield* read();
      yield* write(next);
      return;
    }
    case "password": {
      yield* Service.stop(yield* options());
      const { password: _password, ...next } = yield* read();
      yield* write(next);
      return;
    }
    case "env": {
      if (name === void 0) throw new Error("Usage: opencode service unset env <key>");
      yield* Service.stop(yield* options());
      const existing = yield* read();
      const { [name]: _removed, ...env } = existing.env ?? {};
      const { env: _existingEnv, ...rest } = existing;
      yield* write(Object.keys(env).length === 0 ? rest : { ...rest, env });
      return;
    }
    case "cors": {
      yield* Service.stop(yield* options());
      const { cors: _cors, ...next } = yield* read();
      yield* write(next);
      return;
    }
  }
});

export { Info, InvalidError, acceptRemote, defaultPort, filename, get, legacyFilename, migrateConfig, migrateRegistration, options, password, processEnv, read, registrationFile, remote, set, unset, versionBelongsToChannel };
