import * as Shell from "./shell.mjs";
import path__default from 'path';
import { isUtf8 } from 'node:buffer';
import { produce } from '../../../node_modules/.bun/immer@11.1.4/node_modules/immer/dist/immer.mjs';
import { Event, ID, Metadata } from '../../schema/src/shell.mjs';
import { AppProcessError } from '../../util/src/process.mjs';
import { KilledBySignal } from '../../util/src/cross-spawn-spawner.mjs';
import { makeGlobalNode, makeLocationNode } from '../../util/src/effect/app-node.mjs';
import { FSUtil } from '../../util/src/fs-util.mjs';
import { node as node$2, Service as Service$3 } from '../../util/src/global.mjs';
import { node as node$1, Service as Service$2 } from './bus.mjs';
import { node as node$9, Service as Service$b, latest } from './config.mjs';
import { node as node$a, Service as Service$5 } from './environment/host.mjs';
import './environment/files.mjs';
import { node as node$6, Service as Service$8, workingDirectoryResolver } from './environment/environment.mjs';
import { format } from './environment/path.mjs';
import { cleanup as cleanup$1 } from './file-retention.mjs';
import { node as node$4, Service as Service$6 } from './location.mjs';
import { node as node$3, Service as Service$1 } from './persistent-pty/index.mjs';
import { node as node$7, Service as Service$9 } from './plugin/hooks.mjs';
import { node as node$8, Service as Service$a } from './session/environment.mjs';
import { ID as ID$1 } from '../../schema/src/session.mjs';
import { removeLocalFile, readLocalRange, localFileSize, remoteStoragePath, sweepRemoteOutputDir, OUTPUT_FILE_PATTERN, createCapture } from './shell/capture.mjs';
import './shell/result.mjs';
import { node as node$5, Service as Service$7, args } from './shell/select.mjs';
import { MAX_LINES, MAX_BYTES } from './tool-output.mjs';
import { effect, effectDiscard } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, scope, context, fnUntraced, catch as catch_, logWarning, as, flatMap, ensuring, uninterruptible, logError, asVoid, forkIn, setContext, void as void_, tap, sync, ignore, map, succeed as succeed$1, uninterruptibleMask, sleep, andThen, timeoutOption, exit, repeat, forkScoped, addFinalizer, fn, timeoutOrElse, catchTag, mapError, catchTags, fail as fail$1, orElseSucceed, forEach, scoped, onInterrupt, annotateCurrentSpan } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { await as _await, succeed, makeUnsafe, fail, interrupt as interrupt$1, doneUnsafe } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Deferred.mjs';
import { Service as Service$4 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { Ref } from '../../schema/src/location.mjs';
import { interrupt } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Fiber.mjs';
import { getOrUndefined, isNone } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { TaggedError, decodeUnknownOption, Struct, String as String$1, optional, Literals, Number, optionalKey, is } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { millis, seconds, hours, toMillis, days } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';
import { isSuccess, isFailure, failCause } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Exit.mjs';
import { spaced } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schedule.mjs';
import { makeRuntime } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/FiberSet.mjs';
import { available } from './persistent-pty/binary.node.mjs';
import { make } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/process/ChildProcess.mjs';
import { runForEach } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { makeUnsafe as makeUnsafe$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Latch.mjs';

class NotFoundError extends TaggedError()("Shell.NotFoundError", {
  id: ID
}) {
}
const EXITED_LIMIT = 25;
const RETENTION = days(7);
const DIRECTORY = "shell";
const SPAN_COMMAND_LIMIT = 200;
const STOP_GRACE = seconds(3);
const COUNT_NEWLINES_LIMIT = 16 * 1024 * 1024;
const ToolCall = Struct({
  sessionID: String$1,
  assistantMessageID: String$1,
  callID: String$1
});
const Stored = Struct({
  id: ID,
  command: String$1,
  shell: String$1,
  location: Struct({ directory: String$1, workspaceID: optionalKey(String$1) }),
  metadata: Metadata,
  toolCall: optional(ToolCall),
  timeoutDeadline: optional(Number),
  stopReason: optional(Literals(["timeout", "killed"]))
});
const decodeStored = decodeUnknownOption(Stored);
class Service extends Service$4()("@opencode/Shell") {
}
const cleanup = fn("Shell.cleanup")(function* () {
  const fs = yield* FSUtil.Service;
  const global$1 = yield* Service$3;
  const pty = yield* Service$1;
  const directory = path__default.join(global$1.data, DIRECTORY);
  const projects = yield* fs.readDirectoryEntries(directory).pipe(
    map((entries) => entries.filter((entry) => entry.type === "Directory")),
    orElseSucceed(() => [])
  );
  const files = yield* forEach(
    projects,
    (project) => fs.readDirectoryEntries(path__default.join(directory, project.name)).pipe(
      map(
        (entries) => entries.flatMap(
          (entry) => entry.type === "File" && OUTPUT_FILE_PATTERN.test(entry.name) ? [path__default.join(directory, project.name, entry.name)] : []
        )
      ),
      orElseSucceed(() => [])
    ),
    { concurrency: 8 }
  );
  const processes = new Map(
    (yield* pty.listPipes().pipe(orElseSucceed(() => []))).map((process2) => [process2.outputPath, process2])
  );
  yield* cleanup$1(
    fs,
    files.flat().filter((file) => processes.get(file)?.lifecycle.status !== "running"),
    RETENTION
  );
  const cutoff = Date.now() - toMillis(RETENTION);
  yield* forEach(
    processes.values(),
    (process2) => gen(function* () {
      if (process2.lifecycle.status === "running") return;
      const stale = (process2.exitedAt ?? process2.startedAt) < cutoff;
      if (!stale && (yield* fs.exists(process2.outputPath).pipe(orElseSucceed(() => true)))) return;
      yield* pty.terminatePipe(process2.id).pipe(ignore);
    }),
    { concurrency: 8, discard: true }
  );
});
const cleanupNode = makeGlobalNode({
  name: "shell-output-cleanup",
  layer: effectDiscard(
    gen(function* () {
      const host = yield* Service$5;
      if (!host.available) return;
      yield* cleanup().pipe(repeat(spaced(hours(1))), forkScoped);
    })
  ),
  deps: [node$a, FSUtil.node, node$2, node$3]
});
class Daemon extends Service$4()("@opencode/Shell/Daemon") {
}
const makeRunPool = (options) => {
  const runs = /* @__PURE__ */ new Map();
  const exitOrder = [];
  const publishOptions = options.persistent ? {
    location: Ref.make({
      directory: options.location.directory,
      workspaceID: options.location.workspaceID
    })
  } : void 0;
  const persisted = (run) => ({
    id: run.info.id,
    command: run.info.command,
    shell: run.info.shell,
    location: {
      directory: options.location.directory,
      ...options.location.workspaceID !== void 0 ? { workspaceID: options.location.workspaceID } : {}
    },
    metadata: run.info.metadata,
    toolCall: run.toolCall,
    timeoutDeadline: run.timeoutDeadline,
    stopReason: run.stopReason
  });
  const store = (run) => run.process.store?.(persisted(run)).pipe(
    catch_(
      (error) => logWarning("failed to update shell command metadata", { id: run.info.id, error: error.message })
    )
  ) ?? void_;
  const remove = fnUntraced(function* (id) {
    const run = runs.get(id);
    const index = exitOrder.indexOf(id);
    if (index !== -1) exitOrder.splice(index, 1);
    if (!run) return;
    runs.delete(id);
    if (run.timeoutFiber) yield* interrupt(run.timeoutFiber);
    if (run.stopping) yield* interrupt(run.stopping);
    if (options.persistent && run.wait) yield* interrupt(run.wait);
    yield* run.process.remove().pipe(ignore);
    yield* run.process.output.removeFile();
    yield* fail(run.done, new NotFoundError({ id }));
    if (run.info.status === "running")
      yield* options.bus.publish(Event.Exited, { id, status: "killed" }, publishOptions);
    yield* options.bus.publish(Event.Deleted, { id }, publishOptions);
  });
  const evict = fnUntraced(function* () {
    while (exitOrder.length > EXITED_LIMIT) {
      const oldest = exitOrder[0];
      if (!oldest) break;
      yield* remove(oldest);
    }
  });
  const finish = fnUntraced(function* (run, outcome) {
    const id = run.info.id;
    if (runs.get(id) !== run) return;
    run.info = produce(run.info, (draft) => {
      draft.status = outcome.status;
      if (outcome.exit !== void 0) draft.exit = outcome.exit;
      if (outcome.signal !== void 0) draft.signal = outcome.signal;
      draft.time.completed = outcome.completed;
    });
    if (run.timeoutFiber) yield* interrupt(run.timeoutFiber);
    run.timeoutFiber = void 0;
    yield* succeed(run.done, run.info);
    yield* options.bus.publish(
      Event.Exited,
      { id, ...outcome.exit !== void 0 ? { exit: outcome.exit } : {}, status: outcome.status },
      publishOptions
    );
    exitOrder.push(id);
    yield* evict();
  });
  const stop = (run, reason) => gen(function* () {
    if (run.stopReason !== void 0 || run.info.status !== "running" || run.process.hasExited?.()) return;
    run.stopReason = reason;
    run.timeoutDeadline = void 0;
    yield* store(run);
    yield* run.process.signal("SIGTERM").pipe(ignore);
    run.stopping = yield* options.fork(
      gen(function* () {
        const ended = yield* _await(run.done).pipe(timeoutOption(STOP_GRACE), exit);
        if (isSuccess(ended) && isNone(ended.value))
          yield* run.process.signal("SIGKILL").pipe(ignore);
      })
    );
  }).pipe(uninterruptible);
  const arm = (run, duration) => options.fork(sleep(millis(duration)).pipe(andThen(stop(run, "timeout")))).pipe(
    tap(
      (fiber) => sync(() => {
        run.timeoutFiber = fiber;
      })
    ),
    asVoid
  );
  const timeout = fnUntraced(function* (run, duration) {
    if (duration === 0) yield* run.process.output.ensureFile();
    if (run.stopReason !== void 0 || run.info.status !== "running" || run.process.hasExited?.()) return;
    if (run.timeoutFiber) yield* interrupt(run.timeoutFiber);
    run.timeoutFiber = void 0;
    run.timeoutDeadline = void 0;
    if (duration > 0) {
      run.timeoutDeadline = Date.now() + duration;
      yield* arm(run, duration);
    }
    yield* store(run);
  });
  const attach = fnUntraced(function* (run, duration) {
    run.wait = yield* options.fork(
      run.process.wait().pipe(
        map((exit) => {
          if (exit.killed !== void 0) run.killed = exit.killed;
          return {
            status: run.stopReason ?? "exited",
            ...exit.exitCode !== void 0 ? { exit: exit.exitCode } : {},
            ...exit.signal !== void 0 ? { signal: exit.signal } : {},
            completed: exit.exitedAt
          };
        }),
        catch_((error) => {
          if (runs.get(run.info.id) !== run) return succeed$1(void 0);
          return logWarning("lost a shell command's process", { id: run.info.id, error: error.message }).pipe(
            as({ status: "killed", completed: Date.now() }),
            tap(
              () => sync(() => {
                run.killed = options.lost;
              })
            )
          );
        }),
        flatMap((outcome) => outcome ? finish(run, outcome) : void_)
      )
    );
    if (run.stopReason !== void 0) {
      run.stopping = yield* options.fork(run.process.signal("SIGKILL").pipe(ignore));
      return;
    }
    if (duration === void 0) return;
    if (duration > 0) return yield* arm(run, duration);
    yield* stop(run, "timeout");
  });
  const create = fnUntraced(function* (input) {
    const pending = {
      info: input.info,
      toolCall: input.toolCall,
      timeoutDeadline: !input.waited && input.timeout > 0 ? input.info.time.started + input.timeout : void 0,
      done: makeUnsafe()
    };
    return yield* uninterruptibleMask(
      (restore) => gen(function* () {
        const created = yield* restore(
          options.start({
            ...input,
            metadata: persisted(pending)
          })
        );
        const run = {
          ...pending,
          info: produce(input.info, (draft) => {
            if (created.pid !== void 0) draft.pid = created.pid;
            draft.time.started = created.startedAt;
          }),
          process: created
        };
        runs.set(run.info.id, run);
        yield* attach(run, input.timeout > 0 ? input.timeout : void 0);
        yield* options.bus.publish(Event.Created, { info: run.info }, publishOptions);
        return run.info;
      })
    );
  });
  const adopt = fnUntraced(function* (items, outputDir) {
    const finished = [];
    for (const item of items) {
      const pipe = item.pipe;
      const stored = getOrUndefined(decodeStored(pipe.metadata));
      if (!stored || stored.location.directory !== options.location.directory || stored.location.workspaceID !== options.location.workspaceID || path__default.dirname(pipe.outputPath) !== outputDir || runs.has(stored.id))
        continue;
      const running = pipe.lifecycle.status === "running";
      const exited = pipe.lifecycle.status === "exited" ? pipe.lifecycle : void 0;
      const run = {
        info: {
          id: stored.id,
          status: running ? "running" : stored.stopReason ?? (exited ? "exited" : "killed"),
          command: stored.command,
          cwd: pipe.cwd,
          shell: stored.shell,
          file: pipe.outputPath,
          ...pipe.pid !== void 0 ? { pid: pipe.pid } : {},
          ...exited?.exitCode !== void 0 ? { exit: exited.exitCode } : {},
          ...exited?.signal !== void 0 ? { signal: exited.signal } : {},
          metadata: stored.metadata,
          time: { started: pipe.startedAt, ...running ? {} : { completed: pipe.exitedAt ?? pipe.startedAt } }
        },
        process: item.process,
        toolCall: stored.toolCall,
        timeoutDeadline: stored.timeoutDeadline,
        stopReason: stored.stopReason,
        ...pipe.lifecycle.status === "failed" && !stored.stopReason ? { killed: `Command was killed: ${pipe.lifecycle.message}` } : {},
        done: makeUnsafe()
      };
      runs.set(stored.id, run);
      if (running) {
        const deadline = stored.timeoutDeadline;
        yield* attach(run, deadline === void 0 ? void 0 : Math.max(0, deadline - Date.now()));
        continue;
      }
      yield* succeed(run.done, run.info);
      finished.push(run);
    }
    exitOrder.push(
      ...finished.toSorted((a, b) => (a.info.time.completed ?? 0) - (b.info.time.completed ?? 0)).map((run) => run.info.id)
    );
    yield* evict();
  });
  const teardown = gen(function* () {
    const pending = Array.from(runs.values());
    runs.clear();
    exitOrder.length = 0;
    for (const run of pending) yield* interrupt$1(run.done);
  });
  return {
    runs: {
      get: (id) => runs.get(id),
      list: () => Array.from(runs.values()),
      create,
      timeout,
      stop,
      remove
    },
    adopt,
    teardown
  };
};
const daemonNode = makeGlobalNode({
  service: Daemon,
  layer: effect(
    Daemon,
    gen(function* () {
      const pty = yield* Service$1;
      const bus = yield* Service$2;
      const scope$1 = yield* scope;
      const context$1 = yield* context();
      const global$1 = yield* Service$3;
      const places = /* @__PURE__ */ new Map();
      const fork = (effect) => effect.pipe(forkIn(scope$1, { startImmediately: true }), setContext(context$1));
      const wrapPipe = (info) => {
        let lines = info.lifecycle.status === "running" ? void 0 : info.outputLines;
        let err = info.lifecycle.status === "running" ? void 0 : info.outputError;
        return {
          pid: info.pid,
          startedAt: info.startedAt,
          output: {
            size: () => localFileSize(info.outputPath),
            read: (start, length) => readLocalRange(info.outputPath, start, length),
            newlines: () => lines,
            error: () => err,
            ensureFile: () => void_,
            removeFile: () => removeLocalFile(info.outputPath)
          },
          store: (metadata) => pty.setPipeMetadata(info.id, metadata),
          wait: () => pty.waitPipe(info.id).pipe(
            tap(
              (exit) => sync(() => {
                lines = exit.outputLines;
                err = exit.outputError;
              })
            )
          ),
          signal: (signal) => pty.signalPipe(info.id, signal),
          remove: () => pty.terminatePipe(info.id)
        };
      };
      const at = fnUntraced(function* (location) {
        const key = `${location.directory}\0${location.workspaceID ?? ""}`;
        const existing = places.get(key);
        if (existing) {
          yield* _await(existing.recovered);
          return existing.runs;
        }
        const placed = makeRunPool({
          location,
          bus,
          fork,
          persistent: true,
          lost: "Command was killed: the process daemon stopped",
          start: (input) => pty.createPipe({
            program: input.info.shell,
            args: input.args,
            cwd: input.info.cwd,
            env: input.env,
            groupID: location.project.id,
            outputPath: input.outputPath,
            metadata: input.metadata
          }).pipe(map(wrapPipe))
        });
        const entry = { runs: placed.runs, recovered: makeUnsafe() };
        places.set(key, entry);
        const outputDir = path__default.join(global$1.data, DIRECTORY, location.project.id);
        yield* pty.listPipes().pipe(
          catch_(
            (error) => logWarning("failed to list shell commands to recover", { error: error.message }).pipe(as([]))
          ),
          flatMap(
            (pipes) => placed.adopt(
              pipes.map((pipe) => ({ pipe, process: wrapPipe(pipe) })),
              outputDir
            )
          ),
          ensuring(succeed(entry.recovered, void 0)),
          uninterruptible
        );
        return placed.runs;
      });
      return Daemon.of({
        at,
        watch: (effect) => fork(effect.pipe(catch_((error) => logError("shell watcher failed", { error })))).pipe(
          asVoid
        ),
        handoffPrepared: pty.handoffPrepared
      });
    })
  ),
  deps: [node$1, node$2, node$3]
});
const layer = () => effect(
  Service,
  gen(function* () {
    const bus = yield* Service$2;
    const location$1 = yield* Service$6;
    const global$1 = yield* Service$3;
    const fs = yield* FSUtil.Service;
    const shell = yield* Service$7;
    const environment = yield* Service$8;
    const currentWorkingDirectory = yield* workingDirectoryResolver;
    const hooks = yield* Service$9;
    const environments = yield* Service$a;
    const config = yield* Service$b;
    const daemon = yield* Daemon;
    const runFork = yield* makeRuntime();
    const outputDir = path__default.join(global$1.data, DIRECTORY, location$1.project.id);
    const daemonRuns = environment.local && available ? yield* daemon.at(location$1) : void 0;
    const sweptRemoteDirs = /* @__PURE__ */ new Set();
    const scheduleRemoteSweep = (target, storagePath) => {
      const dir = target.path.dirname(storagePath);
      const key = `${target.id}\0${dir}`;
      if (sweptRemoteDirs.has(key)) return;
      sweptRemoteDirs.add(key);
      const keep = /* @__PURE__ */ new Set([
        target.path.basename(storagePath),
        ...spawned.runs.list().map((run) => `${run.info.id}.out`)
      ]);
      runFork(sweepRemoteOutputDir(target, dir, keep, RETENTION));
    };
    const spawned = makeRunPool({
      location: location$1,
      bus,
      fork: (effect) => sync(() => runFork(effect)),
      persistent: false,
      lost: "Command was killed",
      start: (input) => spawnProcess(runFork, input, scheduleRemoteSweep)
    });
    yield* addFinalizer(() => spawned.teardown);
    const locateRun = fnUntraced(function* (id) {
      const local = spawned.runs.get(id);
      if (local) return { run: local, pool: spawned.runs };
      const hosted = daemonRuns?.get(id);
      if (hosted && daemonRuns) return { run: hosted, pool: daemonRuns };
      return yield* new NotFoundError({ id });
    });
    const withRun = (id, use) => gen(function* () {
      const found = yield* locateRun(id);
      yield* annotate(found.run.info);
      return yield* use(found.run, found.pool);
    });
    const get = fn("Shell.get")((id) => withRun(id, (run) => succeed$1(run.info)));
    const wait = fn("Shell.wait")(
      (id) => withRun(id, (run) => _await(run.done).pipe(tap(annotate)))
    );
    const output = fnUntraced(function* (id, input) {
      const run = (yield* locateRun(id)).run;
      const cursor = input?.cursor ?? 0;
      const limit = input?.limit ?? 65536;
      const running = run.info.status === "running";
      const size = yield* run.process.output.size();
      if (cursor >= size) return { output: "", cursor: size, size, truncated: false };
      const start = Math.max(0, cursor);
      if (limit <= 0) return { output: "", cursor: start, size, truncated: false };
      const offset = Math.max(0, start - 3);
      const bytes = yield* run.process.output.read(offset, Math.min(size, start + limit + 3) - offset);
      const from = start - offset;
      const to = Math.min(bytes.length, from + limit);
      const first = splitCharacter(bytes, from, running)?.end ?? from;
      const last = splitCharacter(bytes, to, running);
      const end = last && last.start === first && last.end !== void 0 ? last.end : last?.start ?? to;
      return {
        output: bytes.toString("utf8", first, end),
        cursor: offset + Math.max(first, end),
        size,
        truncated: false
      };
    });
    const result = fn("Shell.result")(function* (started, options) {
      yield* annotate(started);
      const info = yield* (options?.wait === void 0 ? wait(started.id) : timeoutOrElse(wait(started.id), {
        duration: options.wait,
        orElse: () => get(started.id)
      })).pipe(
        catchTag(
          "Shell.NotFoundError",
          () => succeed$1({ ...started, status: "killed", time: { ...started.time, completed: Date.now() } })
        )
      );
      yield* annotate(info);
      const capture = yield* gen(function* () {
        const limits = latest(yield* config.entries(), "tool_output");
        const maxLines = limits?.max_lines ?? MAX_LINES;
        const maxBytes = limits?.max_bytes ?? MAX_BYTES;
        const run = (yield* locateRun(info.id)).run;
        const store = run.process.output;
        const written = yield* store.size();
        const all = written <= maxBytes + 3 ? yield* store.read(0, written) : void 0;
        const ending = all ?? (yield* store.read(Math.max(0, written - 4), Math.min(written, 4)));
        const size = written - ending.length + (splitCharacter(ending, ending.length, run.info.status === "running")?.start ?? ending.length);
        const whole = all && size <= maxBytes ? all.subarray(0, size) : void 0;
        const outputError = store.error();
        const stoppedEarly = outputError ? `

[output file ${info.file} stopped early: ${outputError}]` : "";
        const killed = run.killed ? { killed: run.killed } : {};
        if (whole && newlinesIn(whole) + (whole.at(-1) === 10 || whole.length === 0 ? 0 : 1) <= maxLines) {
          if (options?.wait !== void 0) yield* store.ensureFile();
          const text = whole.toString("utf8");
          const shown = stoppedEarly && text.endsWith("\n") ? text.slice(0, -1) : text;
          return { output: `${shown || "(no output)"}${stoppedEarly}`, truncated: false, ...killed };
        }
        yield* store.ensureFile();
        const newlines = store.newlines() ?? (whole ? newlinesIn(whole) : yield* countNewlines(store, size));
        const tailFrom = Math.max(0, size - Math.floor(maxBytes / 2) - 3);
        const head = whole ?? (yield* store.read(0, Math.min(size, Math.ceil(maxBytes / 2) + 3)));
        const tail = whole ? whole.subarray(tailFrom) : yield* store.read(tailFrom, size - tailFrom);
        const ends = keepEnds(head, tail, tailFrom, size, maxBytes, maxLines);
        const total = newlines === void 0 ? void 0 : newlines + (tail.at(-1) === 10 ? 0 : 1);
        return {
          output: [ends.start.toString(), cutNote(ends, total, info.file), ends.end.toString()].filter((part) => part !== "").map((part) => part.replace(/\r?\n$/, "")).join("\n\n") + stoppedEarly,
          truncated: true,
          ...killed
        };
      }).pipe(catchTag("Shell.NotFoundError", () => succeed$1(void 0)));
      return { info, capture };
    });
    const create = fn("Shell.create")(function* (input, before) {
      const sessionID = input.metadata?.sessionID;
      const workingDirectory = yield* currentWorkingDirectory;
      const target = input.environment ?? workingDirectory.environment;
      const baseEnv = target.local ? (is(ID$1)(sessionID) ? yield* environments.get(sessionID) : void 0) ?? process.env : void 0;
      const cwdBase = workingDirectory.environment.id === target.id ? workingDirectory.absolute : location$1.directory;
      const invocation = {
        command: input.command,
        cwd: input.cwd ?? cwdBase,
        timeout: input.timeout ?? 0,
        shell: target.shell ?? input.shell ?? (yield* shell.resolve({ priority: "config" })),
        env: { ...baseEnv, TERM: "xterm-256color", OPENCODE_TERMINAL: "1" }
      };
      yield* hooks.trigger("shell", "create.before", invocation);
      if (before) yield* before(invocation);
      if (target.local) invocation.cwd = path__default.resolve(cwdBase, invocation.cwd);
      const id = ID.ascending();
      const args$1 = args(invocation.shell, invocation.command);
      const storagePath = target.local ? path__default.join(outputDir, `${id}.out`) : yield* remoteStoragePath(target, invocation.cwd, location$1.project.id, id);
      if (target.local) {
        yield* fs.ensureDir(outputDir).pipe(mapError((cause) => new AppProcessError({ command: invocation.command, cause })));
        if (process.platform !== "win32") yield* fs.chmod(outputDir, 448).pipe(ignore);
      }
      const file = target.id !== environment.id || target.id !== workingDirectory.environment.id ? format(target.id, storagePath) : storagePath;
      const info = {
        id,
        status: "running",
        command: invocation.command,
        cwd: invocation.cwd,
        shell: invocation.shell,
        file,
        metadata: input.metadata ?? {},
        time: { started: Date.now() }
      };
      yield* annotate(info);
      const baseInput = {
        info,
        args: args$1,
        env: Object.fromEntries(
          Object.entries(invocation.env).filter((entry) => entry[1] !== void 0)
        ),
        timeout: invocation.timeout,
        toolCall: input.toolCall,
        waited: input.waited === true,
        outputPath: storagePath
      };
      if (daemonRuns && target.local) {
        return yield* daemonRuns.create(baseInput).pipe(
          catchTags({
            "PersistentPty.UnavailableError": (error) => logWarning("process daemon unavailable; spawning shell command instead", {
              error: error.message
            }).pipe(andThen(spawned.runs.create({ ...baseInput, target }))),
            // The daemon may have run it: never run it again here.
            "PersistentPty.RequestError": (cause) => fail$1(new AppProcessError({ command: invocation.command, cause }))
          })
        );
      }
      return yield* spawned.runs.create({ ...baseInput, target });
    });
    return Service.of({
      create,
      list: fn("Shell.list")(
        () => sync(
          () => [...spawned.runs.list(), ...daemonRuns?.list() ?? []].filter((run) => run.info.status === "running").map((run) => run.info)
        )
      ),
      get,
      wait,
      result,
      timeout: fn("Shell.timeout")(
        (id, duration) => withRun(id, (run, pool) => pool.timeout(run, duration).pipe(as(run.info)))
      ),
      stop: fn("Shell.stop")(
        (id, reason) => withRun(id, (run, pool) => pool.stop(run, reason).pipe(as(run.info)))
      ),
      byToolCall: fn("Shell.byToolCall")(
        (call) => sync(
          () => daemonRuns?.list().find(
            (run) => run.toolCall?.sessionID === call.sessionID && run.toolCall.assistantMessageID === call.assistantMessageID && run.toolCall.callID === call.callID
          )?.info
        )
      ),
      output,
      remove: fn("Shell.remove")((id) => withRun(id, (_run, pool) => pool.remove(id))),
      watch: daemon.watch,
      handoffPrepared: daemon.handoffPrepared
    });
  })
);
const spawnProcess = fnUntraced(function* (runFork, input, onFirstRemoteSpill) {
  return yield* uninterruptibleMask(
    (restore) => gen(function* () {
      const ready = makeUnsafe();
      const release = makeUnsafe();
      const manager = runFork(
        scoped(
          gen(function* () {
            const handle = yield* input.target.spawner.spawn(
              make(input.info.shell, input.args, {
                cwd: input.info.cwd,
                env: input.env,
                // Local invocations already include the base host/session env (with hook removals applied);
                // remote environments carry only overlay variables and extend the target's own env.
                extendEnv: !input.target.local,
                stdin: "ignore",
                detached: process.platform !== "win32",
                forceKillAfter: STOP_GRACE
              })
            ).pipe(mapError((cause) => new AppProcessError({ command: input.info.command, cause })));
            const capture = yield* createCapture(
              input.target,
              input.outputPath,
              runFork,
              onFirstRemoteSpill
            );
            if (input.info.metadata.background === true) yield* capture.ensureFile();
            const outputDone = makeUnsafe$1();
            const pumpFiber = yield* handle.all.pipe(
              runForEach((chunk) => capture.write(chunk)),
              catch_(() => void_),
              andThen(capture.finish()),
              ensuring(capture.dispose().pipe(andThen(outputDone.open))),
              forkScoped({ startImmediately: true })
            );
            let exited = false;
            yield* succeed(ready, {
              pid: handle.pid,
              startedAt: input.info.time.started,
              output: capture,
              hasExited: () => exited,
              wait: () => gen(function* () {
                const outcome = yield* handle.exitCode.pipe(
                  map((exitCode) => ({ exitCode, signal: void 0, killed: void 0 })),
                  catch_((error) => {
                    const cause = error.cause;
                    const signal = cause instanceof KilledBySignal ? cause.signal : void 0;
                    const killed = signal === void 0 ? cause instanceof Error ? cause.message : String(cause) : void 0;
                    return succeed$1({ exitCode: void 0, signal, killed });
                  })
                );
                exited = true;
                const exitedAt = Date.now();
                yield* outputDone.await;
                yield* succeed(release, void 0);
                return { ...outcome, exitedAt };
              }),
              signal: (signal) => sync(() => void runFork(handle.kill({ killSignal: signal }).pipe(ignore))),
              remove: () => gen(function* () {
                yield* interrupt(pumpFiber);
                if (!exited) runFork(handle.kill({ forceKillAfter: STOP_GRACE }).pipe(ignore));
                yield* succeed(release, void 0);
              })
            });
            yield* _await(release);
          })
        )
      );
      manager.addObserver((exit) => {
        if (isFailure(exit)) doneUnsafe(ready, failCause(exit.cause));
      });
      return yield* restore(_await(ready)).pipe(onInterrupt(() => interrupt(manager)));
    })
  );
});
const countNewlines = fnUntraced(function* (store, size) {
  if (size === 0) return 0;
  if (size > COUNT_NEWLINES_LIMIT) return void 0;
  let count = 0;
  for (let offset = 0; offset < size; offset += 256 * 1024) {
    const chunk = yield* store.read(offset, Math.min(256 * 1024, size - offset));
    if (chunk.length === 0) break;
    for (let index = chunk.indexOf(10); index !== -1; index = chunk.indexOf(10, index + 1)) count++;
  }
  return count;
});
function splitCharacter(bytes, cut, running) {
  for (let start = cut - 1; start >= Math.max(0, cut - 3); start--) {
    const lead = bytes[start];
    if ((lead & 192) === 128) continue;
    if (lead < 194 || lead > 244) return;
    const end = start + (lead < 224 ? 2 : lead < 240 ? 3 : 4);
    if (end <= cut) return;
    const char = bytes.subarray(start, end);
    if (end <= bytes.length) return isUtf8(char) ? { start, end } : void 0;
    if (running && new TextDecoder().decode(char, { stream: true }) === "") return { start, end: void 0 };
    return;
  }
}
function annotate(info) {
  const sessionID = info.metadata.sessionID;
  const command = info.command.length <= SPAN_COMMAND_LIMIT ? info.command.toWellFormed() : `${info.command.slice(0, SPAN_COMMAND_LIMIT).toWellFormed()}…`;
  return annotateCurrentSpan({
    "opencode.shell.id": info.id,
    "opencode.shell.command": command,
    ...typeof sessionID === "string" ? { "session.id": sessionID } : {},
    ...info.metadata.background === true ? { "opencode.shell.background": true } : {},
    ...info.status === "running" ? {} : { "opencode.shell.status": info.status },
    ...info.exit === void 0 ? {} : { "process.exit.code": info.exit }
  });
}
function formatSize(bytes) {
  const kb = bytes / 1024;
  if (kb < 1) return bytes === 1 ? "1 byte" : `${bytes} bytes`;
  return kb > 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${Math.round(kb)} KB`;
}
function keepEnds(head, tail, tailFrom, size, maxBytes, maxLines) {
  const headSize = Math.min(size, Math.ceil(maxBytes / 2));
  const tailStart = Math.max(0, size - Math.floor(maxBytes / 2));
  const start = head.subarray(0, startEnd(head, headSize, Math.ceil(maxLines / 2), headSize === size, tailStart));
  const from = endStart(tail, tailStart - tailFrom, Math.floor(maxLines / 2));
  const end = tail.subarray(from);
  const endCutsLine = end.length > 0 && tailFrom + from > 0 && tail[from - 1] !== 10;
  return { start, end, endCutsLine, cut: tailFrom + from - start.length };
}
function cutNote(ends, total, file) {
  const size = formatSize(ends.cut);
  if (total === void 0) return `[${size} cut; full output saved to ${file}]`;
  const first = newlinesIn(ends.start) + 1;
  const endLines = newlinesIn(ends.end) + (ends.end.length > 0 && ends.end.at(-1) !== 10 ? 1 : 0);
  const last = total - endLines + (ends.endCutsLine ? 1 : 0);
  const partly = ends.start.length > 0 && ends.start.at(-1) !== 10 || ends.endCutsLine;
  const range = first === last ? `line ${first}` : `lines ${first}-${last}`;
  return `[${partly ? "part of " : ""}${range} of ${total} cut (${size}); full output saved to ${file}]`;
}
function startEnd(bytes, limit, count, whole, tailStart) {
  let end = 0;
  for (let line = 0; line < count; line++) {
    const next = bytes.indexOf(10, end);
    if (next === -1 || next >= limit) {
      if (whole) return limit;
      if (bytes[limit] === 10 && limit + 1 < tailStart) return limit + 1;
      const lineEnd = bytes.lastIndexOf(10, limit - 1) + 1;
      if (lineEnd > limit / 2) return lineEnd;
      if (bytes[limit - 1] === 13 && bytes[limit] === 10) return limit - 1;
      return splitCharacter(bytes, limit, false)?.start ?? limit;
    }
    end = next + 1;
  }
  return end;
}
function endStart(bytes, from, count) {
  if (count === 0) return bytes.length;
  let start = bytes.length - (bytes.at(-1) === 10 ? 1 : 0);
  for (let line = 0; line < count; line++) {
    const previous = start > 0 ? bytes.lastIndexOf(10, start - 1) : -1;
    if (previous < from - 1) {
      if (from === 0 || bytes[from - 1] === 10) return from;
      const lineStart = bytes.indexOf(10, from) + 1;
      if (lineStart > 0 && lineStart < bytes.length && lineStart - from < (bytes.length - from) / 2) return lineStart;
      return splitCharacter(bytes, from, false)?.end ?? from;
    }
    start = previous;
  }
  return start + 1;
}
function newlinesIn(bytes) {
  let count = 0;
  for (let index = bytes.indexOf(10); index !== -1; index = bytes.indexOf(10, index + 1)) count++;
  return count;
}
const node = makeLocationNode({
  service: Service,
  layer: layer(),
  deps: [
    node$1,
    node$4,
    node$2,
    FSUtil.node,
    node$5,
    node$6,
    node$7,
    node$8,
    node$9,
    daemonNode,
    cleanupNode
  ]
});

export { DIRECTORY, Daemon, NotFoundError, RETENTION, Service, ToolCall, cleanup, daemonNode, node };
