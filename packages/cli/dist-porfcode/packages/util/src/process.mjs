import * as AppProcess from "./process.mjs";
import { ChildProcessSpawner } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/process/ChildProcessSpawner.mjs';
import { node as node$1 } from './cross-spawn-spawner.mjs';
import { makeGlobalNode } from './effect/app-node.mjs';
import { TaggedError, String as String$1, optional, Defect, Number } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { Service as Service$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fn, scoped, all, timeoutOrElse, fail, raceFirst, mapError, map, forkScoped, callback, sync, succeed } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { make } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/process/ChildProcess.mjs';
import { unwrap, broadcastN, merge, decodeText, splitLines, filter, fail as fail$1, empty, concat, mapError as mapError$1, interruptWhen, make as make$1, runFold } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { join } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Fiber.mjs';

class AppProcessError extends TaggedError()("AppProcessError", {
  command: String$1,
  exitCode: optional(Number),
  stderr: optional(String$1),
  cause: optional(Defect())
}) {
  get message() {
    const detail = this.stderr?.trim() || (this.cause instanceof Error ? this.cause.message : this.cause && String(this.cause));
    const status = this.exitCode === void 0 ? "" : ` (exit ${this.exitCode})`;
    return `Command failed${status}: ${this.command}${detail ? `: ${detail}` : ""}`;
  }
}
class Service extends Service$1()("@opencode/AppProcess") {
}
const requireSuccess = (result) => result.exitCode === 0 ? succeed(result) : fail(
  new AppProcessError({
    command: result.command,
    exitCode: result.exitCode,
    stderr: result.stderr.toString("utf8")
  })
);
const requireExitIn = (codes) => (result) => codes.includes(result.exitCode) ? succeed(result) : fail(
  new AppProcessError({
    command: result.command,
    exitCode: result.exitCode,
    stderr: result.stderr.toString("utf8")
  })
);
const describeCommand = (command) => {
  if (command._tag === "StandardCommand") {
    return command.args.length ? `${command.command} ${command.args.join(" ")}` : command.command;
  }
  return `${describeCommand(command.left)} | ${describeCommand(command.right)}`;
};
const wrapError = (description, cause) => cause instanceof AppProcessError ? cause : new AppProcessError({ command: description, cause });
const abortError = (signal) => {
  const reason = signal.reason;
  if (reason instanceof Error) return reason;
  const err = new Error("Aborted");
  err.name = "AbortError";
  return err;
};
const waitForAbort = (signal) => callback((resume) => {
  if (signal.aborted) {
    resume(fail(abortError(signal)));
    return;
  }
  const onabort = () => resume(fail(abortError(signal)));
  signal.addEventListener("abort", onabort, { once: true });
  return sync(() => signal.removeEventListener("abort", onabort));
});
const normalizeStdin = (input) => typeof input === "string" ? make$1(new TextEncoder().encode(input)) : input instanceof Uint8Array ? make$1(input) : input;
const collectStream = (stream, maxOutputBytes) => runFold(
  stream,
  () => ({ chunks: [], bytes: 0, truncated: false }),
  (acc, chunk) => {
    if (maxOutputBytes === void 0) {
      acc.chunks.push(chunk);
      acc.bytes += chunk.length;
      return acc;
    }
    const remaining = maxOutputBytes - acc.bytes;
    if (remaining > 0) acc.chunks.push(remaining >= chunk.length ? chunk : chunk.slice(0, remaining));
    acc.bytes += chunk.length;
    acc.truncated = acc.truncated || acc.bytes > maxOutputBytes;
    return acc;
  }
).pipe(map((x) => ({ buffer: Buffer.concat(x.chunks), truncated: x.truncated })));
const layer = effect(
  Service,
  gen(function* () {
    const spawner = yield* ChildProcessSpawner;
    const runCommand = (command, options) => {
      const description = describeCommand(command);
      const collect = scoped(
        gen(function* () {
          const handle = yield* spawner.spawn(command);
          if (options?.combineOutput) {
            const [output, exitCode2] = yield* all(
              [collectStream(handle.all, options.maxOutputBytes), handle.exitCode],
              { concurrency: "unbounded" }
            );
            return {
              command: description,
              exitCode: exitCode2,
              output: output.buffer,
              stdout: Buffer.alloc(0),
              stderr: Buffer.alloc(0),
              outputTruncated: output.truncated,
              stdoutTruncated: false,
              stderrTruncated: false
            };
          }
          const [stdout, stderr, exitCode] = yield* all(
            [
              collectStream(handle.stdout, options?.maxOutputBytes),
              collectStream(handle.stderr, options?.maxErrorBytes),
              handle.exitCode
            ],
            { concurrency: "unbounded" }
          );
          return {
            command: description,
            exitCode,
            stdout: stdout.buffer,
            stderr: stderr.buffer,
            stdoutTruncated: stdout.truncated,
            stderrTruncated: stderr.truncated
          };
        })
      );
      const timed = options?.timeout ? timeoutOrElse(collect, {
        duration: options.timeout,
        orElse: () => fail(new AppProcessError({ command: description, cause: new Error("Timed out") }))
      }) : collect;
      const aborted = options?.signal ? timed.pipe(
        raceFirst(
          waitForAbort(options.signal).pipe(mapError((cause) => wrapError(description, cause)))
        )
      ) : timed;
      return aborted.pipe(mapError((cause) => wrapError(description, cause)));
    };
    const run = fn("AppProcess.run")(function* (command, options) {
      if (options?.stdin === void 0) return yield* runCommand(command, options);
      if (command._tag !== "StandardCommand") {
        return yield* new AppProcessError({
          command: describeCommand(command),
          cause: new Error("stdin option only supports StandardCommand; received PipedCommand")
        });
      }
      const next = make(command.command, command.args, {
        ...command.options,
        stdin: normalizeStdin(options.stdin)
      });
      return yield* runCommand(next, options);
    });
    const runStream = (command, options) => {
      const description = describeCommand(command);
      const okExitCodes = options?.okExitCodes;
      const built = unwrap(
        gen(function* () {
          const handle = yield* spawner.spawn(command);
          const streams = options?.includeStderr === true ? yield* handle.stderr.pipe(
            broadcastN({ n: 2, capacity: 16 }),
            map((copies) => ({
              source: merge(handle.stdout, copies[0]),
              diagnostics: copies[1]
            }))
          ) : { source: handle.stdout, diagnostics: handle.stderr };
          const stderrFiber = yield* forkScoped(
            collectStream(streams.diagnostics, options?.maxErrorBytes).pipe(
              map((x) => x.buffer.toString("utf8"))
            )
          );
          const lines = streams.source.pipe(
            decodeText,
            splitLines,
            filter((line) => line.length > 0)
          );
          const tail = unwrap(
            gen(function* () {
              const code = yield* handle.exitCode;
              if (okExitCodes && okExitCodes.length > 0 && !okExitCodes.includes(code)) {
                const stderr = yield* join(stderrFiber);
                return fail$1(new AppProcessError({ command: description, exitCode: code, stderr }));
              }
              return empty;
            })
          );
          return concat(lines, tail);
        })
      );
      const mapped = built.pipe(mapError$1((cause) => wrapError(description, cause)));
      if (!options?.signal) return mapped;
      const signal = options.signal;
      return mapped.pipe(
        interruptWhen(waitForAbort(signal).pipe(mapError((cause) => wrapError(description, cause))))
      );
    };
    return Service.of({ ...spawner, run, runStream });
  })
);
const node = makeGlobalNode({ service: Service, layer, deps: [node$1] });

export { process as AppProcess, AppProcessError, Service, abortError, collectStream, node, requireExitIn, requireSuccess, waitForAbort };
