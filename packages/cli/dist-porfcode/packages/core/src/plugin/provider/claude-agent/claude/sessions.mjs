import * as ClaudeSessions from "./sessions.mjs";
import '../../../../../../../_virtual/index77.mjs';
import { isLoggedIn, loginMessage } from './probe.mjs';
import { withoutDefaultFolder, session } from './query-options.mjs';
import { start } from './session.mjs';
import { make } from '../sync/record.mjs';
import { build } from '../sync/checkpoints.mjs';
import { boundary, decide } from '../sync/decide.mjs';
import { content } from '../sync/catch-up.mjs';
import { content as content$1 } from '../language-model/convert-to-claude-message.mjs';
import { make as make$1 } from '../tools/pending.mjs';
import { original, PREFIX } from '../tools/names.mjs';
import { collect } from '../tools/result.mjs';
import { fn, uninterruptible, ensuring, sync, sleep, andThen, catch as catch_, logWarning, forkDetach, addFinalizer, gen, uninterruptibleMask, fail, timeoutOrElse, onError, ignore, orDie, onInterrupt, withFiber, succeed, tryPromise, try as try_ } from '../../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { interrupt } from '../../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Fiber.mjs';
import { makeUnsafe } from '../../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Semaphore.mjs';

const HANDOVER_MS = 1e4;
const IDLE_MS = 5 * 6e4;
const launch = (request) => JSON.stringify([request.maxOutputTokens, request.connection, request.system, request.tools]);
const toError = (error) => error instanceof Error ? error : new Error(String(error));
const attempt = (run) => tryPromise({ try: run, catch: toError });
const attemptSync = (run) => try_({ try: run, catch: toError });
function registry() {
  const entries = /* @__PURE__ */ new Map();
  const temporary = /* @__PURE__ */ new Set();
  let owners = 0;
  let handover;
  const interrupt$1 = fn("ClaudeSessions.interrupt")(function* (entry) {
    const process = entry.process;
    if (!process) return;
    yield* attempt(() => process.session.interrupt());
    process.pending.clear();
    process.waiting = void 0;
  }, uninterruptible);
  const stop = fn("ClaudeSessions.stop")(function* (entry) {
    const process = entry.process;
    if (!process) return;
    yield* attempt(() => process.session.stop()).pipe(
      ensuring(
        sync(() => {
          process.pending.clear();
          entry.process = void 0;
        })
      )
    );
  }, uninterruptible);
  const armIdle = fn("ClaudeSessions.armIdle")(function* (entry, delay = IDLE_MS) {
    if (entry.idle) yield* interrupt(entry.idle);
    entry.idle = yield* sleep(delay).pipe(
      andThen(entry.lock.withPermit(stop(entry))),
      catch_((error) => logWarning(error)),
      forkDetach
    );
  });
  const closeEntry = fn("ClaudeSessions.closeEntry")(function* (entry) {
    if (entry.active) yield* interrupt(entry.active);
    if (entry.idle) yield* interrupt(entry.idle);
    yield* entry.lock.withPermit(stop(entry)).pipe(catch_((error) => logWarning(error)));
  });
  const closeEntries = fn("ClaudeSessions.closeEntries")(function* () {
    for (const entry of [...entries.values(), ...temporary]) yield* closeEntry(entry);
    entries.clear();
  });
  const cancelHandover = fn("ClaudeSessions.cancelHandover")(function* () {
    if (!handover) return;
    yield* interrupt(handover);
    handover = void 0;
  });
  const close = fn("ClaudeSessions.close")(function* () {
    yield* cancelHandover();
    yield* closeEntries();
  });
  const attach = fn("ClaudeSessions.attach")(function* (input) {
    const records = make(input.storage);
    owners++;
    yield* cancelHandover();
    yield* addFinalizer(
      () => gen(function* () {
        owners--;
        if (owners !== 0) return;
        if (entries.size === 0 && temporary.size === 0) return;
        handover = yield* sleep(HANDOVER_MS).pipe(andThen(closeEntries()), forkDetach);
      })
    );
    const open = fn("ClaudeSessions.open")(function* (entry, request) {
      const starting = !entry.process;
      const opened = yield* uninterruptibleMask(
        (restore) => gen(function* () {
          if (!entry.process) {
            const executable = input.io.which();
            if (!executable) {
              yield* input.status.report({ type: "missing" });
              return yield* fail(new Error("Install Claude Code and run `claude auth login` first"));
            }
            const pending = make$1();
            const session$1 = yield* attempt(
              async () => start(
                await session({
                  executable,
                  io: input.io,
                  connection: request.connection,
                  directory: input.directory,
                  model: request.model,
                  effort: request.effort,
                  maxOutputTokens: request.maxOutputTokens,
                  system: request.system,
                  tools: request.tools,
                  pending,
                  persist: request.sessionID !== void 0,
                  resume: entry.record?.claudeSessionID
                })
              )
            );
            entry.process = { session: session$1, pending, model: request.model, effort: request.effort, launch: launch(request) };
          }
          const process2 = entry.process;
          const probe = yield* restore(
            attempt(() => process2.session.ready).pipe(
              timeoutOrElse({
                duration: "60 seconds",
                orElse: () => fail(new Error("claude did not start within 60 seconds"))
              })
            )
          ).pipe(onError(() => stop(entry).pipe(ignore)));
          return { process: process2, probe };
        })
      );
      const process = opened.process;
      if (starting) {
        const configDir = request.connection?.CLAUDE_CONFIG_DIR;
        yield* input.status.report({ type: "ready", probe: opened.probe, configDir, fromChat: true });
        if (!isLoggedIn(opened.probe.account)) {
          yield* stop(entry);
          return yield* fail(new Error(loginMessage(configDir)));
        }
      }
      if (process.model !== request.model) {
        yield* attempt(() => process.session.setModel(request.model));
        process.model = request.model;
      }
      if (process.effort !== request.effort) {
        yield* attempt(() => process.session.setEffort(request.effort));
        process.effort = request.effort;
      }
      return process;
    });
    const turn = fn("ClaudeSessions.turn")(function* (entry, request, start, continuation) {
      const content$2 = yield* attemptSync(() => {
        if (request.sessionID || entry.record) return content(request.prompt, continuation?.end ?? start);
        return content$1(request.prompt);
      });
      const live = yield* open(entry, request);
      const session = live.session;
      const addsUserMessage = !continuation || content$2.length > 0;
      const userID = addsUserMessage ? crypto.randomUUID() : void 0;
      const reply = [];
      const toolMessages = /* @__PURE__ */ new Map();
      const seen = /* @__PURE__ */ new Set();
      let messageID;
      const waiting = [];
      const emit = (message) => {
        if (message.type === "system" && message.subtype === "init" && request.tools.length > 0) {
          const connected = message.mcp_servers.some(
            (server) => server.name === "opencode" && server.status === "connected"
          );
          if (!connected) throw new Error("The OpenCode tool server did not connect to Claude Code");
        }
        if (message.type === "assistant" && message.parent_tool_use_id === null && !message.error && !seen.has(message.uuid)) {
          seen.add(message.uuid);
          messageID = message.uuid;
          for (const part of message.message.content) {
            if (part.type === "text") {
              reply.push({ type: "text", text: part.text });
              continue;
            }
            if (part.type !== "tool_use") continue;
            const name = original(part.name, request.tools);
            if (!name && part.name.startsWith(PREFIX)) {
              live.pending.expect(part.id, part.name);
              live.pending.resolve(part.id, {
                mcp: { isError: true, content: [{ type: "text", text: "This tool is no longer available." }] },
                replacement: void 0
              });
            }
            if (!name) continue;
            live.pending.expect(part.id, part.name);
            waiting.push(part.id);
            reply.push({ type: "tool-call", toolCallId: part.id, toolName: name, input: part.input });
          }
        }
        if (message.type === "user" && message.uuid && Array.isArray(message.message.content)) {
          for (const part of message.message.content) {
            if (part.type === "tool_result") toolMessages.set(part.tool_use_id, message.uuid);
          }
        }
        request.emit(message);
      };
      let completed = false;
      let interrupted = false;
      let started = false;
      let parked = false;
      const step = gen(function* () {
        if (!continuation) session.begin(content$2, userID);
        if (continuation) {
          if (userID !== void 0) session.addUser(content$2, userID);
          for (const item of continuation.results) {
            live.pending.resolve(item.id, item.result);
          }
        }
        started = true;
        const outcome = yield* attempt(() => session.readStep(emit, request.tools));
        parked = outcome === "tools";
        completed = true;
        live.waiting = parked ? waiting : void 0;
      });
      const interruptUnlessParked = gen(function* () {
        if (parked) return;
        yield* interrupt$1(entry).pipe(orDie);
      });
      const saveRecord = gen(function* () {
        if (!request.sessionID || !session.persisted || !started) return;
        const history = completed || interrupted ? build({
          prompt: request.prompt,
          previous: entry.record,
          userID,
          reply: completed ? reply : [],
          messageID: completed ? messageID : void 0,
          toolMessages
        }) : void 0;
        entry.record = { claudeSessionID: session.id, history, interrupted: interrupted && !completed };
        yield* records.set(request.sessionID, entry.record, request.connection?.CLAUDE_CONFIG_DIR);
      });
      yield* step.pipe(
        onInterrupt(
          () => sync(() => {
            interrupted = true;
          })
        ),
        ensuring(interruptUnlessParked),
        ensuring(saveRecord)
      );
    });
    const release = fn("ClaudeSessions.release")(function* (entry, request) {
      entry.active = void 0;
      if (!request.sessionID) {
        yield* stop(entry).pipe(catch_((error) => logWarning(error)));
        const sessionID = entry.record?.claudeSessionID;
        if (sessionID)
          yield* attempt(() => input.io.remove(sessionID, request.connection?.CLAUDE_CONFIG_DIR)).pipe(
            catch_((error) => logWarning(error))
          );
        temporary.delete(entry);
        return;
      }
      if (entry.process?.waiting) return;
      yield* armIdle(entry);
    });
    const branch = fn("ClaudeSessions.branch")(function* (entry, request, source) {
      const boundary$1 = boundary(request.prompt, source);
      if (!source || !boundary$1) return 0;
      const fork = yield* attempt(
        () => input.io.fork(source.claudeSessionID, boundary$1.messageID, request.connection?.CLAUDE_CONFIG_DIR)
      );
      if (!fork) return 0;
      const history = boundary$1.history.map((checkpoint) => ({
        hash: checkpoint.hash,
        claudeMessageID: checkpoint.claudeMessageID ? fork.messages.get(checkpoint.claudeMessageID) : void 0
      }));
      entry.record = { claudeSessionID: fork.sessionID, history };
      return boundary$1.start;
    }, uninterruptible);
    const snapshot = fn("ClaudeSessions.snapshot")(function* (entry, request) {
      const sourceID = request.sourceID;
      if (!sourceID) return 0;
      const source = entries.get(sourceID);
      const copy = gen(function* () {
        const configDir = request.connection?.CLAUDE_CONFIG_DIR;
        const record = source?.record && source.configDir === configDir ? source.record : yield* records.get(sourceID, configDir);
        return yield* branch(entry, request, record);
      });
      if (!source) return yield* copy;
      return yield* source.lock.withPermit(copy);
    });
    const prepare = fn("ClaudeSessions.prepare")(function* (entry, request) {
      if (entry.process) {
        const parked = entry.process.waiting && entry.process.session.running && request.tools.length > 0;
        const needsRestart = entry.process.session.ended || entry.process.launch !== launch(request) && !parked;
        if (needsRestart) yield* stop(entry);
      }
      if (!request.sessionID) {
        const start2 = yield* snapshot(entry, request);
        return { start: start2, continuation: void 0 };
      }
      const configDir = request.connection?.CLAUDE_CONFIG_DIR;
      if (entry.configDir !== configDir) entry.record = void 0;
      entry.configDir = configDir;
      if (!entry.record) entry.record = yield* records.get(request.sessionID, configDir);
      const decision = decide(request.prompt, entry.record);
      const start = yield* gen(function* () {
        if (decision.kind === "fresh" || decision.kind === "changed") {
          yield* stop(entry);
          const previous = entry.record;
          entry.record = void 0;
          if (decision.kind === "changed") return yield* branch(entry, request, previous);
          if (!previous) return yield* snapshot(entry, request);
          return decision.start;
        }
        if (entry.process || !entry.record) return decision.start;
        const sessionID = entry.record.claudeSessionID;
        const exists = yield* attempt(() => input.io.sessionExists(sessionID, configDir));
        if (exists) return decision.start;
        entry.record = void 0;
        return 0;
      });
      const live = entry.process;
      if (!live || !live.session.running || !live.waiting) return { start, continuation: void 0 };
      const collected = yield* attemptSync(() => collect(request.prompt, start));
      const continuation = { end: collected.end, results: [] };
      for (const id of live.waiting) {
        const result = collected.results.get(id);
        if (!result) {
          yield* stop(entry);
          entry.record = void 0;
          return { start: 0, continuation: void 0 };
        }
        continuation.results.push({ id, result });
      }
      if (collected.aborted) {
        yield* live.launch === launch(request) ? interrupt$1(entry) : stop(entry);
        return { start, continuation: void 0 };
      }
      return { start, continuation };
    });
    const entryFor = (request) => {
      if (request.sessionID) {
        const existing = entries.get(request.sessionID);
        if (existing) return existing;
        const entry2 = { lock: makeUnsafe(1) };
        entries.set(request.sessionID, entry2);
        return entry2;
      }
      const entry = { lock: makeUnsafe(1) };
      temporary.add(entry);
      return entry;
    };
    const run = fn("ClaudeSessions.run")(function* (asked) {
      const connection = asked.connection && withoutDefaultFolder(asked.connection, input.io);
      const request = { ...asked, connection };
      const entry = entryFor(request);
      yield* entry.lock.withPermit(
        gen(function* () {
          if (entry.idle) {
            yield* interrupt(entry.idle);
            entry.idle = void 0;
          }
          entry.active = yield* withFiber(succeed);
          const prepared = yield* prepare(entry, request);
          yield* turn(entry, request, prepared.start, prepared.continuation);
        }).pipe(ensuring(release(entry, request)))
      );
    });
    const idle = fn("ClaudeSessions.idle")(function* (sessionID) {
      const entry = entries.get(sessionID);
      if (!entry?.process?.waiting || entry.active) return;
      yield* armIdle(entry);
    });
    const retire = fn("ClaudeSessions.retire")(function* (sessionID) {
      const entry = entries.get(sessionID);
      if (!entry || entry.active) return;
      yield* armIdle(entry, 0);
    });
    const remove = fn("ClaudeSessions.remove")(function* (sessionID) {
      const entry = entries.get(sessionID);
      entries.delete(sessionID);
      if (entry) yield* closeEntry(entry);
      yield* records.remove(sessionID);
    });
    return { run, idle, retire, remove };
  });
  return { attach, close };
}

export { HANDOVER_MS, IDLE_MS, registry };
