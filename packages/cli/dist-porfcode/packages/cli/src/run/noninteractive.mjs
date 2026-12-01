import { ClientError } from '../../../client/src/promise/generated/client-error.mjs';
import { ID } from '../../../schema/src/session-message.mjs';
import { EOL } from 'node:os';
import { toolOutputText } from '../../../tui/src/mini/tool.mjs';
import { println, Style, error, empty } from './ui.mjs';

const QUESTION_CANCELLED_FEEDBACK = "This non-interactive run cannot ask the user questions, so the question was cancelled. Continue without an answer; make reasonable assumptions and state them.";
const PERMISSION_REJECTED_FEEDBACK = "This non-interactive run cannot ask the user for permission, so the request was rejected. Continue without this action.";
async function runNonInteractivePrompt(input) {
  const controller = new AbortController();
  const stream = input.client.event.subscribe({ signal: controller.signal })[Symbol.asyncIterator]();
  if ((await stream.next()).done) throw new Error("Event stream disconnected before prompt admission");
  const messageID = ID.create();
  const render = renderer(input);
  const state = {
    phase: "running",
    promoted: false,
    admission: void 0,
    failure: void 0,
    outcomes: [],
    // Sessions in this run's tree that own jobs; an execution ending in one can change background state.
    jobSessions: /* @__PURE__ */ new Set([input.sessionID]),
    ended: deferred()
  };
  const owned = /* @__PURE__ */ new Map([[input.sessionID, Promise.resolve(true)]]);
  const ownsSession = (sessionID) => {
    const known = owned.get(sessionID);
    if (known) return known;
    const result = input.client.session.get({ sessionID }).then(
      (session) => session.parentID ? ownsSession(session.parentID) : false,
      () => false
    );
    owned.set(sessionID, result);
    return result;
  };
  const replyPermission = async (request) => {
    if (!input.auto)
      println(
        Style.TEXT_WARNING_BOLD + "!",
        Style.TEXT_NORMAL + `permission requested: ${request.action} (${request.resources.join(", ")}); auto-rejecting`
      );
    await input.client.permission.reply({
      sessionID: request.sessionID,
      requestID: request.id,
      decision: input.auto ? "once" : "reject",
      ...input.auto ? {} : { message: PERMISSION_REJECTED_FEEDBACK }
    }).catch(() => {
    });
  };
  const ownsForm = (form, location) => form.sessionID === "global" ? input.standalone && location?.directory === input.location.directory : ownsSession(form.sessionID);
  const cancelForm = async (form) => {
    const question = form.metadata?.kind === "question";
    await input.client.session.form.cancel(
      { sessionID: form.sessionID, formID: form.id, ...question ? { message: QUESTION_CANCELLED_FEEDBACK } : {} },
      ...form.sessionID === "global" ? [{ headers: { "x-opencode-directory": encodeURIComponent(input.location.directory) } }] : []
    ).catch((error) => {
      if (!formAlreadySettled(error)) throw error;
    });
    if (!question)
      state.failure ??= {
        type: "unknown",
        message: `Cancelled a request for input this run cannot answer: ${form.title}`
      };
  };
  const consume = async () => {
    while (true) {
      const next = await stream.next().catch((error) => {
        if (controller.signal.aborted) return { done: true, value: void 0 };
        throw error;
      });
      if (next.done) {
        if (controller.signal.aborted) return;
        throw new Error("Event stream disconnected during prompt execution");
      }
      const event = next.value;
      if (event.type === "permission.asked") {
        if (await ownsSession(event.data.sessionID)) await replyPermission(event.data);
        continue;
      }
      if (event.type === "form.created") {
        if (await ownsForm(event.data.form, event.location)) await cancelForm(event.data.form);
        continue;
      }
      if (!("sessionID" in event.data)) continue;
      const sessionID = event.data.sessionID;
      const terminal = terminalOutcome(event);
      if (state.jobSessions.has(sessionID)) {
        if (event.type === "session.execution.started" && state.phase === "cancelling")
          void input.client.session.interrupt({ sessionID }).catch(() => {
          });
        if (terminal) {
          state.ended.resolve();
          state.ended = deferred();
        }
      }
      if (sessionID !== input.sessionID) continue;
      if (event.type === "session.inbox.delivered" && event.data.inboxID === messageID) state.promoted = true;
      if (terminal && !state.promoted && terminal.error) state.failure ??= terminal.error;
      if (terminal && state.promoted) state.outcomes.push(terminal);
      if (state.promoted && state.phase === "running") await render.event(event);
    }
  };
  const background = async () => {
    const since = (await state.admission)?.time.created;
    if (since === void 0) return void 0;
    const jobs = await input.client.experimental.job.list({ sessionID: input.sessionID, descendants: true }).catch((error) => {
      if (error instanceof ClientError && error.reason === "UnsupportedContentType") return [];
      throw error;
    });
    const running = jobs.filter((job) => job.time.started >= since);
    running.forEach((job) => {
      state.jobSessions.add(job.sessionID);
      if (job.kind === "subagent") state.jobSessions.add(job.childSessionID);
    });
    if (running.length > 0) return running;
    const inboxes = await Promise.all(
      [...state.jobSessions].map((sessionID) => input.client.session.inbox.list({ sessionID }))
    );
    if (inboxes.some((inbox) => inbox.length > 0)) return running;
    const active = await input.client.session.active();
    for (const sessionID of Object.keys(active)) {
      if (await ownsSession(sessionID)) return running;
    }
    return void 0;
  };
  const lifecycle = async () => {
    if (input.agent) await input.client.session.switchAgent({ sessionID: input.sessionID, agent: input.agent });
    if (input.model) await input.client.session.switchModel({ sessionID: input.sessionID, model: input.model });
    if (input.signal.aborted) return;
    consume().catch((error) => state.ended.reject(error));
    state.admission = input.client.session.prompt({
      sessionID: input.sessionID,
      id: messageID,
      text: input.message,
      files: input.files,
      delivery: "steer"
    });
    await state.admission;
    const [permissions, forms, globals] = await Promise.all([
      input.client.permission.list({ sessionID: input.sessionID }).catch(() => []),
      input.client.session.form.list({ sessionID: input.sessionID }).catch(() => []),
      input.standalone ? input.client.form.list({ location: { directory: input.location.directory } }).catch(() => void 0) : void 0
    ]);
    await Promise.all([
      ...permissions.map(replyPermission),
      ...forms.map(cancelForm),
      ...(globals?.data.filter((form) => ownsForm(form, globals.location) === true) ?? []).map(cancelForm)
    ]);
    let waited = false;
    let shown = 0;
    while (true) {
      const ended = state.ended.promise;
      await input.client.experimental.session.wait({ sessionID: input.sessionID });
      if (input.signal.aborted) return;
      const projected = await projectedMessages(input.client, input.sessionID, messageID);
      if (state.failure || state.outcomes.length > 0 || projected.messages.some((item) => item.type === "idle")) {
        const pending = state.failure ? void 0 : await background();
        if (!pending) return { ...projected, background: waited };
        if (pending.length > 0 && pending.length !== shown) render.waiting(pending);
        shown = pending.length || shown;
        waited = true;
      }
      await ended;
    }
  };
  const cancel = async () => {
    state.phase = "cancelling";
    if (!await state.admission?.catch(() => void 0)) return;
    if (!state.promoted)
      await input.client.session.inbox.cancel({ sessionID: input.sessionID, inboxID: messageID }).catch(() => {
      });
    const running = await background().catch(() => void 0) ?? [];
    await Promise.all([
      input.client.session.interrupt({ sessionID: input.sessionID }).catch(() => {
      }),
      ...running.map(
        (job) => (job.kind === "shell" ? input.client.shell.remove({ id: job.shellID, location: { directory: input.location.directory } }) : job.kind === "subagent" ? input.client.session.interrupt({ sessionID: job.childSessionID }) : Promise.resolve()).catch(() => {
        })
      )
    ]);
    while (true) {
      const ended = state.ended.promise;
      await input.client.experimental.session.wait({ sessionID: input.sessionID });
      const pending = await background();
      if (!pending || pending.length > 0 && pending.every((job) => job.kind === "image" || job.kind === "video" || job.kind === "codemode"))
        return;
      await ended;
    }
  };
  try {
    const running = lifecycle();
    const aborted = new Promise(
      (resolve) => input.signal.addEventListener("abort", () => resolve(void 0), { once: true })
    );
    const settled = await Promise.race([running, aborted]);
    if (!settled) {
      running.catch(() => {
      });
      return await cancel().catch(() => {
      });
    }
    state.phase = "settled";
    await render.reconcile(settled.messages);
    const error = finalError(settled, state);
    if (!error) return;
    process.exitCode = 1;
    render.error(error);
  } finally {
    controller.abort();
    void stream.return?.(void 0).catch(() => {
    });
  }
}
function finalError(run, state) {
  if (state.failure) return state.failure;
  if (!run.found) return { type: "unknown", message: "Prompt was not promoted" };
  const idles = run.messages.filter((message) => message.type === "idle");
  const recorded = idles.length > 0 ? idles : state.outcomes;
  const turns = run.background ? recorded : recorded.slice(0, 1);
  const final = turns.find((turn) => turn.outcome !== "succeeded") ?? turns[0];
  if (!final) return { type: "unknown", message: "Session ended without a recorded outcome" };
  if (final.outcome === "succeeded") return;
  const fallback = { type: final.outcome === "failed" ? "unknown" : "aborted", message: `Session ${final.outcome}` };
  return final.error ?? state.outcomes.find((turn) => turn.id === final.id)?.error ?? fallback;
}
function terminalOutcome(event) {
  const id = ID.fromEvent(event.id);
  if (event.type === "session.execution.succeeded") return { id, outcome: "succeeded" };
  if (event.type === "session.execution.failed") return { id, outcome: "failed", error: event.data.error };
  if (event.type !== "session.execution.interrupted") return void 0;
  return {
    id,
    outcome: "interrupted",
    error: { type: "aborted", message: `Session interrupted: ${event.data.reason}` }
  };
}
async function projectedMessages(client, sessionID, messageID) {
  const messages = [];
  let cursor;
  while (true) {
    const page = await client.message.list(
      cursor ? { sessionID, limit: 200, cursor } : { sessionID, limit: 200, order: "desc" }
    );
    for (const message of page.data) {
      if (message.id === messageID) return { found: true, messages: messages.toReversed() };
      messages.push(message);
    }
    cursor = page.cursor.next ?? void 0;
    if (!cursor) return { found: false, messages: [] };
  }
}
function renderer(input) {
  const starts = /* @__PURE__ */ new Map();
  const tools = /* @__PURE__ */ new Map();
  const steps = /* @__PURE__ */ new Map();
  const printed = /* @__PURE__ */ new Map();
  const emit = (type, timestamp, data) => {
    if (input.format !== "json") return false;
    process.stdout.write(JSON.stringify({ type, timestamp, sessionID: input.sessionID, ...data }) + EOL);
    return true;
  };
  const block = (line) => {
    empty();
    println(line);
    empty();
  };
  const text = (part, start, end) => {
    if (part.kind === "reasoning" && !input.thinking) return;
    const id = key(part.kind, part.messageID, part.ordinal);
    const previous = printed.get(id) ?? "";
    if (printed.has(id) && (previous === part.text || !part.text.startsWith(previous))) return;
    printed.set(id, part.text);
    const value = part.text.slice(previous.length);
    const json = {
      id: part.id,
      sessionID: input.sessionID,
      messageID: part.messageID,
      type: part.kind,
      text: value,
      ...part.kind === "reasoning" ? { metadata: part.metadata } : {},
      time: { start, end }
    };
    if (emit(part.kind, end, { part: json })) return;
    const trimmed = value.trim();
    if (!trimmed) return;
    const line = part.kind === "text" ? trimmed : `Thinking: ${trimmed}`;
    if (!process.stdout.isTTY) return void process.stdout.write(line + EOL);
    block(part.kind === "text" ? line : `${Style.TEXT_DIM}\x1B[3m${line}\x1B[0m${Style.TEXT_NORMAL}`);
  };
  const tool = async (partID2, messageID, item, metadata, timestamp) => {
    const id = key(messageID, item.id);
    if (printed.has(id)) return;
    printed.set(id, "");
    const time = { start: item.time.ran ?? item.time.created, end: item.time.completed ?? timestamp };
    const state = item.state.status === "completed" ? {
      status: "completed",
      input: item.state.input,
      output: toolOutputText(item.name, item.state.content),
      title: item.name,
      metadata,
      time
    } : { status: "error", input: item.state.input, error: item.state.error.message, metadata, time };
    const part = {
      partID: partID2,
      sessionID: input.sessionID,
      messageID,
      type: "tool",
      id: item.id,
      tool: item.name,
      state
    };
    if (emit("tool_use", timestamp, { part })) return;
    if (item.state.status === "completed") return input.renderTool(item);
    if (item.state.content && toolOutputText(item.name, item.state.content).trim())
      await input.renderTool({
        ...item,
        state: {
          status: "completed",
          input: item.state.input,
          metadata: item.state.metadata,
          content: item.state.content
        }
      });
    await input.renderToolError(item);
    error(item.state.error.message);
  };
  const step = (type, timestamp, id, messageID, rest) => {
    steps.set(messageID, type === "step-start" ? "started" : "ended");
    const part = { id, sessionID: input.sessionID, messageID, type, ...rest };
    return emit(type === "step-start" ? "step_start" : "step_finish", timestamp, { part });
  };
  return {
    error: (error$1) => {
      if (!emit("error", Date.now(), { error: error$1 })) error(error$1.message);
    },
    waiting: (jobs) => {
      const list = jobs.map((job) => ({ id: job.id, kind: job.kind, title: job.title }));
      if (emit("background_wait", Date.now(), { jobs: list })) return;
      println(
        Style.TEXT_DIM + `waiting for ${jobs.length} background job${jobs.length === 1 ? "" : "s"}` + Style.TEXT_NORMAL
      );
    },
    event: async (event) => {
      const time = "created" in event ? event.created : Date.now();
      if (event.type === "session.retry.scheduled") {
        const retry = {
          messageID: event.data.assistantMessageID,
          attempt: event.data.attempt,
          nextRetryAt: event.data.at,
          error: event.data.error
        };
        if (emit("retry", time, retry)) return;
        println(
          Style.TEXT_WARNING_BOLD + "!",
          Style.TEXT_NORMAL + `retrying (attempt ${retry.attempt}): ${retry.error.message}`
        );
        return;
      }
      if (event.type === "session.step.started" && !steps.has(event.data.assistantMessageID)) {
        const rest = { snapshot: event.data.snapshot };
        if (!step("step-start", time, partID(event.id), event.data.assistantMessageID, rest))
          block(`> ${event.data.agent} · ${event.data.model.id}`);
        return;
      }
      if (event.type === "session.step.ended") {
        const data = event.data;
        const rest = { reason: data.finish, snapshot: data.snapshot, cost: data.cost, tokens: data.tokens };
        step("step-finish", time, partID(event.id), data.assistantMessageID, rest);
        return;
      }
      if (event.type === "session.text.started" || event.type === "session.reasoning.started") {
        const kind = event.type === "session.text.started" ? "text" : "reasoning";
        starts.set(key(kind, event.data.assistantMessageID, event.data.ordinal), {
          id: partID(event.id),
          timestamp: time
        });
        return;
      }
      if (event.type === "session.text.ended" || event.type === "session.reasoning.ended") {
        const kind = event.type === "session.text.ended" ? "text" : "reasoning";
        const started = starts.get(key(kind, event.data.assistantMessageID, event.data.ordinal));
        const metadata2 = event.type === "session.reasoning.ended" ? event.data.native : void 0;
        const part = {
          kind,
          messageID: event.data.assistantMessageID,
          ordinal: event.data.ordinal,
          text: event.data.text
        };
        return text({ ...part, id: started?.id ?? partID(event.id), metadata: metadata2 }, started?.timestamp ?? time, time);
      }
      if (event.type === "session.tool.input.started" || event.type === "session.tool.called") {
        const id = key(event.data.assistantMessageID, event.data.id);
        const current2 = tools.get(id);
        tools.set(id, {
          id: current2?.id ?? partID(event.id),
          timestamp: current2?.timestamp ?? time,
          name: event.type === "session.tool.input.started" ? event.data.name : current2?.name ?? "tool",
          input: event.type === "session.tool.called" ? event.data.input : {},
          raw: current2?.raw,
          call: event.type === "session.tool.called" ? { executed: event.data.executed, state: event.data.native } : void 0,
          metadata: {}
        });
        return;
      }
      if (event.type === "session.tool.input.delta" || event.type === "session.tool.input.ended" || event.type === "session.tool.progress") {
        const current2 = tools.get(key(event.data.assistantMessageID, event.data.id));
        if (!current2) return;
        if (event.type === "session.tool.input.delta") current2.raw = (current2.raw ?? "") + event.data.delta;
        if (event.type === "session.tool.input.ended") current2.raw = event.data.text;
        if (event.type === "session.tool.progress") current2.metadata = event.data.metadata;
        return;
      }
      if (event.type !== "session.tool.success" && event.type !== "session.tool.failed") return;
      const current = tools.get(key(event.data.assistantMessageID, event.data.id)) ?? {
        id: partID(event.id),
        timestamp: time,
        name: "tool",
        input: {},
        metadata: {}
      };
      const call = {
        providerCall: current.call,
        providerResult: { executed: event.data.executed, state: event.data.native },
        rawInput: current.raw
      };
      const item = {
        type: "tool",
        id: event.data.id,
        name: current.name,
        executed: event.data.executed,
        native: event.data.native ? { ...current.call?.state, ...event.data.native } : current.call?.state,
        time: { created: current.timestamp, ran: current.timestamp, completed: time }
      };
      const success = event.type === "session.tool.success";
      const metadata = success ? { metadata: event.data.metadata, content: event.data.content, ...call } : call;
      const state = success ? {
        status: "completed",
        input: current.input,
        metadata: event.data.metadata,
        content: event.data.content
      } : {
        status: "error",
        input: current.input,
        metadata: event.data.metadata ?? current.metadata,
        content: event.data.content,
        error: event.data.error
      };
      return tool(current.id, event.data.assistantMessageID, { ...item, state }, metadata, time);
    },
    reconcile: async (messages) => {
      for (const message of messages) {
        if (message.type !== "assistant") continue;
        const timestamp = message.time.completed ?? message.time.created;
        const seen = steps.get(message.id);
        const id = (part) => projectedPartID(message.id, part);
        if (!seen)
          step("step-start", message.time.created, id("step-start"), message.id, { snapshot: message.snapshot?.start });
        const ordinals = { text: 0, reasoning: 0 };
        for (const item of message.content) {
          if (item.type === "tool") {
            if (item.state.status === "streaming" || item.state.status === "running") continue;
            const metadata2 = { metadata: item.state.metadata, content: item.state.content };
            const done = { ...item, state: item.state };
            await tool(id(`tool-${item.id}`), message.id, done, metadata2, timestamp);
            continue;
          }
          const ordinal = ordinals[item.type]++;
          if (!item.text && !printed.has(key(item.type, message.id, ordinal))) continue;
          const metadata = item.type === "reasoning" ? item.native : void 0;
          text(
            {
              kind: item.type,
              id: id(`${item.type}-${ordinal}`),
              messageID: message.id,
              ordinal,
              text: item.text,
              metadata
            },
            message.time.created,
            timestamp
          );
        }
        if (seen !== "ended" && message.finish && message.tokens)
          step("step-finish", timestamp, id("step-finish"), message.id, {
            reason: message.finish,
            snapshot: message.snapshot?.end,
            cost: message.cost ?? 0,
            tokens: message.tokens
          });
      }
    }
  };
}
function deferred() {
  const result = Promise.withResolvers();
  result.promise.catch(() => {
  });
  return result;
}
function formAlreadySettled(error) {
  return !!error && typeof error === "object" && "_tag" in error && error._tag === "FormAlreadySettledError";
}
function key(...parts) {
  return parts.join("\0");
}
function partID(eventID) {
  return `prt_${eventID.replace(/^evt_/, "")}`;
}
function projectedPartID(messageID, part) {
  return `prt_${messageID.replace(/^msg_/, "")}_${part}`;
}

export { runNonInteractivePrompt };
