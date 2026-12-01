import * as MachineDriver from "./driver.mjs";
import { Refusal } from '../../../schema/src/machine.mjs';
import { RELEASE_FORCE_KILL_AFTER, KilledBySignal } from '../../../util/src/cross-spawn-spawner.mjs';
import { win32, posix } from 'node:path';
import '../../../util/src/process.mjs';
import { Failed, NotFound, WrongKind } from '../environment/files.mjs';
import { make as make$1, makeHandle, ExitCode, ProcessId } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/process/ChildProcessSpawner.mjs';
import { make as make$2, ID } from '../environment/environment.mjs';
import { MAX_MESSAGE } from './frames.mjs';
import { Signal, ProcessID } from './wire.mjs';
import { gen, all, acquireRelease, raceFirst, suspend, void as void_, ignore, ensuring, sync, fail, succeed, andThen, sleep, tapError, mapError, forEach as forEach$1, forkScoped, map, flatMap, timeoutOrElse, forever } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { isStream, run, fail as fail$2, suspend as suspend$1, fromQueue, interruptWhen, runForEach } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { is, TaggedError, String, Union, TaggedStruct } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { unbounded, shutdownUnsafe, failCauseUnsafe, endUnsafe, offerUnsafe } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Queue.mjs';
import { await as _await, isDone, makeUnsafe, doneUnsafe, isDoneUnsafe } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Deferred.mjs';
import { forEach, mapEffect, fail as fail$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Sink.mjs';
import { systemError, badArgument } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/PlatformError.mjs';
import { isRedacted, value } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Redacted.mjs';
import { fail as fail$3 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';

const START_GRACE = "15 seconds";
const MAX_STDIN_CHUNK_SIZE = 64 * 1024;
const utf8 = new TextEncoder();
const describeRefusal = (refusal) => {
  switch (refusal.type) {
    case "protocol-mismatch":
      return `worker speaks protocol ${refusal.worker}, this server needs ${refusal.server}; ${refusal.worker < refusal.server ? "update opencode-worker on that machine" : "update OpenCode on this server"}`;
    case "protocol-error":
      return "worker sent a first message this server can't read; update opencode-worker on that machine";
  }
};
const Offline = Union([
  TaggedStruct("Disconnected", {}),
  /** The worker's last connection was refused, and it has not connected since. */
  TaggedStruct("Refused", { reason: Refusal })
]);
const disconnected = { _tag: "Disconnected" };
class NotSent extends TaggedError()("Machine.NotSent", {
  machine: ID,
  offline: Offline
}) {
  get message() {
    const message = `${this.machine} is offline, command not sent`;
    return this.offline._tag === "Refused" ? `${message}: ${describeRefusal(this.offline.reason)}` : message;
  }
}
class Unknown extends TaggedError()("Machine.Unknown", { machine: ID }) {
  get message() {
    return `Lost connection to ${this.machine}. The command may or may not have started.`;
  }
}
const LostReason = Union([
  /** A new worker instance answered: every process the old one held is gone. */
  TaggedStruct("Restarted", {}),
  /** The same worker reconnected without listing the process. */
  TaggedStruct("Missing", {}),
  /** The worker refused to resume the process's output, for the reason it gave. */
  TaggedStruct("Refused", { detail: String })
]);
class ProcessLost extends TaggedError()("Machine.ProcessLost", {
  machine: ID,
  reason: LostReason
}) {
  get message() {
    switch (this.reason._tag) {
      case "Restarted":
        return `${this.machine}'s worker restarted, the process was lost`;
      case "Missing":
        return `${this.machine}'s worker no longer has the process`;
      case "Refused":
        return `${this.machine}'s worker refused to resume the process: ${this.reason.detail}`;
    }
  }
}
class PeerFailed extends TaggedError()("Machine.PeerFailed", {
  machine: ID,
  reason: String
}) {
  get message() {
    return `${this.machine}: ${this.reason}`;
  }
}
const rules = (hello) => ({
  path: hello.os === "win32" ? win32 : posix,
  shell: hello.shell ?? "sh"
});
const make = (id) => {
  const processes = new Watched(() => report());
  let state = disconnected;
  const link = () => state._tag === "Connected" ? state.link : void 0;
  const report = () => {
    const current = link();
    if (!current?.busy) return;
    const busy = processes.size > 0 || current.calls.size > 0 || current.inputs.size > 0 || current.peers.size > 0 || current.links.size > 0;
    if (current.told === busy) return;
    current.told = busy;
    current.busy(busy);
  };
  let next = makeUnsafe();
  let instance;
  let reported;
  let req = 0;
  const notSent = () => new NotSent({ machine: id, offline: state._tag === "Connected" ? disconnected : state });
  const online = suspend(() => {
    const current = link();
    return current ? succeed(current) : _await(next);
  });
  const connected = suspend(() => {
    const current = link();
    return current ? succeed(current.hello) : fail(notSent());
  });
  const platform = (method) => (cause) => systemError({ _tag: "Unknown", module: "Machine", method, description: cause.message, cause });
  const unsupported = (what) => badArgument({ module: "Machine", method: "spawn", description: `${what} not supported on ${id}` });
  const lose = (current) => {
    if (link() === current) state = disconnected;
    doneUnsafe(current.lost, void_);
    current.calls.forEach((call2) => doneUnsafe(call2, fail(new Unknown({ machine: id }))));
    current.inputs.forEach((input) => doneUnsafe(input.reply, fail(new Unknown({ machine: id }))));
    current.inputs.clear();
    current.peers.forEach((reply) => doneUnsafe(reply, fail(new Unknown({ machine: id }))));
    current.links.clear();
  };
  const gone = (processID, process, error) => {
    processes.delete(processID);
    doneUnsafe(process.started, fail(error));
    doneUnsafe(process.exited, fail(error));
    Object.values(process.output).forEach(
      (queue) => failCauseUnsafe(queue, fail$3(platform("output")(error)))
    );
  };
  const close = (error) => {
    const current = link();
    if (current) lose(current);
    for (const [processID, process] of processes) gone(processID, process, error);
  };
  const connect = (connection) => suspend(() => {
    const previous = link();
    if (previous) lose(previous);
    const current = {
      describe: connection.describe,
      busy: connection.busy,
      hello: connection.hello,
      send: connection.send,
      lost: makeUnsafe(),
      calls: new Watched(report),
      inputs: new Watched(report),
      peers: new Watched(report),
      links: new WatchedSet(report, connection.hello.links)
    };
    const restarted = connection.hello.instance !== instance;
    instance = connection.hello.instance;
    reported = connection.hello;
    const listed = new Map(connection.hello.processes.map((entry) => [entry.id, entry]));
    for (const entry of connection.hello.processes) {
      if (processes.has(entry.id)) continue;
      if (entry.state === "running") current.send({ type: "kill", id: entry.id, signal: "SIGKILL" });
      current.send({ type: "release", id: entry.id });
    }
    for (const [processID, process] of processes) {
      const entry = listed.get(processID);
      if (entry && !restarted) {
        doneUnsafe(process.started, succeed(entry.pid));
        current.send({ type: "attach", id: processID, from: process.delivered });
        continue;
      }
      gone(
        processID,
        process,
        isDoneUnsafe(process.started) ? new ProcessLost({ machine: id, reason: { _tag: restarted ? "Restarted" : "Missing" } }) : restarted ? new Unknown({ machine: id }) : new NotSent({ machine: id, offline: disconnected })
      );
    }
    state = { _tag: "Connected", link: current };
    report();
    doneUnsafe(next, succeed(current));
    next = makeUnsafe();
    return connection.messages.pipe(
      interruptWhen(_await(current.lost)),
      runForEach((message) => sync(() => receive(current, message))),
      ensuring(sync(() => lose(current)))
    );
  });
  const receive = (current, message) => {
    if (link() !== current) return;
    if (message.type === "stdin") {
      const input = current.inputs.get(message.req);
      if (input?.id !== message.id) return;
      current.inputs.delete(message.req);
      doneUnsafe(input.reply, message.ok ? void_ : fail(new Error(message.message)));
      return;
    }
    if (message.type === "fs") {
      const call2 = current.calls.get(message.req);
      if (call2) doneUnsafe(call2, succeed(message));
      return;
    }
    if (message.type === "peer") {
      const reply = current.peers.get(message.req);
      if (reply) doneUnsafe(reply, succeed(message));
      return;
    }
    if (message.type === "peer-closed") {
      current.links.delete(message.link);
      return;
    }
    const process = processes.get(message.id);
    if (!process) return;
    switch (message.type) {
      case "started":
        doneUnsafe(process.started, succeed(message.pid));
        return;
      case "failed":
        if (message.request === "start") gone(message.id, process, new Error(message.message));
        if (message.request === "attach")
          gone(
            message.id,
            process,
            new ProcessLost({ machine: id, reason: { _tag: "Refused", detail: message.message } })
          );
        return;
      case "output": {
        if (message.offset > process.delivered) return;
        const fresh = message.data.subarray(process.delivered - message.offset);
        process.delivered += fresh.length;
        if (fresh.length > 0) {
          offerUnsafe(process.output[message.stream], fresh);
          offerUnsafe(process.output.all, fresh);
        }
        return;
      }
      case "exit":
        if (message.bytes > process.delivered) {
          current.send({ type: "attach", id: message.id, from: process.delivered });
          return;
        }
        current.send({ type: "release", id: message.id });
        processes.delete(message.id);
        doneUnsafe(process.exited, succeed(message));
        Object.values(process.output).forEach(endUnsafe);
    }
  };
  const spawner = make$1(
    (command) => gen(function* () {
      if (command._tag === "PipedCommand") return yield* unsupported("piped commands are");
      const options = command.options;
      const killSignal = options.killSignal ?? "SIGTERM";
      const input = options.stdin === void 0 || typeof options.stdin === "string" || isStream(options.stdin) ? { stream: options.stdin ?? "ignore", endOnDone: true } : options.stdin;
      const piped = input.stream === "pipe" || isStream(input.stream);
      if (input.stream !== "ignore" && !piped) return yield* unsupported("stdin is");
      if (options.shell) return yield* unsupported("the shell option is");
      if (options.additionalFds) return yield* unsupported("extra file descriptors are");
      if (options.cwd === void 0) return yield* unsupported("a command without a working directory is");
      if (!is(Signal)(killSignal)) return yield* unsupported(`${killSignal} is`);
      const processID = ProcessID.make(crypto.randomUUID());
      const process = {
        started: makeUnsafe(),
        output: yield* all({
          stdout: unbounded(),
          stderr: unbounded(),
          all: unbounded()
        }),
        exited: makeUnsafe(),
        delivered: 0
      };
      const terminate = (signal) => flatMap(
        isDone(process.exited),
        (exited) => exited ? void_ : raceFirst(
          ignore(_await(process.exited)),
          forever(
            flatMap(online, (current) => {
              current.send({ type: "kill", id: processID, signal });
              return _await(current.lost);
            })
          )
        )
      );
      const stop = (stopOptions) => {
        const signal = stopOptions?.killSignal ?? killSignal;
        if (!is(Signal)(signal)) return fail(unsupported(`${signal} is`));
        if (stopOptions?.forceKillAfter === void 0) return terminate(signal);
        return timeoutOrElse(terminate(signal), {
          duration: stopOptions.forceKillAfter,
          orElse: () => terminate("SIGKILL")
        });
      };
      const start = {
        type: "start",
        stdin: piped,
        id: processID,
        argv: [command.command, ...command.args.map(reveal)],
        cwd: options.cwd,
        // The worker's own environment is the base: the server's never crosses, and an unset cannot be sent.
        env: Object.fromEntries(
          Object.entries(options.env ?? {}).flatMap(
            ([key, value]) => value === void 0 ? [] : [[key, reveal(value)]]
          )
        )
      };
      const live = yield* acquireRelease(
        suspend(() => {
          const current = link();
          if (!current) return fail(platform("spawn")(notSent()));
          processes.set(processID, process);
          current.send(start);
          return succeed(current);
        }),
        () => stop({ forceKillAfter: options.forceKillAfter ?? RELEASE_FORCE_KILL_AFTER }).pipe(
          raceFirst(
            suspend(() => {
              const current = link();
              return current ? _await(current.lost) : void_;
            })
          ),
          ignore,
          ensuring(sync(() => processes.delete(processID)))
        )
      );
      const pid = yield* _await(process.started).pipe(
        raceFirst(
          _await(live.lost).pipe(
            andThen(sleep(START_GRACE)),
            andThen(fail(new Unknown({ machine: id })))
          )
        ),
        tapError((error) => sync(() => gone(processID, process, error))),
        mapError(platform("spawn"))
      );
      const write = (data) => suspend(() => {
        const current = link();
        if (!current) return fail(notSent());
        if ([...current.inputs.values()].some((input2) => input2.id === processID))
          return fail(new Error("stdin write already pending"));
        const reply = makeUnsafe();
        const request = ++req;
        current.inputs.set(request, { id: processID, reply });
        current.send({ type: "stdin", id: processID, req: request, data });
        return _await(reply).pipe(ensuring(sync(() => current.inputs.delete(request))));
      }).pipe(
        mapError(
          (cause) => systemError({
            _tag: "Unknown",
            module: "Machine",
            method: "stdin",
            description: cause instanceof Unknown ? `Lost connection to ${id}. The stdin operation's outcome is unknown.` : cause.message,
            cause
          })
        )
      );
      const stdin = piped ? forEach(
        (data) => forEach$1(
          Array.from(
            { length: Math.ceil(data.length / MAX_STDIN_CHUNK_SIZE) },
            (_, index) => data.subarray(index * MAX_STDIN_CHUNK_SIZE, (index + 1) * MAX_STDIN_CHUNK_SIZE)
          ),
          write,
          { discard: true }
        )
      ).pipe(mapEffect(() => input.endOnDone === false ? void_ : write(null))) : fail$1(unsupported("stdin is"));
      if (isStream(input.stream))
        yield* forkScoped(
          run(input.stream, stdin).pipe(
            tapError(
              (error) => error.reason.cause instanceof NotSent || error.reason.cause instanceof Unknown ? stop() : void_
            )
          )
        );
      const output = (stream) => suspend$1(() => {
        if (process.selectedView === void 0) {
          process.selectedView = stream === "all" ? "merged" : "separate";
          if (process.selectedView === "merged") {
            shutdownUnsafe(process.output.stdout);
            shutdownUnsafe(process.output.stderr);
          }
          if (process.selectedView === "separate") shutdownUnsafe(process.output.all);
        }
        if (process.selectedView === "merged" !== (stream === "all"))
          return fail$2(
            badArgument({
              module: "Machine",
              method: "output",
              description: "read either all, or stdout and stderr, not both"
            })
          );
        return fromQueue(process.output[stream]);
      });
      return makeHandle({
        pid: ProcessId(pid),
        exitCode: _await(process.exited).pipe(
          flatMap(
            (exit) => exit.code === null ? fail(new KilledBySignal(exit.signal)) : succeed(ExitCode(exit.code))
          ),
          mapError(platform("exitCode"))
        ),
        isRunning: map(isDone(process.exited), (done) => !done),
        kill: stop,
        stdin,
        stdout: output("stdout"),
        stderr: output("stderr"),
        all: output("all"),
        getInputFd: () => fail$1(unsupported("extra file descriptors are")),
        getOutputFd: () => fail$2(unsupported("extra file descriptors are")),
        unref: succeed(void_)
      });
    })
  );
  const fsBytes = (callID, request) => {
    if (request.call === "write" || request.call === "append") {
      const base64 = Math.ceil(request.bytes.byteLength / 3) * 4;
      const envelope = utf8.encode(
        JSON.stringify({ type: "fs", req: callID, call: request.call, path: request.path, bytes: "" })
      ).byteLength;
      return envelope + base64;
    }
    return utf8.encode(JSON.stringify({ type: "fs", req: callID, ...request })).byteLength;
  };
  const call = (path, request) => suspend(() => {
    const current = link();
    if (!current) return fail(new Failed({ path, cause: notSent() }));
    if (request.call === "read" && request.range !== void 0 && (!Number.isSafeInteger(request.range.offset) || request.range.offset < 0 || !Number.isSafeInteger(request.range.length) || request.range.length < 0)) {
      return fail(new Failed({ path, cause: new Error("Invalid read range") }));
    }
    const callID = req + 1;
    if (fsBytes(callID, request) > MAX_MESSAGE) {
      return fail(
        new Failed({
          path,
          cause: new Error(`File ${request.call} exceeds maximum message size (${MAX_MESSAGE} bytes)`)
        })
      );
    }
    req = callID;
    const reply = makeUnsafe();
    current.calls.set(callID, reply);
    current.send({ type: "fs", req: callID, ...request });
    return _await(reply).pipe(
      ensuring(sync(() => current.calls.delete(callID))),
      mapError((cause) => new Failed({ path, cause }))
    );
  }).pipe(
    flatMap((reply) => {
      if (reply.ok) return succeed(reply.result);
      if (reply.error.kind === "not_found") return fail(new NotFound({ path }));
      if (reply.error.kind === "wrong_kind")
        return fail(new WrongKind({ path, actual: reply.error.actual }));
      return fail(new Failed({ path, cause: new Error(reply.error.message) }));
    })
  );
  const peer = (request) => suspend(() => {
    const current = link();
    if (!current) return fail(notSent());
    const peerID = ++req;
    const reply = makeUnsafe();
    current.peers.set(peerID, reply);
    current.send({ ...request, req: peerID });
    return _await(reply).pipe(
      flatMap((answer) => {
        if (!answer.ok) return fail(new PeerFailed({ machine: id, reason: answer.message }));
        if (link() !== current) return void_;
        if (request.type === "peer-accept" || request.type === "peer-connect") current.links.add(request.link);
        if (request.type === "peer-close") current.links.delete(request.link);
        return void_;
      }),
      ensuring(sync(() => current.peers.delete(peerID)))
    );
  });
  return {
    connect,
    close,
    peer,
    refuse: (reason) => {
      if (state._tag !== "Connected") state = { _tag: "Refused", reason };
    },
    connected,
    links: () => link()?.links ?? /* @__PURE__ */ new Set(),
    hello: () => link()?.hello,
    status: () => {
      if (state._tag !== "Connected") return state;
      const connection = state.link.describe?.();
      return { _tag: "Connected", hello: state.link.hello, ...connection ? { connection } : {} };
    },
    // Its driver runs only argv, cwd and env, under the shell the worker names: `sh -c` when it names none, which is
    // the contract every worker can meet. The path rules and shell are read on each use, so a handle taken before the
    // worker first connected follows the machine it turns out to be.
    environment: {
      ...make$2(
        id,
        {
          spawner,
          overrides: {
            stat: (path) => call(path, { call: "stat", path }),
            list: (path) => call(path, { call: "list", path }),
            read: (path, range) => call(path, { call: "read", path, range }),
            write: (path, bytes) => call(path, { call: "write", path, bytes }),
            append: (path, bytes) => call(path, { call: "append", path, bytes }),
            remove: (path) => call(path, { call: "remove", path }),
            mkdir: (path) => call(path, { call: "mkdir", path }),
            move: (from, to) => call(from, { call: "move", from, to })
          }
        },
        {
          home: map(connected, (hello) => hello.home)
        }
      ),
      get path() {
        return rules(reported ?? {}).path;
      },
      get shell() {
        return rules(reported ?? {}).shell;
      }
    }
  };
};
class Watched extends Map {
  constructor(changed) {
    super();
    this.changed = changed;
  }
  set(key, value) {
    super.set(key, value);
    this.changed();
    return this;
  }
  delete(key) {
    const deleted = super.delete(key);
    if (deleted) this.changed();
    return deleted;
  }
  clear() {
    super.clear();
    this.changed();
  }
}
class WatchedSet extends Set {
  constructor(changed, values = []) {
    super();
    this.changed = changed;
    for (const value of values) super.add(value);
  }
  add(value) {
    super.add(value);
    this.changed();
    return this;
  }
  delete(value) {
    const deleted = super.delete(value);
    if (deleted) this.changed();
    return deleted;
  }
  clear() {
    super.clear();
    this.changed();
  }
}
const reveal = (value$1) => isRedacted(value$1) ? value(value$1) : value$1;

export { LostReason, NotSent, Offline, PeerFailed, ProcessLost, Refusal, Unknown, describeRefusal, make, rules };
