import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import Net__default from 'node:net';
import path__default from 'node:path';
import { fn, addFinalizer, sync, tryPromise, mapError, fail, gen, map, catch as catch_, succeed, sleep, onError, as, orElseSucceed, catchCause, failCause, logWarning, ignore, try as try_, acquireUseRelease, timeoutOrElse } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { decodeUnknownEffect, fromJsonString, Struct, String as String$1, Number as Number$1, Array as ArraySchema, decodeUnknownSync, Union, Literal, Boolean, Literals, optional, NullOr, Record, Unknown } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { hasInterruptsOnly, pretty } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';
import { TaggedError } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Data.mjs';
import { seconds } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';
import { makeUnsafe } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Semaphore.mjs';

const ProtocolVersion = 9;
const MaxFrameBytes = 8 * 1024 * 1024;
const Lifecycle = Union([
  Struct({ status: Literal("running") }),
  Struct({
    status: Literal("exited"),
    exit_code: NullOr(Number$1),
    signal: optional(NullOr(String$1))
  }),
  Struct({ status: Literal("failed"), message: String$1 })
]);
const PtyInfo = Struct({
  title: String$1,
  user_title: NullOr(String$1),
  foreground_process: NullOr(String$1),
  cols: Number$1,
  rows: Number$1
});
const Metadata = Record(String$1, Unknown);
const PipeInfo = Struct({
  output_path: String$1,
  output_lines: Number$1,
  output_error: optional(NullOr(String$1)),
  metadata: Metadata
});
const ProcessInfo = Struct({
  id: Number$1,
  mode: Literals(["pty", "pipe"]),
  pid: NullOr(Number$1),
  command: ArraySchema(String$1),
  cwd: String$1,
  group_id: String$1,
  lifecycle: Lifecycle,
  output_head: Number$1,
  output_tail: Number$1,
  started_at: Number$1,
  exited_at: optional(NullOr(Number$1)),
  pty: optional(NullOr(PtyInfo)),
  pipe: optional(NullOr(PipeInfo))
});
const Registration = Struct({
  instance_id: String$1,
  pid: Number$1,
  protocol: Number$1,
  socket: String$1,
  token: String$1,
  features: ArraySchema(String$1)
});
const WireResponse = Union([
  Struct({
    type: Literal("pong"),
    instance_id: String$1,
    pid: Number$1,
    protocol: Number$1,
    features: ArraySchema(String$1)
  }),
  Struct({ type: Literal("created"), process: ProcessInfo }),
  Struct({ type: Literal("processes"), processes: ArraySchema(ProcessInfo) }),
  Struct({ type: Literal("process"), process: ProcessInfo }),
  Struct({ type: Literal("ok") }),
  Struct({ type: Literal("owned") }),
  Struct({ type: Literal("handoff"), ticket: String$1, expires_at: Number$1 }),
  Struct({
    type: Literal("snapshot"),
    process: ProcessInfo,
    text: String$1,
    checkpoint_base64: String$1,
    cursor_x: Number$1,
    cursor_y: Number$1
  }),
  Struct({
    type: Literal("rows"),
    process: ProcessInfo,
    lines: ArraySchema(String$1),
    cursor_x: Number$1,
    cursor_y: Number$1
  }),
  Struct({
    type: Literal("attached"),
    process: ProcessInfo,
    role: Literals(["controller", "observer"]),
    generation: Number$1,
    requested_offset: Number$1,
    available_offset: Number$1,
    end_offset: Number$1,
    truncated: Boolean,
    replay_base64: String$1
  }),
  Struct({
    type: Literal("resized"),
    cols: Number$1,
    rows: Number$1,
    generation: Number$1,
    checkpoint_base64: String$1
  }),
  Struct({
    type: Literal("exited"),
    exit_code: NullOr(Number$1),
    signal: optional(NullOr(String$1)),
    final_offset: Number$1,
    // Pipe processes only.
    output_lines: optional(Number$1),
    output_error: optional(NullOr(String$1)),
    exited_at: Number$1
  }),
  Struct({
    type: Literal("controller_changed"),
    attachment_id: NullOr(String$1),
    generation: Number$1
  }),
  Struct({ type: Literal("title_changed"), title: String$1 }),
  Struct({ type: Literal("foreground_process_changed"), process: NullOr(String$1) }),
  Struct({ type: Literal("error"), message: String$1 })
]);
class DaemonError extends TaggedError("PersistentPty.DaemonError") {
}
const makeDaemonTransport = fn("PersistentPty.makeDaemonTransport")(function* (root, initialID, binary = () => Promise.resolve(process.env.OPENCODE_PTY_BIN || "opencode-pty"), inherited) {
  const startup = makeUnsafe(1);
  let id = initialID;
  let registration;
  let owner;
  let closed = false;
  let incompatible;
  yield* addFinalizer(
    () => sync(() => {
      closed = true;
      owner?.socket.destroy();
    })
  );
  const claim = (current, ticket) => tryPromise({
    try: async (signal) => {
      const connection = await openOwner(current, ticket, signal);
      if (closed || signal.aborted) {
        connection.socket.destroy();
        throw new Error("PTY owner scope is closed");
      }
      owner = connection;
      registration = current;
      connection.socket.once("close", () => {
        if (owner !== connection) return;
        owner = void 0;
        registration = void 0;
      });
    },
    catch: (cause) => failure("connect", cause)
  }).pipe(
    timeoutOrElse({
      duration: seconds(5),
      orElse: () => fail(new DaemonError({ kind: "connect", message: "PTY ownership claim timed out" }))
    })
  );
  const discover = fn("PersistentPty.daemon.discover")(function* (directory = path__default.join(root, id)) {
    const value = yield* tryPromise({
      try: () => readFile(path__default.join(directory, "service.json"), "utf8"),
      catch: (cause) => failure("connect", cause)
    });
    const decoded = yield* decodeUnknownEffect(fromJsonString(Registration))(value).pipe(
      mapError((cause) => failure("protocol", cause))
    );
    if (decoded.protocol !== ProtocolVersion)
      return yield* fail(
        new DaemonError({
          kind: "protocol",
          message: `opencode-pty protocol mismatch: daemon=${decoded.protocol}, client=${ProtocolVersion}`,
          pid: decoded.pid
        })
      );
    const response = yield* oneShot(decoded, { op: "ping" });
    if (response.type !== "pong" || response.instance_id !== decoded.instance_id || response.pid !== decoded.pid || response.protocol !== ProtocolVersion)
      return yield* fail(new DaemonError({ kind: "protocol", message: "opencode-pty registration mismatch" }));
    return decoded;
  });
  const spawnDaemon = fn("PersistentPty.daemon.spawn")(function* () {
    const executable = yield* tryPromise({ try: binary, catch: (cause) => failure("spawn", cause) });
    const child = yield* tryPromise({
      try: () => new Promise((resolve, reject) => {
        const child2 = spawn(executable, ["daemon", "--runtime-dir", root, "--name", id], {
          detached: true,
          windowsHide: true,
          stdio: "ignore"
        });
        child2.once("spawn", () => {
          child2.unref();
          resolve(child2);
        });
        child2.once("error", reject);
      }),
      catch: (cause) => failure("spawn", cause)
    });
    return yield* gen(function* () {
      const deadline = Date.now() + 5e3;
      let last;
      while (Date.now() < deadline && child.exitCode === null && child.signalCode === null) {
        const found = yield* discover().pipe(
          map((value) => ({ value })),
          catch_((error) => {
            if (error.kind === "protocol" && error.pid !== void 0 && error.pid === child.pid) {
              incompatible = error;
              return fail(error);
            }
            last = error;
            return succeed(void 0);
          })
        );
        if (found) {
          yield* claim(found.value);
          return found.value;
        }
        yield* sleep(50);
      }
      return yield* fail(
        last ?? new DaemonError({ kind: "connect", message: "opencode-pty did not become ready" })
      );
    }).pipe(
      onError(
        () => sync(() => {
          child.kill("SIGTERM");
        })
      )
    );
  });
  const start = () => spawnDaemon().pipe(
    catch_(
      (error) => gen(function* () {
        if (error.kind === "spawn" || error === incompatible) return yield* fail(error);
        yield* logWarning("Starting opencode-pty in a fresh runtime directory", { cause: error.message });
        abandon();
        return yield* spawnDaemon();
      })
    )
  );
  const abandon = () => {
    owner?.socket.destroy();
    owner = void 0;
    registration = void 0;
    id = crypto.randomUUID();
  };
  const connect = fn("PersistentPty.daemon.connect")(function* (shouldStart) {
    if (closed) return yield* fail(new DaemonError({ kind: "connect", message: "PTY owner scope is closed" }));
    if (registration) return registration;
    return yield* startup.withPermit(
      gen(function* () {
        if (registration) return registration;
        const found = yield* discover().pipe(
          catch_((error) => {
            if (shouldStart && error.kind === "connect") return incompatible ? fail(incompatible) : start();
            return fail(error);
          })
        );
        if (!owner) yield* claim(found);
        registration = found;
        return found;
      })
    );
  });
  const withRegistration = (shouldStart, run) => gen(function* () {
    const current = yield* connect(shouldStart);
    return yield* run(current).pipe(
      catch_((error) => {
        if (error.kind === "registration" && registration === current) registration = void 0;
        return fail(error);
      })
    );
  });
  const attempt = fn("PersistentPty.daemon.request-attempt")(
    (value, shouldStart) => withRegistration(shouldStart, (current) => oneShot(current, value))
  );
  const request = fn("PersistentPty.daemon.request")(function* (value, shouldStart = false) {
    return yield* attempt(value, shouldStart).pipe(
      catch_((error) => {
        if (error.kind === "registration") return attempt(value, shouldStart);
        if (error.kind !== "connect") return fail(error);
        registration = void 0;
        if (!shouldStart) return fail(error);
        return attempt(value, true);
      })
    );
  });
  const requestIfRunning = (value) => request(value).pipe(
    catch_((error) => error.kind === "connect" ? succeed(void 0) : fail(error))
  );
  const wait = fn("PersistentPty.daemon.wait")(function* (processID) {
    const attempt2 = withRegistration(
      false,
      (current) => tryPromise({
        try: (signal) => waitPromise(current, processID, signal),
        catch: (cause) => cause instanceof DaemonError ? cause : failure("connect", cause)
      })
    );
    return yield* attempt2.pipe(catch_((error) => error.kind === "registration" ? attempt2 : fail(error)));
  });
  const shutdown = gen(function* () {
    const response = yield* requestIfRunning({ op: "shutdown" });
    registration = void 0;
    if (!response) return void 0;
    const deadline = Date.now() + 5e3;
    while (Date.now() < deadline) {
      const running = yield* discover().pipe(
        as(true),
        orElseSucceed(() => false)
      );
      if (!running) return response;
      yield* sleep(50);
    }
    return yield* fail(new DaemonError({ kind: "connect", message: "opencode-pty did not stop" }));
  });
  const handoff = startup.withPermit(
    gen(function* () {
      const current = owner;
      const registered = registration;
      if (!current || !registered) return null;
      const response = yield* tryPromise({
        try: (signal) => current.exchange({ op: "prepare_handoff" }, signal),
        catch: (cause) => failure("response", cause)
      }).pipe(
        timeoutOrElse({
          duration: seconds(5),
          orElse: () => fail(new DaemonError({ kind: "response", message: "PTY handoff preparation timed out" }))
        })
      );
      if (response.type !== "handoff")
        return yield* fail(new DaemonError({ kind: "protocol", message: "Expected PTY handoff ticket" }));
      return {
        directory: path__default.join(root, id),
        instanceID: registered.instance_id,
        ticket: response.ticket,
        expiresAt: response.expires_at
      };
    })
  );
  const subscribe = fn("PersistentPty.daemon.subscribe")(function* (terminalID, input) {
    const attempt2 = withRegistration(
      false,
      (current) => tryPromise({
        try: () => subscribePromise(current, terminalID, input),
        catch: (cause) => cause instanceof DaemonError ? cause : failure("connect", cause)
      })
    );
    return yield* attempt2.pipe(catch_((error) => error.kind === "registration" ? attempt2 : fail(error)));
  });
  if (inherited) {
    let found;
    yield* gen(function* () {
      if (inherited.expiresAt <= Date.now())
        return yield* fail(new DaemonError({ kind: "registration", message: "PTY restart handoff expired" }));
      id = path__default.basename(inherited.directory);
      found = yield* discover(inherited.directory);
      if (found.instance_id !== inherited.instanceID)
        return yield* fail(new DaemonError({ kind: "registration", message: "PTY restart daemon changed" }));
      yield* claim(found, inherited.ticket);
    }).pipe(
      catchCause(
        (cause) => gen(function* () {
          if (hasInterruptsOnly(cause)) return yield* failCause(cause);
          yield* logWarning("Discarding PTY restart handoff; persistent terminals will start fresh", {
            cause: pretty(cause)
          });
          if (found) yield* oneShot(found, { op: "shutdown" }).pipe(ignore);
          abandon();
        })
      )
    );
  }
  return { request, requestIfRunning, wait, shutdown, handoff, subscribe };
});
async function openOwner(registration, ticket, signal) {
  const socket = Net__default.createConnection({ path: registration.socket });
  const frames = decoder(socket);
  const abort = () => socket.destroy();
  signal.addEventListener("abort", abort, { once: true });
  const exchange = async (request, signal2) => {
    if (signal2.aborted) throw new Error("PTY ownership request interrupted");
    signal2.addEventListener("abort", abort, { once: true });
    try {
      socket.write(encode({ token: registration.token, request }));
      const frame = await frames.next();
      if (frame.done) throw new Error("PTY daemon closed its ownership connection");
      const response = decode(frame.value);
      if (response.type === "error") throw new Error(response.message);
      return response;
    } finally {
      signal2.removeEventListener("abort", abort);
    }
  };
  try {
    await new Promise((resolve, reject) => {
      socket.once("connect", resolve);
      socket.once("error", reject);
      socket.once("close", () => reject(new Error("PTY ownership connection closed")));
    });
    const response = await exchange({ op: "own", instance_id: registration.instance_id, ticket }, signal);
    if (response.type !== "owned") throw new Error("PTY daemon does not support server ownership");
    socket.unref();
    return { socket, exchange };
  } catch (error) {
    socket.destroy();
    throw error;
  } finally {
    signal.removeEventListener("abort", abort);
  }
}
const oneShot = fn("PersistentPty.daemon.oneShot")(function* (registration, request) {
  const payload = yield* try_({
    try: () => encode({ token: registration.token, request }),
    catch: (cause) => failure("protocol", cause)
  });
  let dispatched = false;
  return yield* acquireUseRelease(
    tryPromise({
      try: (signal) => new Promise((resolve, reject) => {
        const socket = Net__default.createConnection({ path: registration.socket, signal });
        socket.once("connect", () => resolve(socket));
        socket.once("error", reject);
      }),
      catch: (cause) => failure("connect", cause)
    }),
    (socket) => gen(function* () {
      yield* try_({
        try: () => {
          dispatched = true;
          socket.write(payload);
        },
        catch: (cause) => failure("response", cause)
      });
      const first = yield* tryPromise({
        try: async (signal) => {
          const frames = decoder(socket);
          const abort = () => socket.destroy();
          signal.addEventListener("abort", abort, { once: true });
          try {
            const frame = await frames.next();
            if (frame.done) throw new Error("opencode-pty closed without response");
            return frame.value;
          } finally {
            signal.removeEventListener("abort", abort);
          }
        },
        catch: (cause) => failure("response", cause)
      });
      const response = yield* try_({
        try: () => decode(first),
        catch: (cause) => failure("response", cause)
      });
      if (response.type === "error") return yield* fail(responseError(response.message));
      return response;
    }),
    (socket) => sync(() => socket.destroy())
  ).pipe(
    timeoutOrElse({
      duration: seconds(5),
      orElse: () => fail(
        new DaemonError({
          kind: dispatched ? "response" : "connect",
          message: "opencode-pty request timed out"
        })
      )
    })
  );
});
async function subscribePromise(registration, id, input) {
  const socket = Net__default.createConnection(registration.socket);
  const frames = decoder(socket);
  try {
    await new Promise((resolve, reject) => {
      socket.once("connect", resolve);
      socket.once("error", reject);
    });
    socket.write(
      encode({
        token: registration.token,
        request: {
          op: "subscribe",
          id,
          offset: input.cursor,
          attachment_id: input.attachmentID,
          role: input.role,
          takeover: input.takeover ?? false
        }
      })
    );
    const initial = await frames.next();
    if (initial.done) throw new Error("opencode-pty closed before attachment");
    const response = decode(initial.value);
    if (response.type === "error") throw responseError(response.message);
    if (response.type !== "attached") throw new Error(`unexpected opencode-pty response: ${response.type}`);
    let detached = false;
    const pump = async () => {
      try {
        for await (const frame of frames) {
          if (frame[0] === 0) {
            if (frame.length < 17) throw new Error("invalid opencode-pty output frame");
            input.onEvent({
              type: "output",
              start: Number(frame.readBigUInt64BE(1)),
              end: Number(frame.readBigUInt64BE(9)),
              data: frame.subarray(17)
            });
            continue;
          }
          const event = decode(frame);
          if (event.type === "resized")
            input.onEvent({
              type: "resized",
              cols: event.cols,
              rows: event.rows,
              generation: event.generation,
              checkpoint: Buffer.from(event.checkpoint_base64, "base64")
            });
          if (event.type === "controller_changed")
            input.onEvent({
              type: "controller_changed",
              attachmentID: event.attachment_id ?? void 0,
              generation: event.generation
            });
          if (event.type === "title_changed") input.onEvent({ type: "title_changed", title: event.title });
          if (event.type === "foreground_process_changed")
            input.onEvent({ type: "foreground_process_changed", process: event.process });
          if (event.type === "exited") {
            input.onEvent({
              type: "exited",
              exitCode: event.exit_code ?? void 0,
              finalOffset: event.final_offset
            });
            return;
          }
        }
      } finally {
        if (!detached) input.onEnd();
      }
    };
    let activated = false;
    return {
      terminal: response.process,
      role: response.role,
      generation: response.generation,
      replay: {
        requestedOffset: response.requested_offset,
        availableOffset: response.available_offset,
        endOffset: response.end_offset,
        truncated: response.truncated,
        data: Buffer.from(response.replay_base64, "base64")
      },
      activate() {
        if (activated || detached) return;
        activated = true;
        void pump().catch(() => {
        });
      },
      detach() {
        if (detached) return;
        detached = true;
        socket.destroy();
      }
    };
  } catch (error) {
    socket.destroy();
    throw error;
  }
}
async function waitPromise(registration, id, signal) {
  const socket = Net__default.createConnection({ path: registration.socket });
  const abort = () => socket.destroy();
  signal.addEventListener("abort", abort, { once: true });
  try {
    await new Promise((resolve, reject) => {
      socket.once("connect", resolve);
      socket.once("error", reject);
    });
    socket.write(encode({ token: registration.token, request: { op: "wait", id } }));
    const frame = await decoder(socket).next();
    if (frame.done) throw failure("connect", "opencode-pty closed before the process exited");
    const response = decode(frame.value);
    if (response.type === "error") throw responseError(response.message);
    if (response.type !== "exited") throw failure("response", `unexpected opencode-pty response: ${response.type}`);
    return response;
  } finally {
    signal.removeEventListener("abort", abort);
    socket.destroy();
  }
}
function encode(value) {
  const payload = Buffer.from(JSON.stringify(value));
  if (payload.length > MaxFrameBytes) throw new Error("opencode-pty frame too large");
  const output = Buffer.allocUnsafe(payload.length + 4);
  output.writeUInt32BE(payload.length);
  payload.copy(output, 4);
  return output;
}
async function* decoder(socket) {
  let pending = Buffer.alloc(0);
  for await (const value of socket) {
    const chunk = Buffer.isBuffer(value) ? value : Buffer.from(value);
    pending = pending.length === 0 ? chunk : Buffer.concat([pending, chunk]);
    while (pending.length >= 4) {
      const length = pending.readUInt32BE(0);
      if (length > MaxFrameBytes) throw new Error("opencode-pty frame too large");
      if (pending.length < length + 4) break;
      yield pending.subarray(4, length + 4);
      pending = pending.subarray(length + 4);
    }
  }
  if (pending.length !== 0) throw new Error("opencode-pty truncated frame");
}
const decodeWireResponse = decodeUnknownSync(fromJsonString(WireResponse));
function decode(payload) {
  return decodeWireResponse(Buffer.from(payload).toString("utf8"));
}
function responseError(message) {
  return new DaemonError({ kind: message === "authentication failed" ? "registration" : "request", message });
}
function failure(kind, cause) {
  return new DaemonError({ kind, message: cause instanceof Error ? cause.message : String(cause) });
}

export { DaemonError, Metadata, ProcessInfo, WireResponse, makeDaemonTransport };
