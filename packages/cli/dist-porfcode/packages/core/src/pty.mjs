import * as Pty from "./pty.mjs";
import { makeLocationNode } from '../../util/src/effect/app-node.mjs';
import { Event, ID as ID$1 } from '../../schema/src/pty.mjs';
import { node as node$1, Service as Service$1 } from './bus.mjs';
import { node as node$3, Service as Service$3 } from './environment/host.mjs';
import '../../util/src/process.mjs';
import './environment/files.mjs';
import { node as node$2, Service as Service$2 } from './environment/environment.mjs';
import { node as node$4, Service as Service$4 } from './location.mjs';
import { node as node$5, Service as Service$5, login } from './shell/select.mjs';
import { lazy } from './util/lazy.mjs';
import { effect, succeed } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, context, addFinalizer, sync, fn, fnUntraced, logInfo, promise, runForkWith, fail, succeed as succeed$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Service as Service$6 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { TaggedError, String } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const BUFFER_LIMIT = 1024 * 1024 * 2;
const EXITED_LIMIT = 25;
const pty = lazy(() => import('./pty/pty.node.mjs'));
const ID = ID$1;
class NotFoundError extends TaggedError()("Pty.NotFoundError", {
  ptyID: ID
}) {
}
class ExitedError extends TaggedError()("Pty.ExitedError", {
  ptyID: ID
}) {
}
class UnavailableError extends TaggedError()("Pty.UnavailableError", {
  message: String
}) {
}
class Service extends Service$6()("@opencode/Pty") {
}
const layer = effect(
  Service,
  gen(function* () {
    const bus = yield* Service$1;
    const environment = yield* Service$2;
    const host = yield* Service$3;
    const location$1 = yield* Service$4;
    const shell = yield* Service$5;
    const context$1 = yield* context();
    const runFork = runForkWith(context$1);
    const sessions = /* @__PURE__ */ new Map();
    const exitOrder = [];
    function notifyEnd(session, event) {
      for (const subscriber of session.subscribers.values()) {
        if (!subscriber.active) {
          subscriber.end = event;
          continue;
        }
        try {
          subscriber.onEnd(event);
        } catch {
        }
      }
      session.subscribers.clear();
    }
    function teardown(session) {
      for (const listener of session.listeners) listener.dispose();
      session.listeners.length = 0;
      if (session.info.status === "running") {
        try {
          session.process.kill();
        } catch {
        }
      }
      notifyEnd(session, {});
    }
    yield* addFinalizer(
      () => sync(() => {
        for (const session of sessions.values()) teardown(session);
        sessions.clear();
        exitOrder.length = 0;
      })
    );
    const requireSession = fn("Pty.requireSession")(function* (id) {
      const session = sessions.get(id);
      if (!session) return yield* new NotFoundError({ ptyID: id });
      return session;
    });
    const removeSession = fnUntraced(function* (id) {
      const session = sessions.get(id);
      if (!session) return;
      sessions.delete(id);
      const index = exitOrder.indexOf(id);
      if (index !== -1) exitOrder.splice(index, 1);
      yield* logInfo("removing session", { id });
      teardown(session);
      yield* bus.publish(Event.Deleted, { id: session.info.id });
    });
    const remove = fn("Pty.remove")(function* (id) {
      yield* requireSession(id);
      yield* removeSession(id);
    });
    const list = fn("Pty.list")(function* () {
      return Array.from(sessions.values()).map((session) => session.info);
    });
    const get = fn("Pty.get")(function* (id) {
      return (yield* requireSession(id)).info;
    });
    const create = fn("Pty.create")(function* (input) {
      if (!host.available)
        return yield* new UnavailableError({ message: "PTY sessions are not available in this runtime" });
      if (!environment.local)
        return yield* new UnavailableError({ message: "PTY sessions are not available for this location" });
      const id = ID.ascending();
      const command = input.command || (yield* shell.resolve({ priority: "config" }));
      const args = login(command) ? [...input.args ?? [], "-l"] : [...input.args ?? []];
      const cwd = input.cwd || location$1.directory;
      const env = {
        ...process.env,
        ...input.env,
        TERM: "xterm-256color",
        OPENCODE_TERMINAL: "1"
      };
      if (process.platform === "win32") {
        env.LC_ALL = "C.UTF-8";
        env.LC_CTYPE = "C.UTF-8";
        env.LANG = "C.UTF-8";
      }
      yield* logInfo("creating session", { id, cmd: command, args, cwd });
      const { spawn } = yield* promise(() => pty());
      const proc = yield* sync(() => spawn(command, args, { name: "xterm-256color", cwd, env }));
      const info = {
        id,
        title: input.title || `Terminal ${id.slice(-4)}`,
        command,
        args,
        cwd,
        status: "running",
        pid: proc.pid
      };
      const session = {
        info,
        process: proc,
        buffer: "",
        cursor: 0,
        subscribers: /* @__PURE__ */ new Map(),
        listeners: []
      };
      sessions.set(id, session);
      session.listeners.push(
        proc.onData((chunk) => {
          session.cursor += chunk.length;
          for (const [token, subscriber] of session.subscribers.entries()) {
            if (!subscriber.active) {
              subscriber.pending.push(chunk);
              continue;
            }
            try {
              subscriber.onData(chunk);
            } catch {
              session.subscribers.delete(token);
            }
          }
          session.buffer += chunk;
          if (session.buffer.length <= BUFFER_LIMIT) return;
          session.buffer = session.buffer.slice(session.buffer.length - BUFFER_LIMIT);
        }),
        proc.onExit(({ exitCode }) => {
          if (session.info.status === "exited") return;
          session.info.status = "exited";
          session.info.exitCode = exitCode;
          notifyEnd(session, { exitCode });
          exitOrder.push(id);
          runFork(
            gen(function* () {
              yield* logInfo("session exited", { id, exitCode });
              yield* bus.publish(Event.Exited, { id, exitCode });
              while (exitOrder.length > EXITED_LIMIT) {
                const oldest = exitOrder[0];
                if (!oldest) break;
                yield* removeSession(oldest);
              }
            })
          );
        })
      );
      yield* bus.publish(Event.Created, { info });
      return info;
    });
    const update = fn("Pty.update")(function* (id, input) {
      const session = yield* requireSession(id);
      if (input.title) session.info.title = input.title;
      if (input.size && session.info.status === "running") session.process.resize(input.size.cols, input.size.rows);
      yield* bus.publish(Event.Updated, { info: session.info });
      return session.info;
    });
    const write = fn("Pty.write")(function* (id, data) {
      const session = yield* requireSession(id);
      if (session.info.status === "running") session.process.write(data);
    });
    const attach = fn("Pty.attach")(function* (id, input) {
      const session = yield* requireSession(id);
      if (session.info.status !== "running") return yield* new ExitedError({ ptyID: id });
      yield* logInfo("client attached to session", { id, directory: location$1.directory });
      const token = {};
      const subscriber = {
        onData: input.onData,
        onEnd: input.onEnd,
        active: false,
        detached: false,
        pending: []
      };
      session.subscribers.set(token, subscriber);
      const end = session.cursor;
      const from = input.cursor === -1 ? end : input.cursor !== void 0 && Number.isSafeInteger(input.cursor) ? Math.max(0, input.cursor) : 0;
      return {
        replay: session.buffer.slice(Math.max(0, from - (end - session.buffer.length))),
        cursor: end,
        write: (data) => {
          if (session.info.status === "running") session.process.write(data);
        },
        activate: () => {
          if (subscriber.active || subscriber.detached) return;
          subscriber.active = true;
          try {
            for (const chunk of subscriber.pending) subscriber.onData(chunk);
            subscriber.pending.length = 0;
            if (subscriber.end) subscriber.onEnd(subscriber.end);
          } catch {
            session.subscribers.delete(token);
          }
        },
        detach: () => {
          subscriber.detached = true;
          subscriber.pending.length = 0;
          subscriber.end = void 0;
          session.subscribers.delete(token);
        }
      };
    });
    return Service.of({ list, get, create, update, remove, write, attach });
  })
);
succeed(
  Service,
  Service.of({
    list: () => succeed$1([]),
    get: (ptyID) => fail(new NotFoundError({ ptyID })),
    create: () => fail(new UnavailableError({ message: "PTY sessions are not available in this runtime" })),
    update: (ptyID) => fail(new NotFoundError({ ptyID })),
    remove: (ptyID) => fail(new NotFoundError({ ptyID })),
    write: (ptyID) => fail(new NotFoundError({ ptyID })),
    attach: (ptyID) => fail(new NotFoundError({ ptyID }))
  })
);
const node = makeLocationNode({
  service: Service,
  layer,
  deps: [node$1, node$2, node$3, node$4, node$5]
});

export { Event, ExitedError, ID, NotFoundError, Service, UnavailableError, node };
