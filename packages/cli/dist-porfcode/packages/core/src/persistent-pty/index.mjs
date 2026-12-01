import * as PersistentPty from "./index.mjs";
import { stat } from 'node:fs/promises';
import path__default from 'node:path';
import { makeGlobalNode } from '../../../util/src/effect/app-node.mjs';
import { Added, Updated, ReadLines, Removed, Handoff } from '../../../schema/src/persistent-pty.mjs';
import { ID } from '../../../schema/src/session.mjs';
import { Deleted } from '../../../schema/src/session-event.mjs';
import { node as node$1, Service as Service$2 } from '../bus.mjs';
import { Info, ID as ID$1 } from '../../../schema/src/pty.mjs';
import { node as node$2, Service as Service$3 } from '../../../util/src/global.mjs';
import { environment } from '../shell/select.mjs';
import { makeDaemonTransport } from './daemon.mjs';
import { resolveBinary } from './binary.node.mjs';
export { available } from './binary.node.mjs';
import { Service as Service$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, mapError, fn, promise, catchTag, succeed, forkScoped, catchTags, void as void_, logWarning, ensuring, sync, flatMap, forEach, fail, catchIf } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { makeRuntime } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/FiberSet.mjs';
import { is, TaggedError, String as String$1, Number as Number$1, Struct, optional } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { runForEach } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';

