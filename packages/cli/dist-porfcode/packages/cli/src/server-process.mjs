import * as ServerProcess from "./server-process.mjs";
import { Service as Service$1 } from '../../client/src/effect/service.mjs';
import { compile, group } from '../../util/src/effect/layer-node.mjs';
import { node, layerWith, Service } from '../../util/src/global.mjs';
import { OPENCODE_CHANNEL as channel, OPENCODE_VERSION as version, OPENCODE_ARTIFACT as artifact } from './version.mjs';
import { node as node$1 } from '../../util/src/process.mjs';
import { randomBytes, randomUUID } from 'node:crypto';
import { Handoff } from '../../schema/src/persistent-pty.mjs';
import { password } from './env.mjs';
import { describe } from './services/port-owner.mjs';
import { registrationFile, read, defaultPort, processEnv, password as password$1 } from './services/service-config.mjs';
import { installed, retain } from './services/retained-image.mjs';
import { register } from './services/service-registration.mjs';
import { run as run$1 } from './services/remote-tunnel.mjs';
import { handler } from './services/web-ui.mjs';
import { databasePath } from './database-path.mjs';
import { fnUntraced, provide, catch as catch_, logWarning, as, try as try_, scoped, gen, promise, fail, timeoutOption, sleep, catchIf, void as void_, forkScoped, never, annotateLogs, callback, sync } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { layer } from '../../../node_modules/.bun/@effect_platform-node@4.1.0_cdfe17b7ee0d326d/node_modules/@effect/platform-node/dist/NodeServices.mjs';
import { decodeUnknownEffect, fromJsonString } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { value } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Redacted.mjs';
import { isSome } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { isInetAddress, formatIp, formatInet } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/net/NetAddress.mjs';
import { formatAddress } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpServer.mjs';

