import * as ServerConnection from "./server-connection.mjs";
import { Service } from '../../../client/src/effect/service.mjs';
import { ClientError } from '../../../client/src/promise/generated/client-error.mjs';
import { isUnauthorizedError } from '../../../client/src/promise/generated/types.mjs';
import { make } from '../../../client/src/promise/client.mjs';
import { OPENCODE_VERSION as version } from '../version.mjs';
import { Server, Standalone } from '../commands/commands.mjs';
import { password } from '../env.mjs';
import { read, options } from './service-config.mjs';
import { start } from './standalone.mjs';
import { errorMessage } from '../util/error.mjs';
import { fn, serviceOption, map, fail, tryPromise, gen, fnUntraced } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { flatten, getOrUndefined, getOrElse } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { value } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Redacted.mjs';

const resolve = fn("cli.server-connection.resolve")(function* (args = {}) {
  const serverFlag = yield* serviceOption(Server).pipe(map(flatten));
  const standaloneFlag = yield* serviceOption(Standalone);
  const server = args.server ?? getOrUndefined(serverFlag);
  const standalone = args.standalone ?? getOrElse(standaloneFlag, () => false);
  if (server !== void 0 && standalone)
    return yield* fail(new Error("--server and --standalone cannot be combined"));
  if (server !== void 0) {
    const password$1 = yield* password;
    const endpoint = {
      url: server,
      auth: password$1 ? { type: "basic", username: "opencode", password: value(password$1) } : void 0
    };
    const client$1 = make({ baseUrl: endpoint.url, headers: Service.headers(endpoint) });
    const health = yield* tryPromise({
      try: () => client$1.server.info({ signal: AbortSignal.timeout(5e3) }),
      catch: (cause) => connectError(endpoint, cause)
    });
    if (health.version !== version)
      process.stderr.write(
        `Warning: Server at ${endpoint.url} has version ${health.version}; this client is ${version}. Continuing anyway.
`
      );
    return { endpoint };
  }
  if (standalone || (yield* read()).disabled === true) {
    return { endpoint: yield* start(), standalone: true };
  }
  const mismatch = args.mismatch ?? "ignore";
  const options$1 = yield* options({ checkVersion: mismatch !== "ignore" });
  if (args.autostart === false) {
    const endpoint = yield* Service.discover({ ...options$1, version: void 0 });
    if (!endpoint) return { endpoint: yield* start(), standalone: true };
    return { endpoint, service: managedService(options$1) };
  }
  return {
    endpoint: yield* resolveManaged({ ...options$1, onStart: args.onStart }, mismatch),
    service: managedService(options$1)
  };
});
function managedService(options) {
  const reconnectOptions = { ...options, version: void 0 };
  return {
    reconnect: () => Service.ensure(reconnectOptions),
    restart: () => gen(function* () {
      yield* Service.stop({ file: options.file, pty: "handoff" });
      yield* Service.ensure(reconnectOptions);
    })
  };
}
const shutdownPersistentPty = fn("cli.server-connection.shutdown-persistent-pty")(function* (options) {
  const endpoint = yield* Service.discover({ ...options, version: void 0 });
  if (!endpoint) return;
  const client$1 = make({ baseUrl: endpoint.url, headers: Service.headers(endpoint) });
  yield* tryPromise(() => client$1.experimental.persistentPty.shutdown());
});
const resolveManaged = fnUntraced(function* (options, mismatch) {
  if (mismatch === "replace") return yield* Service.ensure(options);
  if (mismatch === "ignore") return yield* Service.ensure({ ...options, version: void 0 });
  const compatible = yield* Service.discover(options);
  if (compatible !== void 0) return compatible;
  const existing = yield* Service.discover({ ...options, version: void 0 });
  if (existing !== void 0)
    return yield* fail(new Error("Background server version does not match this client"));
  return yield* Service.ensure(options);
});
function connectError(endpoint, cause) {
  if (isUnauthorizedError(cause)) {
    return new Error(
      endpoint.auth === void 0 ? `Server at ${endpoint.url} requires a password; set OPENCODE_PASSWORD` : `Server at ${endpoint.url} rejected the password`,
      { cause }
    );
  }
  if (cause instanceof ClientError && cause.reason === "Transport")
    return new Error(`Could not reach server at ${endpoint.url}: ${errorMessage(cause.cause ?? cause)}`, { cause });
  return new Error(
    `Server at ${endpoint.url} did not provide a compatible V2 health response: ${errorMessage(cause)}`,
    { cause }
  );
}

export { resolve, shutdownPersistentPty };
