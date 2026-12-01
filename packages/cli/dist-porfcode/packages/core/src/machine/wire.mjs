import * as MachineWire from "./wire.mjs";
import { FileType } from '../environment/files.mjs';
import { String, brand, Literals, Int, isGreaterThanOrEqualTo, Struct, Finite, Literal, optionalKey, Array as ArraySchema, Union, Null, isPattern, isBetween, Uint8ArrayFromBase64, optional, Boolean, Record, NullOr } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Bytes = Uint8ArrayFromBase64;
const ProcessID = String.pipe(brand("Machine.ProcessID"));
const Instance = String.pipe(brand("Machine.Instance"));
const Signal = Literals(["SIGTERM", "SIGKILL", "SIGINT"]);
const NonNegativeInt = Int.check(isGreaterThanOrEqualTo(0));
const FileInfo = Struct({ type: FileType, size: NonNegativeInt, mtimeMs: Finite });
const exit = { type: Literal("exit"), id: ProcessID, bytes: NonNegativeInt };
const fs = { type: Literal("fs"), req: NonNegativeInt };
const PeerLink = String.pipe(brand("Machine.PeerLink"));
const listed = { id: ProcessID, pid: NonNegativeInt, bytes: NonNegativeInt };
const Hello = Struct({
  type: Literal("hello"),
  /** The version of the messages after the handshake: a home that does not know a worker's version ends the connection. */
  protocol: Literal(3),
  /** Node's name for the worker's OS: `win32` gives the machine Windows path rules. */
  os: String,
  arch: String,
  /**
   * The worker's home directory, where `~` in a path on this machine starts: an absolute POSIX path, or on Windows a
   * drive (`C:\Users\kit`, `C:/Users/kit`) or UNC (`\\server\share`) path.
   */
  home: String.check(isPattern(/^(?:\/|[A-Za-z]:[\\/]|\\\\[^\\/]+[\\/]+[^\\/]+)/)),
  /** The shell every command on this machine runs under, such as `pwsh`. A worker that names none runs `sh`. */
  shell: optionalKey(String),
  /** Made once per worker process start: a new value means every process the worker held is gone. */
  instance: Instance,
  processes: ArraySchema(
    Union([
      Struct({ ...listed, state: Literal("running") }),
      Struct({ ...listed, state: Literal("exited"), code: Int }),
      Struct({ ...listed, state: Literal("exited"), code: Null, signal: String })
    ])
  ),
  /** The peer links that are up: they outlive the worker's connection to the home. */
  links: optionalKey(ArraySchema(PeerLink))
});
const Token = String;
const Port = Int.check(isBetween({ minimum: 1, maximum: 65535 }));
const peer = { req: NonNegativeInt };
const FromWorker = Union([
  Hello,
  Struct({ type: Literal("started"), id: ProcessID, pid: NonNegativeInt }),
  /** A start, attach or kill that could not be done. */
  Struct({
    type: Literal("failed"),
    id: ProcessID,
    request: Literals(["start", "attach", "kill"]),
    message: String
  }),
  /** `offset` is the position of the first byte of `data` in the process's merged stdout and stderr. */
  Struct({
    type: Literal("output"),
    id: ProcessID,
    offset: NonNegativeInt,
    stream: Literals(["stdout", "stderr"]),
    data: Bytes
  }),
  Struct({ type: Literal("stdin"), id: ProcessID, req: NonNegativeInt, ok: Literal(true) }),
  Struct({
    type: Literal("stdin"),
    id: ProcessID,
    req: NonNegativeInt,
    ok: Literal(false),
    message: String
  }),
  Struct({ ...exit, code: Int }),
  Struct({ ...exit, code: Null, signal: String }),
  Struct({
    ...fs,
    ok: Literal(true),
    result: Union([
      Null,
      FileInfo,
      ArraySchema(Struct({ name: String, type: FileType })),
      Struct({ info: FileInfo, bytes: Bytes })
    ])
  }),
  Struct({
    ...fs,
    ok: Literal(false),
    error: Union([
      Struct({ kind: Literals(["not_found", "failed"]), message: String }),
      Struct({ kind: Literal("wrong_kind"), message: String, actual: FileType })
    ])
  }),
  /** The one answer to each peer request, with its `req`. */
  Struct({ type: Literal("peer"), ...peer, ok: Literal(true) }),
  Struct({ type: Literal("peer"), ...peer, ok: Literal(false), message: String }),
  /** A link that was up ended, on either side. */
  Struct({ type: Literal("peer-closed"), link: PeerLink })
]);
const FileCall = Union([
  Struct({ ...fs, call: Literals(["stat", "list", "remove", "mkdir"]), path: String }),
  Struct({
    ...fs,
    call: Literal("read"),
    path: String,
    range: optional(Struct({ offset: NonNegativeInt, length: NonNegativeInt }))
  }),
  Struct({ ...fs, call: Literals(["write", "append"]), path: String, bytes: Bytes }),
  Struct({ ...fs, call: Literal("move"), from: String, to: String })
]);
const PeerCall = Union([
  /** Accepts one connection from `key` naming `link`. Answered once it is up, or after 30 seconds without one. */
  Struct({ type: Literal("peer-accept"), ...peer, link: PeerLink, key: String }),
  /** Dials `key` and names `link`. Answered once the other worker accepted. */
  Struct({ type: Literal("peer-connect"), ...peer, link: PeerLink, key: String }),
  /** Takes one file presenting `token` on `link` and writes it to `path` atomically. Answered once it is written. */
  Struct({ type: Literal("peer-receive"), ...peer, link: PeerLink, token: Token, path: String }),
  /** Sends the file at `path` on `link` with `token`. Answered once the other worker wrote it. */
  Struct({ type: Literal("peer-send"), ...peer, link: PeerLink, token: Token, path: String }),
  /** Connects each stream presenting `token` on `link` to its own `127.0.0.1:port`. */
  Struct({ type: Literal("peer-allow"), ...peer, link: PeerLink, token: Token, port: Port }),
  /** Listens on `127.0.0.1:port` and carries each connection over `link` with `token`. */
  Struct({ type: Literal("peer-forward"), ...peer, link: PeerLink, token: Token, port: Port }),
  /** Ends the grant or listener of `token`: a pending receive fails. */
  Struct({ type: Literal("peer-revoke"), ...peer, token: Token }),
  Struct({ type: Literal("peer-close"), ...peer, link: PeerLink })
]);
const ToWorker = Union([
  /** Starts the process and attaches to its output from byte 0. */
  Struct({
    type: Literal("start"),
    id: ProcessID,
    argv: ArraySchema(String),
    cwd: String,
    /** Set over the worker's own environment. */
    env: Record(String, String),
    stdin: Boolean
  }),
  /** Acknowledged after writing to the OS pipe. Null closes it; never replayed. */
  Struct({ type: Literal("stdin"), id: ProcessID, req: NonNegativeInt, data: NullOr(Bytes) }),
  /** Sends output from byte `from` on, then the exit once every byte is sent. Replaces an earlier attach. */
  Struct({ type: Literal("attach"), id: ProcessID, from: NonNegativeInt }),
  Struct({ type: Literal("kill"), id: ProcessID, signal: Signal }),
  /** Sent once the home has the process's exit: the worker may forget the process and its output. */
  Struct({ type: Literal("release"), id: ProcessID }),
  FileCall,
  PeerCall
]);

export { FileCall, FromWorker, Hello, Instance, PeerCall, PeerLink, ProcessID, Signal, ToWorker };
