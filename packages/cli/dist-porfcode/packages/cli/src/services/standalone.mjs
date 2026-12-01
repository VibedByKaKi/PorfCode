import * as Standalone from "./standalone.mjs";
import { node } from '../../../util/src/cross-spawn-spawner.mjs';
import { compile } from '../../../util/src/effect/layer-node.mjs';
import { randomBytes } from 'node:crypto';
import { selfCommand } from '../util/process.mjs';
import { fn, ensuring, forkScoped, tryPromise, provide } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { ChildProcessSpawner } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/process/ChildProcessSpawner.mjs';
import { make, succeed, fail, await as _await } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Deferred.mjs';
import { decodeText, splitLines, runForEach } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { make as make$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/process/ChildProcess.mjs';
import { decodeUnknownPromise, fromJsonString, Struct, String } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Ready = Struct({ url: String });
const decodeReady = decodeUnknownPromise(fromJsonString(Ready));
const startupDirectory = process.cwd();
function command(password, options) {
  const [executable, ...args] = options.command ?? [...selfCommand(), "serve"];
  if (!executable) throw new Error("Failed to resolve standalone server command");
  return make$1(executable, [...args, "--stdio", "--port", "0"], {
    cwd: startupDirectory,
    // Explicit entry wins over anything inherited, so a user-exported
    // OPENCODE_PASSWORD cannot shadow the child's lease credential.
    env: { OPENCODE_PASSWORD: password },
    extendEnv: true,
    // The server treats EOF on this pipe as the end of its ownership lease.
    // The OS closes it even when the TUI is killed before Effect finalizers run.
    stdin: "pipe",
    stderr: process.env.OPENCODE_PRINT_LOGS === "1" ? "inherit" : "ignore",
    killSignal: "SIGTERM",
    forceKillAfter: "3 seconds"
  });
}
const makeEndpoint = fn("cli.standalone.endpoint")(
  function* (options) {
    const password = randomBytes(32).toString("base64url");
    const spawner = yield* ChildProcessSpawner;
    const proc = yield* spawner.spawn(command(password, options));
    const readyLine = yield* make();
    yield* proc.stdout.pipe(
      decodeText(),
      splitLines,
      runForEach((line) => succeed(readyLine, line)),
      ensuring(fail(readyLine, new Error("Standalone server exited before reporting readiness"))),
      forkScoped
    );
    const output = yield* _await(readyLine);
    const ready = yield* tryPromise(() => decodeReady(output));
    return {
      url: ready.url,
      auth: { type: "basic", username: "opencode", password },
      pid: proc.pid,
      exited: proc.exitCode
    };
  },
  provide(compile(node))
);
function start(options = {}) {
  return makeEndpoint(options);
}

export { start };