const run = fnUntraced(function* (options) {
  return yield* processEffect(options).pipe(
    provide(
      compile(group([node, node$1]), {
        replacements: [
          node.replace(
            layerWith(process.env.OPENCODE_CONFIG_DIR ? { config: process.env.OPENCODE_CONFIG_DIR } : {})
          )
        ]
      })
    ),
    provide(layer)
  );
});
const processEffect = fnUntraced(function* (options) {
  const inherited = process.env.OPENCODE_PTY_HANDOFF;
  delete process.env.OPENCODE_PTY_HANDOFF;
  const handoff = inherited === void 0 ? void 0 : yield* decodeUnknownEffect(fromJsonString(Handoff))(inherited).pipe(
    catch_(
      () => logWarning("Ignoring invalid PTY restart handoff; persistent terminals will start fresh").pipe(
        as(void 0)
      )
    )
  );
  const global$1 = yield* Service;
  if (options.mode === "service")
    yield* try_(() => process.chdir(global$1.home)).pipe(
      catch_((cause) => logWarning("failed to change service directory to home", { cause }))
    );
  return yield* scoped(
    gen(function* () {
      const foreground = options.mode === "default";
      const registrationFile$1 = options.mode === "service" ? yield* registrationFile() : void 0;
      const config = options.mode === "service" ? yield* read() : {};
      const hostname = options.hostname ?? config.hostname ?? "127.0.0.1";
      const port = options.port ?? config.port ?? (options.mode === "service" ? defaultPort() : void 0);
      const findIncumbent = registrationFile$1 !== void 0 && port !== void 0 ? Service$1.incumbent({ file: registrationFile$1, url: serviceURL(hostname, port) }) : void 0;
      if (findIncumbent !== void 0 && (yield* findIncumbent) !== void 0) return;
      Object.assign(process.env, processEnv(config.env));
      if (options.mode === "service" && process.platform === "win32" && installed(global$1.home))
        yield* retain(global$1.cache, "service");
      const { start } = yield* promise(() => import('../../server/src/process.mjs'));
      const environmentPassword = yield* password;
      if (options.mode === "stdio") {
        delete process.env.OPENCODE_PASSWORD;
        delete process.env.OPENCODE_SERVER_PASSWORD;
      }
      const password$2 = options.mode === "service" ? config.password || randomBytes(32).toString("base64url") : environmentPassword ? value(environmentPassword) : randomBytes(32).toString("base64url");
      if (!password$2) return yield* fail(new Error("Missing server password"));
      const instanceID = randomUUID();
      const transform = yield* handler();
      const remote = { urls: [] };
      const launch = start(
        {
          app: {
            name: process.env.OPENCODE_CLIENT ?? artifact,
            version: version,
            channel: channel
          },
          hostname,
          port,
          cors: options.cors ?? config.cors,
          password: password$2,
          pty: { handoff },
          simulation: truthy(process.env.OPENCODE_SIMULATE),
          database: {
            path: databasePath(global$1.data)
          },
          models: {
            url: process.env.OPENCODE_MODELS_URL,
            file: process.env.OPENCODE_MODELS_PATH,
            fetch: !truthy(process.env.OPENCODE_DISABLE_MODELS_FETCH)
          },
          config: {
            directory: process.env.OPENCODE_CONFIG_DIR,
            project: !truthy(
              process.env.OPENCODE_CONFIG_PROJECT_DISABLE ?? process.env.OPENCODE_DISABLE_PROJECT_CONFIG
            ),
            // Config reads .claude only for skills; CLAUDE.md is gated under instructions.
            claude: !(truthy(process.env.OPENCODE_DISABLE_CLAUDE_CODE) || truthy(process.env.OPENCODE_DISABLE_CLAUDE_CODE_SKILLS)),
            file: process.env.OPENCODE_CONFIG,
            content: process.env.OPENCODE_CONFIG_CONTENT
          },
          instructions: {
            claude: !(truthy(process.env.OPENCODE_DISABLE_CLAUDE_CODE) || truthy(process.env.OPENCODE_DISABLE_CLAUDE_CODE_PROMPT))
          },
          windows: {
            gitbash: process.env.OPENCODE_GIT_BASH_PATH
          },
          fs: {
            filewatcher: !truthy(process.env.OPENCODE_FILEWATCHER_DISABLE ?? process.env.OPENCODE_DISABLE_FILEWATCHER),
            fff: process.env.OPENCODE_DISABLE_FFF === void 0 ? process.platform !== "win32" : !truthy(process.env.OPENCODE_DISABLE_FFF)
          }
        },
        registrationFile$1 === void 0 ? void 0 : {
          onListen: (address, shutdown) => gen(function* () {
            if (!config.password) yield* password$1(password$2);
            return yield* register({
              address,
              password: password$2,
              id: instanceID,
              file: registrationFile$1,
              shutdown
            });
          })
        },
        transform,
        () => remote.urls
      );
      const server = yield* launch.pipe(
        catch_((error) => {
          if (findIncumbent === void 0 || !addressInUse(error)) return fail(error);
          return gen(function* () {
            const deadline = Date.now() + 15e3;
            while (Date.now() < deadline) {
              const found = yield* findIncumbent.pipe(timeoutOption(deadline - Date.now()));
              if (isSome(found) && found.value !== void 0) return;
              yield* sleep("100 millis");
              if (Date.now() >= deadline) break;
              const server2 = yield* launch.pipe(catchIf(addressInUse, () => void_));
              if (server2 !== void 0) return server2;
            }
            const owner = port === void 0 ? void 0 : yield* describe(port, hostname);
            return yield* fail(
              new Error(
                `Managed service port ${port} on ${hostname} is already in use by ${owner ?? "another process"}. Configure another port with \`opencode service set port <port>\` and start the service again.`,
                { cause: error }
              )
            );
          });
        })
      );
      if (server === void 0) return;
      if (registrationFile$1 !== void 0 && config.remote !== void 0 && isInetAddress(server.address)) {
        const bound = formatIp(server.address.address);
        const target = bound === "0.0.0.0" || bound === "::" ? `127.0.0.1:${server.address.port}` : formatInet(server.address);
        yield* forkScoped(
          run$1({
            route: config.remote.route,
            target,
            onURL: (url2) => {
              remote.urls = url2 === void 0 ? [] : [url2];
            }
          })
        );
      }
      const url = formatAddress(server.address);
      console.log(options.mode === "stdio" ? JSON.stringify({ url }) : `server listening on ${url}`);
      if (foreground && !environmentPassword) console.log(`server password ${password$2}`);
      return yield* options.mode === "service" ? server.shutdown : options.mode === "stdio" ? waitForStdinClose() : never;
    }).pipe(annotateLogs({ role: "server" }))
  );
});
function serviceURL(hostname, port) {
  return `http://${hostname.includes(":") ? `[${hostname}]` : hostname}:${port}`;
}
function truthy(value) {
  return value === "1" || value?.toLowerCase() === "true";
}
function addressInUse(error) {
  if (typeof error !== "object" || error === null) return false;
  if ("code" in error && error.code === "EADDRINUSE") return true;
  return "cause" in error && addressInUse(error.cause);
}
function waitForStdinClose() {
  return callback((resume) => {
    const close = () => resume(void_);
    process.stdin.once("end", close);
    process.stdin.once("close", close);
    process.stdin.resume();
    if (process.stdin.readableEnded || process.stdin.destroyed) close();
    return sync(() => {
      process.stdin.off("end", close);
      process.stdin.off("close", close);
      process.stdin.pause();
    });
  });
}

export { run };
