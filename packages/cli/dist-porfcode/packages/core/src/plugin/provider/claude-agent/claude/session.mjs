import * as ClaudeSession from "./session.mjs";
import { original } from '../tools/names.mjs';
import { versionError } from './probe.mjs';
import { load } from './sdk.mjs';

async function start(options) {
  const { query } = await load();
  let input;
  const prompt = new ReadableStream({
    start(controller) {
      input = controller;
    }
  });
  const session = query({ prompt, options });
  let turn;
  let initialized = false;
  let ended = false;
  let failure;
  let stopping;
  let persisted = false;
  const ready = session.initializationResult().then((init) => {
    const error = versionError(init.claude_code_version);
    if (error) throw error;
    initialized = true;
    return { version: init.claude_code_version, account: init.account, models: init.models };
  });
  ready.catch(() => {
  });
  function finishTurn() {
    if (!turn) return;
    turn.finished = true;
    turn.drained.resolve();
  }
  async function readAll() {
    try {
      for await (const message of session) {
        if (turn) {
          turn.messages.push(message);
          turn.wake?.();
        }
        if (message.type === "assistant" || message.type === "result") persisted = true;
        if (message.type === "result") finishTurn();
      }
    } catch (error) {
      failure = error;
    } finally {
      ended = true;
      finishTurn();
      turn?.wake?.();
    }
  }
  const pump = readAll();
  async function interrupt() {
    const active = turn;
    if (!active || active.finished || ended) return;
    await session.interrupt();
    await active.drained.promise;
  }
  async function shutdown() {
    try {
      if (initialized && !ended) {
        await session.interrupt();
        if (turn && !turn.finished) await turn.drained.promise;
      }
      input.close();
      if (!initialized) session.close();
      await pump;
    } finally {
      session.close();
    }
  }
  function stop() {
    if (!stopping) stopping = shutdown();
    return stopping;
  }
  function begin(content, uuid = crypto.randomUUID()) {
    if (ended || stopping) throw failure ?? new Error("Claude Code session has stopped");
    if (turn && !turn.finished) throw new Error("Claude Code is still finishing the previous turn");
    turn = { drained: Promise.withResolvers(), messages: [], finished: false };
    input.enqueue({ type: "user", uuid, message: { role: "user", content }, parent_tool_use_id: null });
  }
  async function readStep(emit, tools) {
    const active = turn;
    if (!active) throw new Error("No Claude turn to read");
    let calledTools = false;
    while (true) {
      const message = active.messages.shift();
      if (!message) {
        if (ended) throw failure ?? new Error("Claude Code stopped before finishing its reply");
        await new Promise((resolve) => {
          active.wake = resolve;
        });
        continue;
      }
      emit(message);
      if (message.type === "assistant" && message.parent_tool_use_id === null) {
        for (const part of message.message.content) {
          if (part.type === "tool_use" && original(part.name, tools)) calledTools = true;
        }
      }
      const replyEnded = message.type === "stream_event" && message.parent_tool_use_id === null && message.event.type === "message_stop";
      if (calledTools && replyEnded) return "tools";
      if (message.type === "result") return message;
    }
  }
  return {
    id: options.resume ?? options.sessionId,
    ready,
    get ended() {
      return ended;
    },
    get persisted() {
      return persisted;
    },
    get running() {
      return !!turn && !turn.finished;
    },
    begin,
    readStep,
    addUser(content, uuid) {
      input.enqueue({
        type: "user",
        uuid,
        priority: "next",
        message: { role: "user", content },
        parent_tool_use_id: null
      });
    },
    interrupt,
    stop,
    setModel: (model) => session.setModel(model),
    setEffort: (effort) => session.applyFlagSettings({ effortLevel: effort ?? null })
  };
}

export { start };
