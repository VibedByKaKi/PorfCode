import * as CrossSpawnSpawner from "./cross-spawn-spawner.mjs";
import { isArrayNonEmpty } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Array.mjs';
import { makeHandle, ExitCode, ProcessId, make as make$2, ChildProcessSpawner } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/process/ChildProcessSpawner.mjs';
import * as childProcess from 'node:child_process';
import { PassThrough } from 'node:stream';
import launch from '../../../_virtual/index5.mjs';
import { makeGlobalNode } from './effect/app-node.mjs';
import { filesystem, path } from './effect/app-node-platform.mjs';
import { track } from './teardown.mjs';
import { fromWritable } from '../../../node_modules/.bun/@effect_platform-node-shared@4.1.0_2155bb14b3e64f80/node_modules/@effect/platform-node-shared/dist/NodeSink.mjs';
import { fromReadable } from '../../../node_modules/.bun/@effect_platform-node-shared@4.1.0_2155bb14b3e64f80/node_modules/@effect/platform-node-shared/dist/NodeStream.mjs';
import { gen, fnUntraced, forkScoped, logDebug, timeoutOption, map, fail, acquireRelease, ignore, ensuring, raceFirst, andThen, flatMap, succeed as succeed$1, suspend as suspend$1, as, orElseSucceed, callback, sync, void as void_, try as try_, timeoutOrElse, catch as catch_, asVoid } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { FileSystem } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/FileSystem.mjs';
import { Path } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Path.mjs';
import { isUndefined, isNull, isNotNull, isNotUndefined } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Predicate.mjs';
import { empty, run, suspend, transduce, unwrap as unwrap$1, isStream, merge, fail as fail$1, interruptWhen, ensuring as ensuring$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { drain, isSink } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Sink.mjs';
import { make, await as _await, succeed, isDone, doneUnsafe, makeUnsafe } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Deferred.mjs';
import { make as make$1, parseFdName, fdName } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/process/ChildProcess.mjs';
import { badArgument, systemError } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/PlatformError.mjs';
import { isRedacted, value } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Redacted.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { succeed as succeed$2 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Exit.mjs';

const RELEASE_FORCE_KILL_AFTER = "3 seconds";
const groups = /* @__PURE__ */ new Set();
let hooked = false;
const killGroups = () => groups.forEach((pid) => {
  try {
    globalThis.process.kill(-pid, "SIGKILL");
  } catch {
  }
});
const unwrap = (value$1) => isRedacted(value$1) ? value(value$1) : value$1;
const findNulCharacter = (command) => {
  if (command.command.includes("\0")) return "The command contains a NUL character";
  const index = command.args.findIndex((arg) => unwrap(arg).includes("\0"));
  if (index !== -1) return `Argument ${index + 1} contains a NUL character`;
  for (const [name, value] of Object.entries(command.options.env ?? {})) {
    if (value !== void 0 && unwrap(value).includes("\0")) {
      return `The environment variable ${name} contains a NUL character`;
    }
  }
  return void 0;
};
const handleInputErrors = (writable) => {
  const onError = () => {
  };
  writable.on("error", onError);
  writable.once("close", () => writable.off("error", onError));
};
const toError = (err) => err instanceof globalThis.Error ? err : new globalThis.Error(String(err));
const toTag = (err) => {
  switch (err.code) {
    case "ENOENT":
      return "NotFound";
    case "EACCES":
      return "PermissionDenied";
    case "EEXIST":
      return "AlreadyExists";
    case "EISDIR":
      return "BadResource";
    case "ENOTDIR":
      return "BadResource";
    case "EBUSY":
      return "Busy";
    case "ELOOP":
      return "BadResource";
    default:
      return "Unknown";
  }
};
const flatten = (command) => {
  const commands = [];
  const opts = [];
  const walk = (cmd) => {
    switch (cmd._tag) {
      case "StandardCommand":
        commands.push(cmd);
        return;
      case "PipedCommand":
        walk(cmd.left);
        opts.push(cmd.options);
        walk(cmd.right);
        return;
    }
  };
  walk(command);
  if (!isArrayNonEmpty(commands)) throw new Error("flatten produced empty commands array");
  return {
    commands,
    opts
  };
};
const toPlatformError = (method, err, command) => {
  const cmd = flatten(command).commands.map((x) => `${x.command} ${x.args.join(" ")}`).join(" | ");
  return systemError({
    _tag: toTag(err),
    module: "ChildProcess",
    method,
    pathOrDescriptor: cmd,
    syscall: err.syscall,
    cause: err
  });
};
class KilledBySignal extends Error {
  signal;
  constructor(signal) {
    super(`Process interrupted due to receipt of signal: '${signal}'`);
    this.signal = signal;
  }
}
const makeCrossSpawnSpawner = gen(function* () {
  const fs = yield* FileSystem;
  const path2 = yield* Path;
  const cwd = fnUntraced(function* (opts) {
    if (isUndefined(opts.cwd)) return void 0;
    yield* fs.access(opts.cwd);
    return path2.resolve(opts.cwd);
  });
  const env = (opts) => {
    if (opts.env === void 0) return opts.extendEnv ? globalThis.process.env : void 0;
    const result = opts.extendEnv ? { ...globalThis.process.env } : {};
    for (const [key, value] of Object.entries(opts.env)) {
      if (value === void 0) delete result[key];
      else result[key] = unwrap(value);
    }
    return result;
  };
  const input = (x) => isStream(x) ? "pipe" : x;
  const output = (x) => isSink(x) ? "pipe" : x;
  const stdin = (opts) => {
    const cfg = { stream: "pipe", encoding: "utf-8", endOnDone: true };
    if (isUndefined(opts.stdin)) return cfg;
    if (typeof opts.stdin === "string") return { ...cfg, stream: opts.stdin };
    if (isStream(opts.stdin)) return { ...cfg, stream: opts.stdin };
    return {
      stream: opts.stdin.stream,
      encoding: opts.stdin.encoding ?? cfg.encoding,
      endOnDone: opts.stdin.endOnDone ?? cfg.endOnDone
    };
  };
  const stdio = (opts, key) => {
    const cfg = opts[key];
    if (isUndefined(cfg)) return { stream: "pipe" };
    if (typeof cfg === "string") return { stream: cfg };
    if (isSink(cfg)) return { stream: cfg };
    return { stream: cfg.stream };
  };
  const fds = (opts) => {
    if (isUndefined(opts.additionalFds)) return [];
    return Object.entries(opts.additionalFds).flatMap(([name, config]) => {
      const fd = parseFdName(name);
      return isUndefined(fd) ? [] : [{ fd, config }];
    }).toSorted((a, b) => a.fd - b.fd);
  };
  const stdios = (sin, sout, serr, extra) => {
    const pipe = (x) => process.platform === "win32" && x === "pipe" ? "overlapped" : x;
    const arr = [
      pipe(input(sin.stream)),
      pipe(output(sout.stream)),
      pipe(output(serr.stream))
    ];
    if (extra.length === 0) return arr;
    const max = extra.reduce((acc, x) => Math.max(acc, x.fd), 2);
    for (let i = 3; i <= max; i++) arr[i] = "ignore";
    for (const x of extra) arr[x.fd] = pipe("pipe");
    return arr;
  };
  const setupFds = fnUntraced(function* (command, proc, extra) {
    if (extra.length === 0) {
      return {
        getInputFd: () => drain,
        getOutputFd: () => empty
      };
    }
    const ins = /* @__PURE__ */ new Map();
    const outs = /* @__PURE__ */ new Map();
    const setupInput = fnUntraced(function* (fd, node2, source2) {
      let sink = drain;
      if (node2 && "write" in node2) {
        handleInputErrors(node2);
        sink = fromWritable({
          evaluate: () => node2,
          onError: (err) => toPlatformError(`fromWritable(fd${fd})`, toError(err), command),
          endOnDone: true
        });
      }
      if (source2) yield* forkScoped(run(source2, sink));
      ins.set(fd, sink);
    });
    const setupOutput2 = (fd, node2, sink) => {
      let stream = empty;
      if (node2 && "read" in node2) {
        const tap = new PassThrough();
        let error = void 0;
        tap.on("error", (cause) => {
          error ??= cause;
        });
        node2.on("error", (err) => tap.destroy(toError(err)));
        node2.pipe(tap);
        const onError = (err) => toPlatformError(`fromReadable(fd${fd})`, toError(err), command);
        stream = suspend(
          () => error === void 0 ? fromReadable({ evaluate: () => tap, onError }) : fail$1(onError(error))
        );
      }
      if (sink) stream = transduce(stream, sink);
      outs.set(fd, stream);
    };
    for (const x of extra) {
      const node2 = proc.stdio[x.fd];
      switch (x.config.type) {
        case "input":
          yield* setupInput(x.fd, node2, x.config.stream);
          break;
        case "output":
          setupOutput2(x.fd, node2, x.config.sink);
          break;
        case "duplex":
          if (node2 && "allowHalfOpen" in node2) node2.allowHalfOpen = true;
          setupOutput2(x.fd, node2, x.config.sink);
          yield* setupInput(x.fd, node2, x.config.stream);
          break;
      }
    }
    return {
      getInputFd: (fd) => ins.get(fd) ?? drain,
      getOutputFd: (fd) => outs.get(fd) ?? empty
    };
  });
  const setupStdin = (command, proc, cfg) => suspend$1(() => {
    let sink = drain;
    if (isNotNull(proc.stdin)) {
      handleInputErrors(proc.stdin);
      sink = fromWritable({
        evaluate: () => proc.stdin,
        onError: (err) => toPlatformError("fromWritable(stdin)", toError(err), command),
        endOnDone: cfg.endOnDone,
        encoding: cfg.encoding
      });
    }
    if (isStream(cfg.stream)) return as(forkScoped(run(cfg.stream, sink)), sink);
    return succeed$1(sink);
  });
  const setupOutput = (command, proc, out, err, stopOutput) => {
    const capture = (readable, name) => {
      if (!readable) return empty;
      const buffer = new PassThrough();
      readable.on("error", (cause) => buffer.destroy(toError(cause)));
      readable.pipe(buffer);
      return fromReadable({
        evaluate: () => buffer,
        onError: (cause) => toPlatformError(`fromReadable(${name})`, toError(cause), command)
      }).pipe(
        interruptWhen(_await(stopOutput)),
        ensuring$1(
          gen(function* () {
            if (yield* isDone(stopOutput)) return;
            readable.destroy();
          })
        )
      );
    };
    let stdout = capture(proc.stdout, "stdout");
    let stderr = capture(proc.stderr, "stderr");
    if (isSink(out.stream)) stdout = transduce(stdout, out.stream);
    if (isSink(err.stream)) stderr = transduce(stderr, err.stream);
    return { stdout, stderr, all: merge(stdout, stderr) };
  };
  const executable = (file) => {
    if (globalThis.process.platform !== "win32" || !path2.isAbsolute(file)) return succeed$1(file);
    return fs.readLink(file).pipe(
      map((target) => path2.resolve(path2.dirname(file), target)),
      orElseSucceed(() => file)
    );
  };
  const launchProcess = (command, file, opts) => callback((resume) => {
    const closed = makeUnsafe();
    const exited = makeUnsafe();
    const proc = launch(file, command.args.map(unwrap), opts);
    let settle = () => {
    };
    let end = false;
    let exit;
    proc.on("error", (err) => {
      if (command.args.some(isRedacted)) {
        Object.assign(err, {
          spawnargs: [command.command, ...command.args.map((arg) => isRedacted(arg) ? "<redacted>" : arg)]
        });
      }
      resume(fail(toPlatformError("spawn", err, command)));
    });
    proc.on("exit", (...args) => {
      groups.delete(proc.pid);
      exit = args;
      doneUnsafe(exited, succeed$2(args));
    });
    proc.on("close", (...args) => {
      if (end) return;
      end = true;
      settle();
      doneUnsafe(exited, succeed$2(exit ?? args));
      doneUnsafe(closed, succeed$2(exit ?? args));
    });
    proc.on("spawn", () => {
      if (opts.detached && globalThis.process.platform !== "win32") {
        if (!hooked) globalThis.process.once("exit", killGroups);
        hooked = true;
        groups.add(proc.pid);
      }
      settle = track(
        `child ${proc.pid} running: ${[command.command, ...command.args].join(" ").slice(0, 200)}`
      );
      resume(succeed$1([proc, closed, exited, () => settle()]));
    });
    return sync(() => {
      proc.kill("SIGTERM");
    });
  });
  const spawn = fnUntraced(function* (command, opts) {
    yield* logDebug("spawning process", { command: command.command, args: command.args, cwd: opts.cwd });
    const [proc, closed, exited, settle] = yield* launchProcess(command, yield* executable(command.command), opts);
    const stopOutput = yield* make();
    yield* forkScoped(
      gen(function* () {
        yield* _await(exited);
        if ((yield* timeoutOption(_await(closed), "1 second"))._tag === "Some") return;
        yield* succeed(stopOutput, void 0);
        discard(proc.stdout);
        discard(proc.stderr);
      })
    );
    return [proc, closed, exited, stopOutput, settle];
  });
  const discard = (readable) => {
    if (!readable || readable.destroyed) return;
    readable.unpipe();
    const drain = () => {
      while (readable.read() !== null) {
      }
    };
    readable.on("readable", drain);
    readable.once("error", () => {
    });
    readable.once("close", () => readable.off("readable", drain));
    drain();
  };
  const killGroup = (command, proc, signal) => {
    if (globalThis.process.platform === "win32") {
      return callback((resume) => {
        childProcess.exec(`taskkill /pid ${proc.pid} /T /F`, { windowsHide: true }, (err) => {
          if (err) return resume(fail(toPlatformError("kill", toError(err), command)));
          resume(void_);
        });
      });
    }
    return try_({
      try: () => {
        globalThis.process.kill(-proc.pid, signal);
      },
      catch: (err) => toPlatformError("kill", toError(err), command)
    });
  };
  const killOne = (command, proc, signal) => suspend$1(() => {
    if (proc.kill(signal)) return void_;
    return fail(toPlatformError("kill", new Error("Failed to kill child process"), command));
  });
  const stop = (command, proc, closed, stopOutput, opts) => {
    const terminate = (signal) => catch_(killGroup(command, proc, signal), () => killOne(command, proc, signal)).pipe(
      andThen(
        signal === "SIGKILL" ? raceFirst(_await(closed), _await(stopOutput)) : _await(closed)
      ),
      asVoid
    );
    const attempt = terminate(opts?.killSignal ?? "SIGTERM");
    if (opts?.forceKillAfter === void 0) return attempt;
    return timeoutOrElse(attempt, {
      duration: opts.forceKillAfter,
      orElse: () => terminate("SIGKILL")
    });
  };
  const source = (handle, from) => {
    const opt = from ?? "stdout";
    switch (opt) {
      case "stdout":
        return handle.stdout;
      case "stderr":
        return handle.stderr;
      case "all":
        return handle.all;
      default: {
        const fd = parseFdName(opt);
        return isNotUndefined(fd) ? handle.getOutputFd(fd) : handle.stdout;
      }
    }
  };
  const spawnCommand = fnUntraced(
    function* (command) {
      switch (command._tag) {
        case "StandardCommand": {
          const nul = findNulCharacter(command);
          if (nul !== void 0) {
            return yield* fail(
              badArgument({ module: "ChildProcess", method: "spawn", description: nul })
            );
          }
          const sin = stdin(command.options);
          const sout = stdio(command.options, "stdout");
          const serr = stdio(command.options, "stderr");
          const extra = fds(command.options);
          const dir = yield* cwd(command.options);
          const [proc, closed, exited, stopOutput] = yield* acquireRelease(
            spawn(command, {
              cwd: dir,
              env: env(command.options),
              stdio: stdios(sin, sout, serr, extra),
              detached: command.options.detached ?? process.platform !== "win32",
              shell: command.options.shell,
              windowsHide: process.platform === "win32"
            }),
            fnUntraced(
              function* ([proc2, closed2, exited2, stopOutput2]) {
                const done = (yield* isDone(closed2)) || (yield* isDone(stopOutput2));
                if (done) {
                  const [code] = yield* _await(exited2);
                  if (process.platform === "win32") return;
                  if (code === 0 || isNull(code)) return;
                  if (command.options.forceKillAfter === void 0) {
                    return yield* ignore(killGroup(command, proc2, command.options.killSignal ?? "SIGTERM"));
                  }
                }
                yield* ignore(
                  stop(command, proc2, closed2, stopOutput2, {
                    killSignal: command.options.killSignal,
                    forceKillAfter: command.options.forceKillAfter ?? RELEASE_FORCE_KILL_AFTER
                  })
                );
              },
              (effect, [proc2, , , stopOutput2, settle]) => effect.pipe(
                ensuring(
                  gen(function* () {
                    settle();
                    yield* succeed(stopOutput2, void 0);
                    proc2.stdout?.destroy();
                    proc2.stderr?.destroy();
                  })
                )
              )
            )
          );
          const completion = raceFirst(
            _await(closed),
            _await(stopOutput).pipe(andThen(_await(exited)))
          );
          const fd = yield* setupFds(command, proc, extra);
          const out = setupOutput(command, proc, sout, serr, stopOutput);
          let ref = true;
          return makeHandle({
            pid: ProcessId(proc.pid),
            stdin: yield* setupStdin(command, proc, sin),
            stdout: out.stdout,
            stderr: out.stderr,
            all: out.all,
            getInputFd: fd.getInputFd,
            getOutputFd: fd.getOutputFd,
            isRunning: gen(function* () {
              return !(yield* isDone(closed)) && !(yield* isDone(stopOutput));
            }),
            exitCode: flatMap(completion, ([code, signal]) => {
              if (isNotNull(code)) return succeed$1(ExitCode(code));
              return fail(toPlatformError("exitCode", new KilledBySignal(signal), command));
            }),
            kill: (opts) => stop(command, proc, closed, stopOutput, opts),
            unref: sync(() => {
              if (ref) {
                proc.unref();
                ref = false;
              }
              return sync(() => {
                if (!ref) {
                  proc.ref();
                  ref = true;
                }
              });
            })
          });
        }
        case "PipedCommand": {
          const flat = flatten(command);
          const [head, ...tail] = flat.commands;
          let handle = spawnCommand(head);
          for (let i = 0; i < tail.length; i++) {
            const next = tail[i];
            const opts = flat.opts[i] ?? {};
            const sin = stdin(next.options);
            const stream = unwrap$1(map(handle, (x) => source(x, opts.from)));
            const to = opts.to ?? "stdin";
            if (to === "stdin") {
              handle = spawnCommand(
                make$1(next.command, next.args, {
                  ...next.options,
                  stdin: { ...sin, stream }
                })
              );
              continue;
            }
            const fd = parseFdName(to);
            if (isUndefined(fd)) {
              handle = spawnCommand(
                make$1(next.command, next.args, {
                  ...next.options,
                  stdin: { ...sin, stream }
                })
              );
              continue;
            }
            const name = fdName(fd);
            const existing = next.options.additionalFds?.[name];
            handle = spawnCommand(
              make$1(next.command, next.args, {
                ...next.options,
                additionalFds: {
                  ...next.options.additionalFds,
                  [name]: existing?.type === "duplex" ? { ...existing, stream } : { type: "input", stream }
                }
              })
            );
          }
          return yield* handle;
        }
      }
    }
  );
  return make$2(spawnCommand);
});
const layer = effect(
  ChildProcessSpawner,
  makeCrossSpawnSpawner
);
const node = makeGlobalNode({ service: ChildProcessSpawner, layer, deps: [filesystem, path] });

export { KilledBySignal, RELEASE_FORCE_KILL_AFTER, node };
