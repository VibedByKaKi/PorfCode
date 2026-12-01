import * as McpStdio from "./stdio.mjs";
import { f as serializeMessage, d as deserializeMessage } from '../../../../node_modules/.bun/@modelcontextprotocol_client@2.4.0/node_modules/@modelcontextprotocol/client/dist/src-CeKsbNLO.mjs';
import '../../../../node_modules/.bun/@modelcontextprotocol_client@2.4.0/node_modules/@modelcontextprotocol/client/dist/public-CvV4ZHkX.mjs';
import '../../../../node_modules/.bun/@modelcontextprotocol_client@2.4.0/node_modules/@modelcontextprotocol/client/dist/ajvProvider-BIwGVY6G.mjs';
import '../../../util/src/process.mjs';
import '../environment/files.mjs';
import { Service } from '../environment/environment.mjs';
import { resolvePath } from '../file-access.mjs';
import { fnUntraced, scope, runPromiseWith, context, timeoutOption, ignore, gen, ensuring, flatMap, void as void_, fail, forkScoped, sync, logDebug, tapCause, andThen, orElseSucceed, promise } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { bounded, endUnsafe, shutdown, offer } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Queue.mjs';
import { make as make$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/process/ChildProcess.mjs';
import { encodeText, fromQueue, decodeText, tap, runForEach } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { provide } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Scope.mjs';
import { squash } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';
import { await as await_ } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Fiber.mjs';
import { none, match } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { seconds } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';
import { try as try_, isFailure } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Result.mjs';

const CLOSE_GRACE = seconds(2);
const FORCE_KILL_AFTER = seconds(2);
const OUTGOING_CAPACITY = 64;
const MAX_FRAME_BYTES = 16 * 1024 * 1024;
const EXIT_WAIT = seconds(1);
const resolveCwd = (directory, cwd) => cwd ? resolvePath(directory, cwd) : directory;
const make = fnUntraced(function* (options) {
  const environment = yield* Service;
  const scope$1 = yield* scope;
  const runPromise = runPromiseWith(yield* context());
  const outgoing = yield* bounded(OUTGOING_CAPACITY);
  const state = { phase: "ready" };
  let startup;
  let closing;
  let pending = [];
  let pendingBytes = 0;
  const decoder = new TextDecoder();
  let stderr = "";
  const stop = fnUntraced(function* (handle) {
    yield* timeoutOption(handle.exitCode, CLOSE_GRACE).pipe(ignore);
    yield* handle.kill({ killSignal: "SIGTERM", forceKillAfter: FORCE_KILL_AFTER });
  }, ignore());
  const close = () => closing ??= runPromise(
    gen(function* () {
      state.phase = "closed";
      pending = [];
      pendingBytes = 0;
      endUnsafe(outgoing);
      if (startup) yield* promise(() => startup.catch(() => void 0));
      const handle = state.handle;
      if (!handle) return;
      state.handle = void 0;
      yield* stop(handle);
    }).pipe(ensuring(shutdown(outgoing)))
  );
  const transport = {
    get pid() {
      return state.handle?.pid ?? null;
    },
    stderr: null,
    start: () => {
      if (state.phase !== "ready") return Promise.reject(new Error("Stdio transport already started"));
      state.phase = "starting";
      startup = runPromise(
        gen(function* () {
          const handle = yield* environment.spawner.spawn(
            make$1(options.command, [...options.args], {
              cwd: options.cwd,
              env: options.environment,
              extendEnv: true,
              stdin: { stream: encodeText(fromQueue(outgoing)), endOnDone: true },
              stdout: "pipe",
              stderr: "pipe",
              forceKillAfter: FORCE_KILL_AFTER
            })
          );
          state.handle = handle;
          if (state.phase === "closed") {
            state.handle = void 0;
            return yield* stop(handle);
          }
          state.phase = "open";
          yield* startOutput(handle);
        }).pipe(provide(scope$1))
      );
      return startup;
    },
    send: (message) => state.phase !== "open" ? Promise.reject(new Error("Not connected")) : runPromise(
      offer(outgoing, serializeMessage(message)).pipe(
        flatMap((offered) => offered ? void_ : fail(new Error("Not connected")))
      )
    ),
    close
  };
  const deliver = (chunk) => {
    let start = 0;
    let newline = chunk.indexOf(10);
    while (newline !== -1 && state.phase !== "closed") {
      const line = chunk.subarray(start, newline);
      const size = pendingBytes + line.length;
      if (size > MAX_FRAME_BYTES) return oversized();
      receive(pending.length === 0 ? line : Buffer.concat([...pending, line], size));
      pending = [];
      pendingBytes = 0;
      start = newline + 1;
      newline = chunk.indexOf(10, start);
    }
    if (start === chunk.length || state.phase === "closed") return;
    pendingBytes += chunk.length - start;
    if (pendingBytes > MAX_FRAME_BYTES) return oversized();
    pending.push(start === 0 ? chunk : chunk.subarray(start));
  };
  const receive = (line) => {
    const text = decoder.decode(line.at(-1) === 13 ? line.subarray(0, -1) : line);
    if (text.trim() === "") return;
    const message = try_({
      try: () => deserializeMessage(text),
      catch: (cause) => new Error(`Invalid MCP stdio message from ${options.server}: ${cause}`, { cause })
    });
    if (isFailure(message)) return transport.onerror?.(message.failure);
    transport.onmessage?.(message.success);
  };
  const oversized = () => {
    transport.onerror?.(
      new Error(`MCP server ${options.server} wrote more than 16 MiB to stdout without a message boundary`)
    );
    void close();
  };
  const startOutput = (handle) => gen(function* () {
    const drain = yield* forkScoped(
      handle.stderr.pipe(
        decodeText(),
        tap((output) => sync(() => stderr = (stderr + output).slice(-1e3))),
        runForEach(
          (output) => output.trim() === "" ? void_ : logDebug("mcp server stderr", { server: options.server, output })
        ),
        ignore
      )
    );
    yield* forkScoped(
      runForEach(handle.stdout, (chunk) => sync(() => deliver(chunk))).pipe(
        tapCause(
          (cause) => sync(() => {
            const error = squash(cause);
            transport.onerror?.(error instanceof Error ? error : new Error(String(error)));
          })
        ),
        ignore,
        // stdout ending means the server is gone.
        ensuring(
          gen(function* () {
            const unexpected = state.phase !== "closed";
            if (unexpected) {
              const code = yield* await_(drain).pipe(
                andThen(handle.exitCode),
                timeoutOption(EXIT_WAIT),
                orElseSucceed(() => none())
              );
              const exited = match(code, {
                onNone: () => "MCP server process exited",
                onSome: (code2) => `MCP server process exited with code ${code2}`
              });
              const output = stderr.trim();
              transport.onerror?.(new Error(output ? `${exited}: ${output}` : exited));
              yield* promise(close);
            }
            transport.onclose?.();
          })
        )
      )
    );
  });
  return transport;
});

export { stdio as McpStdio, make, resolveCwd };