Struct({
  handoff: optional(Handoff),
  /** Parent of per-server daemon runtime directories; defaults to `<state>/pty`. */
  root: optional(String$1)
});
class UnavailableError extends TaggedError()("PersistentPty.UnavailableError", {
  message: String$1
}) {
}
class RequestError extends TaggedError()("PersistentPty.RequestError", {
  message: String$1
}) {
}
class NotFoundError extends TaggedError()("PersistentPty.NotFoundError", {
  ptyID: ID$1
}) {
}
class ProcessNotFoundError extends TaggedError()(
  "PersistentPty.ProcessNotFoundError",
  { processID: Number$1 }
) {
}
class InvalidCwdError extends TaggedError()("PersistentPty.InvalidCwdError", {
  cwd: String$1,
  message: String$1
}) {
}
class Service extends Service$1()("@opencode/PersistentPty") {
}
const makeLayer = (options = {}) => effect(
  Service,
  gen(function* () {
    const bus = yield* Service$2;
    const global$1 = yield* Service$3;
    const runFork = yield* makeRuntime();
    let binary;
    const daemon = yield* makeDaemonTransport(
      options.root ?? path__default.join(global$1.state, "pty"),
      crypto.randomUUID(),
      () => binary ??= resolveBinary(global$1.bin).catch((error) => {
        binary = void 0;
        throw error;
      }),
      options.handoff
    ).pipe(mapError(unavailable));
    const removing = /* @__PURE__ */ new Set();
    const current = /* @__PURE__ */ new Map();
    const list = fn("PersistentPty.list")(function* (sessionID) {
      const response = yield* optionalRequest(daemon, { op: "list", mode: "pty" });
      if (!response) return [];
      if (response.type !== "processes") return yield* unexpected(response);
      return response.processes.map(toInfo).filter((terminal) => sessionID === void 0 || terminal.sessionID === sessionID);
    });
    const get = fn("PersistentPty.get")(function* (id) {
      const parsed = parseID(id);
      const found = parsed === void 0 ? void 0 : yield* lookup(daemon, parsed).pipe(mapError(unavailable));
      if (found?.mode !== "pty") return yield* new NotFoundError({ ptyID: id });
      return toInfo(found);
    });
    const create = fn("PersistentPty.create")(function* (sessionID, input2) {
      const cwd = path__default.resolve(input2.cwd ?? "/");
      const directory = yield* promise(
        () => stat(cwd).then(
          (info) => info.isDirectory(),
          () => false
        )
      );
      if (!directory) return yield* new InvalidCwdError({ cwd, message: `cwd is not a directory: ${cwd}` });
      const response = yield* request(
        daemon,
        {
          op: "create_pty",
          program: input2.command ?? environment(global$1.bin),
          args: input2.args,
          cwd,
          title: input2.title,
          group_id: sessionID,
          env: input2.env,
          cols: input2.cols ?? 80,
          rows: input2.rows ?? 24
        },
        true
      );
      if (response.type !== "created") return yield* unexpected(response);
      const terminal = toInfo(response.process);
      yield* bus.publish(Added, { sessionID, terminal });
      return terminal;
    });
    const command = (id, op, body) => gen(function* () {
      const terminal = yield* get(id);
      const response = yield* request(daemon, { op, id: fromID(id), ...body });
      if (response.type !== "ok") return yield* unexpected(response);
      current.set(terminal.sessionID, id);
    });
    const resize = fn("PersistentPty.resize")(
      (id, cols, rows, attachmentID) => command(id, "resize", { attachment_id: attachmentID ?? null, cols, rows })
    );
    const control = fn("PersistentPty.control")(
      (id, attachmentID, cols, rows) => command(id, "control", { attachment_id: attachmentID, cols, rows })
    );
    const input = fn("PersistentPty.input")(
      (id, attachmentID, cols, rows, data) => command(id, "input", {
        attachment_id: attachmentID,
        cols,
        rows,
        data_base64: Buffer.from(data).toString("base64")
      })
    );
    const rename = fn("PersistentPty.rename")(function* (id, title) {
      const terminal = yield* get(id);
      const response = yield* request(daemon, { op: "rename", id: fromID(id), title });
      if (response.type !== "ok") return yield* unexpected(response);
      const renamed = yield* get(id);
      yield* bus.publish(Updated, { sessionID: terminal.sessionID, terminal: renamed });
      return renamed;
    });
    const snapshot = fn("PersistentPty.snapshot")(function* (id) {
      yield* get(id);
      const response = yield* request(daemon, { op: "snapshot", id: fromID(id) });
      if (response.type !== "snapshot") return yield* unexpected(response);
      return {
        info: toInfo(response.process),
        text: response.text,
        checkpoint: Buffer.from(response.checkpoint_base64, "base64"),
        cursor: { x: response.cursor_x, y: response.cursor_y }
      };
    });
    const read = fn("PersistentPty.read")(function* (sessionID, lines) {
      if (lines !== void 0 && !is(ReadLines)(lines))
        return yield* new UnavailableError({ message: "lines must be an integer between 1 and 65535" });
      const id = current.get(sessionID);
      if (!id) return null;
      const terminal = yield* get(id).pipe(catchTag("PersistentPty.NotFoundError", () => succeed(null)));
      if (!terminal || terminal.sessionID !== sessionID) {
        if (current.get(sessionID) === id) current.delete(sessionID);
        return null;
      }
      const response = yield* request(daemon, { op: "read_rows", id: fromID(id), rows: lines });
      if (response.type !== "rows") return yield* unexpected(response);
      const info = toInfo(response.process);
      return {
        ptyID: info.id,
        title: info.title,
        cwd: info.cwd,
        foregroundProcess: info.foregroundProcess,
        screen: {
          text: response.lines.join("\n"),
          cols: info.size.cols,
          rows: info.size.rows,
          cursor: { x: response.cursor_x, y: response.cursor_y }
        }
      };
    });
    const remove = fn("PersistentPty.remove")(function* (id) {
      const terminal = yield* get(id);
      const response = yield* request(daemon, { op: "terminate", id: fromID(id) });
      if (response.type !== "ok") return yield* unexpected(response);
      if (current.get(terminal.sessionID) === id) current.delete(terminal.sessionID);
      yield* bus.publish(Removed, { sessionID: terminal.sessionID, ptyID: id });
      return void 0;
    });
    let handoffExpiresAt = 0;
    const shutdown = fn("PersistentPty.shutdown")(function* () {
      handoffExpiresAt = 0;
      const response = yield* daemon.shutdown.pipe(mapError(unavailable));
      current.clear();
      if (!response) return;
      if (response.type !== "ok") return yield* unexpected(response);
    });
    const handoff = fn("PersistentPty.handoff")(function* () {
      const prepared = yield* daemon.handoff.pipe(mapError(unavailable));
      if (prepared) handoffExpiresAt = prepared.expiresAt;
      return prepared;
    });
    const removeVisibleExit = (id) => {
      if (removing.has(id)) return;
      removing.add(id);
      runFork(
        remove(id).pipe(
          catchTags({
            "PersistentPty.NotFoundError": () => void_,
            "PersistentPty.UnavailableError": (error) => logWarning("failed to remove visible exited terminal", { id, error: error.message })
          }),
          ensuring(sync(() => removing.delete(id)))
        )
      );
    };
    const removeSession = (sessionID) => list(sessionID).pipe(
      flatMap(
        (terminals) => forEach(
          terminals,
          (terminal) => remove(terminal.id).pipe(
            catchTags({
              "PersistentPty.NotFoundError": () => void_,
              "PersistentPty.UnavailableError": (error) => logWarning("failed to remove deleted session's terminal", {
                sessionID,
                id: terminal.id,
                error: error.message
              })
            })
          ),
          { discard: true }
        )
      ),
      catchTag(
        "PersistentPty.UnavailableError",
        (error) => logWarning("failed to list deleted session's terminals", { sessionID, error: error.message })
      ),
      ensuring(sync(() => current.delete(sessionID)))
    );
    yield* bus.subscribe(Deleted).pipe(
      runForEach((event) => removeSession(event.data.sessionID)),
      forkScoped({ startImmediately: true })
    );
    const attach = fn("PersistentPty.attach")(function* (id, input2) {
      yield* get(id);
      const attachment = yield* daemon.subscribe(fromID(id), {
        ...input2,
        onEvent: (event) => {
          if (event.type === "exited") removeVisibleExit(id);
          input2.onEvent(event);
        }
      }).pipe(mapError(unavailable));
      const info = toInfo(attachment.terminal);
      if (attachment.role === "controller") current.set(info.sessionID, id);
      return {
        info,
        role: attachment.role,
        generation: attachment.generation,
        replay: attachment.replay,
        activate: attachment.activate,
        detach: attachment.detach
      };
    });
    const createPipe = fn("PersistentPty.createPipe")(function* (input2) {
      const response = yield* daemon.request(
        {
          op: "create_pipe",
          program: input2.program,
          args: input2.args,
          cwd: input2.cwd,
          env: input2.env,
          group_id: input2.groupID,
          output_path: input2.outputPath,
          metadata: input2.metadata
        },
        true
      ).pipe(mapError(pipeError));
      if (response.type !== "created") return yield* unexpectedPipe(response);
      return toPipeInfo(response.process);
    });
    const waitPipe = fn("PersistentPty.waitPipe")(function* (id) {
      return toPipeExit(yield* daemon.wait(id).pipe(mapError(pipeError)));
    });
    const getPipe = fn("PersistentPty.getPipe")(function* (id) {
      const found = yield* lookup(daemon, id).pipe(mapError(unavailable));
      if (found?.mode !== "pipe") return yield* new ProcessNotFoundError({ processID: id });
      return toPipeInfo(found);
    });
    const pipeCommand = (value) => gen(function* () {
      const response = yield* daemon.request(value).pipe(mapError(pipeError));
      if (response.type !== "ok") return yield* unexpectedPipe(response);
    });
    const signalPipe = fn("PersistentPty.signalPipe")(
      (id, signal) => pipeCommand({ op: "signal", id, signal })
    );
    const setPipeMetadata = fn("PersistentPty.setPipeMetadata")(
      (id, metadata) => pipeCommand({ op: "set_metadata", id, metadata })
    );
    const terminatePipe = fn("PersistentPty.terminatePipe")(
      (id) => pipeCommand({ op: "terminate", id })
    );
    const listPipes = fn("PersistentPty.listPipes")(function* () {
      const response = yield* daemon.requestIfRunning({ op: "list", mode: "pipe" }).pipe(mapError(pipeError));
      if (!response) return [];
      if (response.type !== "processes") return yield* unexpectedPipe(response);
      return response.processes.map(toPipeInfo);
    });
    return Service.of({
      list,
      get,
      create,
      resize,
      control,
      input,
      rename,
      snapshot,
      read,
      remove,
      shutdown,
      handoff,
      handoffPrepared: () => Date.now() < handoffExpiresAt,
      attach,
      createPipe,
      waitPipe,
      getPipe,
      signalPipe,
      setPipeMetadata,
      terminatePipe,
      listPipes
    });
  })
);
const layer = makeLayer();
const configured = (options) => makeGlobalNode({
  service: Service,
  layer: options === void 0 ? layer : makeLayer(options),
  deps: [node$1, node$2]
});
const node = configured();
const request = (daemon, value, start = false) => daemon.request(value, start).pipe(mapError(unavailable));
const optionalRequest = (daemon, value) => daemon.requestIfRunning(value).pipe(mapError(unavailable));
const lookup = (daemon, id) => daemon.requestIfRunning({ op: "get", id }).pipe(
  catchIf(
    (error) => error.kind === "request",
    () => succeed(void 0)
  ),
  flatMap((response) => {
    if (!response) return succeed(void 0);
    if (response.type !== "process")
      return fail(new Error(`unexpected opencode-pty response: ${response.type}`));
    return succeed(response.process);
  })
);
const unexpected = (response) => fail(new UnavailableError({ message: `unexpected opencode-pty response: ${response.type}` }));
const unavailable = (error) => new UnavailableError({ message: error instanceof Error ? error.message : String(error) });
const pipeError = (error) => error.kind === "request" || error.kind === "response" ? new RequestError({ message: error.message }) : new UnavailableError({ message: error.message });
const unexpectedPipe = (response) => fail(new RequestError({ message: `unexpected opencode-pty response: ${response.type}` }));
function toInfo(value) {
  if (!value.pty) throw new Error(`opencode-pty process ${value.id} is not a terminal`);
  const status = value.lifecycle.status;
  return {
    ...Info.make({
      id: toID(value.id),
      title: value.pty.title,
      command: value.command[0] || "",
      args: value.command.slice(1),
      cwd: value.cwd,
      status: status === "running" ? "running" : "exited",
      pid: value.pid ?? 0,
      ...value.lifecycle.status === "exited" ? { exitCode: value.lifecycle.exit_code ?? void 0 } : {}
    }),
    // Terminals are always created with a session ID as their group.
    sessionID: ID.make(value.group_id),
    userTitle: value.pty.user_title,
    foregroundProcess: value.pty.foreground_process,
    size: { cols: value.pty.cols, rows: value.pty.rows },
    output: { head: value.output_head, tail: value.output_tail }
  };
}
function toPipeInfo(value) {
  if (!value.pipe) throw new Error(`opencode-pty process ${value.id} is not a pipe process`);
  return {
    id: value.id,
    pid: value.pid ?? void 0,
    command: value.command,
    cwd: value.cwd,
    groupID: value.group_id,
    lifecycle: value.lifecycle.status === "exited" ? {
      status: "exited",
      exitCode: value.lifecycle.exit_code ?? void 0,
      signal: value.lifecycle.signal ?? void 0
    } : value.lifecycle,
    outputTail: value.output_tail,
    outputLines: value.pipe.output_lines,
    outputPath: value.pipe.output_path,
    outputError: value.pipe.output_error ?? void 0,
    metadata: value.pipe.metadata,
    startedAt: value.started_at,
    exitedAt: value.exited_at ?? void 0
  };
}
function toPipeExit(value) {
  return {
    exitCode: value.exit_code ?? void 0,
    signal: value.signal ?? void 0,
    finalOffset: value.final_offset,
    outputLines: value.output_lines ?? 0,
    outputError: value.output_error ?? void 0,
    exitedAt: value.exited_at
  };
}
function toID(value) {
  return ID$1.make(`pty_persistent_${value}`);
}
function parseID(value) {
  if (!value.startsWith("pty_persistent_")) return void 0;
  const parsed = Number(value.slice("pty_persistent_".length));
  return Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : void 0;
}
function fromID(value) {
  const parsed = parseID(value);
  if (parsed === void 0) throw new Error(`invalid persistent PTY ID: ${value}`);
  return parsed;
}

export { Handoff, InvalidCwdError, NotFoundError, ProcessNotFoundError, RequestError, Service, UnavailableError, configured, layer, node };
