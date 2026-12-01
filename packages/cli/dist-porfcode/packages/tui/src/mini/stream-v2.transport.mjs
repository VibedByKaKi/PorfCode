import { ClientError } from '../../../client/src/promise/generated/client-error.mjs';
import { ID as ID$1 } from '../../../schema/src/event.mjs';
import { ID } from '../../../schema/src/session-message.mjs';
import { pickBlockerView, blockerStatus } from './session-data.mjs';
import { writeSessionOutput } from './stream.mjs';
import { createFragmentReconciler, fragmentRef } from './stream-v2.fragment.mjs';
import { userImageCommits, toolImageCommits } from './stream-v2.image.mjs';
import { messagePrompt } from './session.shared.mjs';
import { createSubagentTracker, toolCommit, toolFinalPhase } from './stream-v2.subagent.mjs';
import { normalizeTool, toolOutputText } from './tool.mjs';
import { toolDisplayContent } from '../util/tool-display.mjs';

function formatUnknownError(error) {
  if (typeof error === "string") return error;
  if (error instanceof Error) return error.message || error.name;
  if (error && typeof error === "object") {
    const message = "message" in error ? error.message : void 0;
    if (typeof message === "string" && message.trim()) return message;
    const tag = "_tag" in error ? error._tag : void 0;
    if (typeof tag === "string" && tag.trim()) return tag;
  }
  return "unknown error";
}
function sessionID(event) {
  if (event.type === "form.created") return event.data.form.sessionID;
  return "sessionID" in event.data && typeof event.data.sessionID === "string" ? event.data.sessionID : void 0;
}
function sameLocation(left, right) {
  return !!left && !!right && left.directory === right.directory;
}
function globalForm(form, location) {
  return { ...form, location: { directory: location.directory } };
}
function errorMessage(error) {
  return error.message || error._tag || "Session execution failed";
}
function pendingPrompt(item) {
  if (item.type !== "user") return void 0;
  return {
    messageID: item.id,
    prompt: { messageID: item.id, ...messagePrompt(item.payload) },
    files: item.payload.files,
    delivery: item.delivery,
    ...item.payload.skills?.length ? { skills: item.payload.skills.map((skill) => ({ id: skill.id, name: skill.name })) } : {}
  };
}
function wait(delay, signal) {
  return new Promise((resolve) => {
    const timer = setTimeout(done, delay);
    signal.addEventListener("abort", done, { once: true });
    function done() {
      clearTimeout(timer);
      signal.removeEventListener("abort", done);
      resolve();
    }
  });
}
function nextEvent(stream, signal) {
  if (signal.aborted) return Promise.reject(signal.reason ?? new Error("Event stream aborted"));
  return new Promise((resolve, reject) => {
    const abort = () => {
      signal.removeEventListener("abort", abort);
      reject(signal.reason ?? new Error("Event stream aborted"));
    };
    signal.addEventListener("abort", abort, { once: true });
    void stream.next().then(
      (next) => {
        signal.removeEventListener("abort", abort);
        resolve(next);
      },
      (error) => {
        signal.removeEventListener("abort", abort);
        reject(error);
      }
    );
  });
}
async function prepareInitialFile(file, readTextFile) {
  if (file.mime !== "text/plain") return { type: "file", file: { uri: file.url, name: file.filename } };
  const content = file.url.startsWith("data:") ? Buffer.from(file.url.slice(file.url.indexOf(",") + 1), "base64").toString("utf8") : await (readTextFile?.(file.url) ?? Promise.reject(new Error("Local text file acquisition is unavailable")));
  return { type: "text", text: `<file name="${file.filename}">
${content}
</file>` };
}
function promptFileMention(part) {
  if (!part.source?.text) return;
  return {
    start: part.source.text.start,
    end: part.source.text.end,
    text: part.source.text.value
  };
}
function promptFiles(next) {
  return next.prompt.parts.flatMap(
    (part) => part.type === "file" ? [
      {
        uri: part.url,
        name: part.filename,
        ...part.description === void 0 ? {} : { description: part.description },
        mention: promptFileMention(part)
      }
    ] : []
  );
}
async function prepareAttachments(next, mode, readTextFile) {
  const initial = next.includeFiles ? next.files : [];
  if (mode === "command") {
    return {
      text: [],
      files: [...initial.map((file) => ({ uri: file.url, name: file.filename })), ...promptFiles(next)]
    };
  }
  const prepared = await Promise.all(initial.map((file) => prepareInitialFile(file, readTextFile)));
  return {
    text: prepared.flatMap((file) => file.type === "text" ? [file.text] : []),
    files: [...prepared.flatMap((file) => file.type === "file" ? [file.file] : []), ...promptFiles(next)]
  };
}
function promptAgents(next) {
  return next.prompt.parts.flatMap(
    (part) => part.type === "agent" ? [
      {
        name: part.name,
        mention: part.source ? { start: part.source.start, end: part.source.end, text: part.source.value } : void 0
      }
    ] : []
  );
}
function promptSkills(next) {
  return next.prompt.parts.flatMap(
    (part) => part.type === "skill" ? [
      {
        id: part.id,
        mention: part.source ? { start: part.source.start, end: part.source.end, text: part.source.value } : void 0
      }
    ] : []
  );
}
function streamPartKey(messageID, partID) {
  return `${messageID}\0${partID}`;
}
function permissionSourceKey(messageID, id) {
  return streamPartKey(messageID, id);
}
function permissionTool(request, tools) {
  if (request.source?.type !== "tool") return request;
  const tool = tools.get(permissionSourceKey(request.source.messageID, request.source.id));
  return tool ? { ...request, tool } : request;
}
function shellCommit(id, command, next) {
  return {
    kind: "tool",
    source: "tool",
    partID: `shell:${id}`,
    tool: "shell",
    shell: { command },
    ...next
  };
}
function shellTerminal(id, command, shell, output) {
  const incomplete = output.truncated || output.cursor < output.size;
  const text = `${output.output}${incomplete ? `${output.output.endsWith("\n") || !output.output ? "" : "\n"}[output truncated]` : ""}`;
  const error = shell.status === "exited" && shell.exit === 0 ? void 0 : shell.status === "exited" ? `Shell exited with code ${shell.exit ?? "unknown"}` : `Shell ${shell.status}`;
  if (!error) return [shellCommit(id, command, { text, phase: "progress", toolState: "completed" })];
  return [
    ...text ? [shellCommit(id, command, { text, phase: "progress", toolState: "running" })] : [],
    shellCommit(id, command, { text: error, phase: "final", toolState: "error", toolError: error })
  ];
}
function messageIDFromEvent(id) {
  return ID.fromEvent(ID$1.make(id));
}
function eventIDFromMessage(id) {
  return ID$1.make(id.replace(/^msg_/, "evt_"));
}
const catalogEvents = /* @__PURE__ */ new Set([
  "provider.updated",
  "model.updated",
  "integration.updated",
  "credential.switched",
  "agent.updated",
  "command.updated",
  "skill.updated",
  "reference.updated"
]);
const replayedTypes = /* @__PURE__ */ new Set(["user", "assistant", "compaction", "skill", "shell"]);
const SHELL_OUTPUT_GRACE_MS = 1500;
function skillCommit(messageID, name, skillID = messageID) {
  return {
    kind: "system",
    source: "system",
    messageID,
    partID: `skill:${skillID}`,
    text: `→ Skill "${name}"`,
    phase: "start"
  };
}
function skillCommits(messageID, skills = []) {
  return Array.from(
    new Map(skills.map((skill) => [skill.id, skill])).values(),
    (skill) => skillCommit(messageID, skill.name, skill.id)
  );
}
function compactionCommit(messageID) {
  return {
    kind: "system",
    source: "system",
    messageID,
    partID: "compaction:header",
    text: "Compaction",
    phase: "start",
    compaction: true
  };
}
function compactionSummary(messageID, text, phase) {
  return {
    kind: "assistant",
    source: "assistant",
    messageID,
    partID: "compaction:summary",
    text,
    phase
  };
}
function compactionError(messageID, text) {
  return {
    kind: "error",
    source: "system",
    messageID,
    partID: "compaction:error",
    text,
    phase: "start"
  };
}
async function resolveSelectedModel(input, sdk, next) {
  if (next.model) return { providerID: next.model.providerID, id: next.model.modelID, variant: next.variant };
  if (!next.variant) return;
  const session = await sdk.session.get({ sessionID: input.sessionID }, { signal: next.signal }).then((response) => response.model);
  if (session) return { ...session, variant: next.variant };
  const fallback = await sdk.model.default(
    input.location ? {
      location: {
        directory: input.location.directory
      }
    } : void 0,
    { signal: next.signal }
  ).then((response) => response.data);
  if (!fallback) return;
  return { providerID: fallback.providerID, id: fallback.id, variant: next.variant };
}
async function createSessionTransport(input) {
  const controller = new AbortController();
  let sdk = input.sdk;
  let generation = 0;
  let activeAttempt;
  let settlementClient;
  input.signal?.addEventListener("abort", () => controller.abort(), { once: true });
  const state = {
    permissions: [],
    forms: [],
    globalForms: [],
    view: { type: "prompt" },
    messageIDs: /* @__PURE__ */ new Set(),
    promotedMessages: /* @__PURE__ */ new Set(),
    imageIDs: /* @__PURE__ */ new Set(),
    fragments: createFragmentReconciler(),
    tools: /* @__PURE__ */ new Map(),
    toolSources: /* @__PURE__ */ new Map(),
    finishedTools: /* @__PURE__ */ new Set(),
    toolMessages: /* @__PURE__ */ new Set(),
    quietText: /* @__PURE__ */ new Map(),
    skillMessages: /* @__PURE__ */ new Set(),
    shellCommands: /* @__PURE__ */ new Map(),
    shellStarted: /* @__PURE__ */ new Set(),
    shellEnded: /* @__PURE__ */ new Set(),
    connected: false,
    closed: false,
    initial: true,
    rootActive: false,
    executionEpoch: 0,
    errors: /* @__PURE__ */ new Set(),
    pending: /* @__PURE__ */ new Map(),
    admitted: /* @__PURE__ */ new Set(),
    stepModel: void 0
  };
  let readyResolve;
  let readyReject;
  const ready = new Promise((resolve, reject) => {
    readyResolve = resolve;
    readyReject = reject;
  });
  const abortReady = () => readyReject(new Error("Mini closed before the event stream connected"));
  controller.signal.addEventListener("abort", abortReady, { once: true });
  const offFooterClose = input.footer.onClose(() => controller.abort());
  const waitUntilConnected = async (signal) => {
    const abort = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal;
    while (!state.connected) {
      if (state.closed || controller.signal.aborted || input.footer.isClosed || signal?.aborted)
        throw new Error("Event stream aborted");
      await wait(25, abort);
    }
  };
  const current = (attempt) => !state.closed && !controller.signal.aborted && !attempt.signal.aborted && attempt.generation === generation && attempt.client === sdk;
  const subagents = createSubagentTracker({
    sessionID: input.sessionID,
    thinking: input.thinking,
    directory: input.location?.directory,
    signal: controller.signal,
    emit: () => {
      if (state.closed || input.footer.isClosed) return;
      const snapshot = subagents.snapshot();
      writeSessionOutput(
        { footer: input.footer, trace: input.trace },
        { commits: [], updates: [{ type: "stream.subagent", state: snapshot }] }
      );
      syncBlockers();
    }
  });
  controller.signal.addEventListener("abort", () => subagents.close(), { once: true });
  const paintIdle = (status) => {
    state.rootActive = false;
    write([], { phase: "idle", status });
  };
  const write = (commits, patch) => {
    if (state.closed || controller.signal.aborted || input.footer.isClosed) return;
    if (!state.initial && state.buffered === void 0)
      commits.forEach((commit) => {
        if (!commit.messageID || !commit.partID || commit.kind !== "assistant" && commit.kind !== "reasoning") {
          input.onCommit?.(commit);
          return;
        }
        const text = state.fragments.value({ messageID: commit.messageID, partID: commit.partID });
        input.onCommit?.({
          ...commit,
          text: commit.kind === "reasoning" && text ? `Thinking: ${text}` : text ?? commit.text
        });
      });
    writeSessionOutput(
      { footer: input.footer, trace: input.trace },
      { commits, updates: patch ? [{ type: "stream.patch", patch }] : void 0 }
    );
  };
  let syncedPending;
  const syncPending = () => {
    const prompts = [...state.pending.values()];
    const ids = prompts.map((item) => `${item.messageID}:${item.delivery}`);
    if (syncedPending?.length === ids.length && syncedPending.every((id, index) => id === ids[index])) return;
    syncedPending = ids;
    input.trace?.write("ui.patch", { pending: prompts.length });
    input.footer.event({ type: "queued.prompts", prompts });
  };
  const freshImages = (commits, render = true) => commits.filter((commit) => {
    const key = streamPartKey(commit.messageID, commit.partID);
    if (state.imageIDs.has(key)) return false;
    state.imageIDs.add(key);
    return render;
  });
  const renderUser = (messageID, text, files, skills, render = true) => {
    const visible = state.messageIDs.has(messageID);
    state.messageIDs.add(messageID);
    const images = freshImages(userImageCommits(messageID, files), render);
    if (!render) return;
    write([
      ...!visible && showTools() ? skillCommits(messageID, skills) : [],
      ...!visible && text.trim() ? [{ kind: "user", source: "system", text, phase: "start", messageID }] : [],
      ...images
    ]);
  };
  const mergePending = (item) => {
    const prompt = pendingPrompt(item);
    if (!prompt) return;
    if (state.promotedMessages.has(prompt.messageID)) {
      renderUser(prompt.messageID, prompt.prompt.text, prompt.files, prompt.skills);
      return;
    }
    state.admitted.add(prompt.messageID);
    state.pending.set(prompt.messageID, prompt);
    syncPending();
  };
  const promoteWait = (wait2, observed, messageID = wait2.messageID) => {
    const transition = messageID !== wait2.failureMessageID || (observed ? !wait2.promotionObserved : !wait2.promoted);
    wait2.promoted = true;
    if (observed) wait2.promotionObserved = true;
    if (!transition) return;
    wait2.failureMessageID = messageID;
    wait2.failureRendered = false;
    wait2.terminalError = void 0;
  };
  const syncBlockers = () => {
    if (state.closed || controller.signal.aborted || input.footer.isClosed) return;
    const descendant = subagents.snapshot();
    const next = pickBlockerView({
      permission: state.permissions[0] ?? descendant.permissions[0],
      form: state.forms[0] ?? descendant.forms[0] ?? state.globalForms[0]
    });
    if (next.type === "prompt" && state.view.type === "prompt") return;
    if (next.type !== "prompt" && state.view.type === next.type && next.request.id === state.view.request.id) return;
    state.view = next;
    writeSessionOutput(
      { footer: input.footer, trace: input.trace },
      {
        commits: [],
        updates: [
          {
            type: "stream.patch",
            patch: next.type === "prompt" ? { phase: state.rootActive ? "running" : "idle", status: blockerStatus(next) } : { status: blockerStatus(next) }
          },
          { type: "stream.view", view: next }
        ]
      }
    );
  };
  const sourcePending = (key) => state.permissions.some(
    (request) => request.source?.type === "tool" && permissionSourceKey(request.source.messageID, request.source.id) === key
  );
  const pruneToolSources = () => {
    for (const key of state.toolSources.keys()) {
      if (!state.tools.has(key) && !sourcePending(key)) state.toolSources.delete(key);
    }
  };
  const showTools = () => input.tools !== false;
  const rememberToolMessage = (messageID) => {
    state.toolMessages.add(messageID);
    state.quietText.delete(messageID);
  };
  const bufferQuietText = (messageID, partID, text, replace) => {
    if (!text || state.toolMessages.has(messageID)) return;
    const parts = state.quietText.get(messageID) ?? [];
    const current2 = parts.find((part) => part.partID === partID);
    if (current2) {
      current2.text = replace ? text : current2.text + text;
      return;
    }
    parts.push({ partID, text });
    state.quietText.set(messageID, parts);
  };
  const flushQuietText = (messageID) => {
    const parts = state.quietText.get(messageID);
    state.quietText.delete(messageID);
    if (!parts || state.toolMessages.has(messageID)) return;
    write(
      parts.filter((part) => part.text).map((part) => ({
        kind: "assistant",
        source: "assistant",
        text: part.text,
        phase: "progress",
        messageID,
        partID: part.partID
      }))
    );
  };
  const renderTool = (messageID, item, render = true) => {
    if (!showTools()) {
      rememberToolMessage(messageID);
      render = false;
    }
    const part = normalizeTool(item);
    const key = permissionSourceKey(messageID, part.id);
    if (state.finishedTools.has(key)) {
      if (sourcePending(key)) state.toolSources.set(key, part);
      else state.toolSources.delete(key);
      return;
    }
    state.toolSources.set(key, part);
    if (part.state.status === "streaming") {
      state.tools.set(key, { part, output: "", version: 0, started: false });
      return;
    }
    const current2 = state.tools.get(key);
    const output = toolOutputText(part.name, toolDisplayContent(part.state));
    const prefix = current2 ? output.startsWith(current2.output) : false;
    const version = current2 && !prefix ? current2.version + 1 : current2?.version ?? 0;
    const delta = current2 && prefix ? output.slice(current2.output.length) : output;
    if (part.state.status === "running") {
      const started = current2?.started === true;
      const ready2 = part.name !== "websearch" || typeof part.state.metadata.provider === "string";
      if (render && !started && ready2)
        write([toolCommit(part, messageID, "start", void 0, input.location?.directory, version)], {
          phase: "running",
          status: `running ${part.name}`
        });
      if (render && delta) write([toolCommit(part, messageID, "progress", delta, input.location?.directory, version)]);
      state.tools.set(key, { part, output, version, started: started || render && ready2 });
      return;
    }
    if (render && !current2?.started)
      write([toolCommit(part, messageID, "start", void 0, input.location?.directory, version)]);
    state.finishedTools.add(key);
    state.tools.delete(key);
    if (!sourcePending(key)) state.toolSources.delete(key);
    const images = freshImages(toolImageCommits(part, messageID), render);
    if (!render) return;
    const phase = toolFinalPhase(part);
    if (part.state.status === "error" && delta)
      write([toolCommit(part, messageID, "progress", delta, input.location?.directory, version)]);
    write([
      toolCommit(part, messageID, phase, phase === "progress" ? delta : void 0, input.location?.directory, version),
      ...images
    ]);
  };
  const renderMessage = (message, render) => {
    if (message.type === "user") {
      const waiting = state.wait?.messageID === message.id;
      const admitted = state.admitted.delete(message.id);
      if (state.wait && (admitted || waiting && state.wait.failureMessageID === message.id))
        promoteWait(state.wait, false, message.id);
      if (state.pending.delete(message.id)) syncPending();
      state.promotedMessages.add(message.id);
      renderUser(message.id, message.text, message.files, message.skills, render);
      return;
    }
    if (message.type === "skill") {
      if (state.wait?.messageID === message.id) promoteWait(state.wait, false);
      if (!render || !showTools() || state.skillMessages.has(message.id)) {
        state.skillMessages.add(message.id);
        return;
      }
      state.skillMessages.add(message.id);
      write([skillCommit(message.id, message.name)]);
      return;
    }
    if (message.type === "shell") {
      state.shellCommands.set(message.shellID, message.command);
      if (state.shellWait?.messageID === message.id) state.shellWait.id = message.shellID;
      const completed = message.time.completed !== void 0;
      if (!render) {
        if (completed) {
          state.shellStarted.add(message.shellID);
          state.shellEnded.add(message.shellID);
        }
        return;
      }
      if (!state.shellStarted.has(message.shellID)) {
        state.shellStarted.add(message.shellID);
        write([
          shellCommit(message.shellID, message.command, {
            text: "running shell",
            phase: "start",
            toolState: "running"
          })
        ]);
      }
      if (completed && message.output && !state.shellEnded.has(message.shellID)) {
        state.shellEnded.add(message.shellID);
        write(shellTerminal(message.shellID, message.command, message, message.output));
      }
      if (completed && state.shellWait?.id === message.shellID) state.shellWait.resolve();
      return;
    }
    if (message.type === "compaction") {
      const visible = state.messageIDs.has(message.id);
      state.messageIDs.add(message.id);
      if (message.status === "running") state.activeCompaction = message.id;
      if (message.status !== "running" && state.activeCompaction === message.id) state.activeCompaction = void 0;
      if (visible) return;
      if (message.status === "failed") {
        if (render && message.error.type !== "aborted")
          write([compactionCommit(message.id), compactionError(message.id, message.error.message)]);
        return;
      }
      const fragment = { messageID: message.id, partID: "compaction:summary" };
      const show = render || message.status === "running";
      state.fragments.project(fragment, message.summary, show);
      if (!show) return;
      write([
        compactionCommit(message.id),
        ...message.summary ? [compactionSummary(message.id, message.summary, "progress")] : [],
        ...message.status === "completed" ? [compactionSummary(message.id, "", "final")] : []
      ]);
      return;
    }
    if (message.type !== "assistant") return;
    state.messageIDs.add(message.id);
    const hasTools = message.content.some((item) => item.type === "tool");
    if (hasTools) rememberToolMessage(message.id);
    let textOrdinal = 0;
    let reasoningOrdinal = 0;
    for (const item of message.content) {
      if (item.type === "text") {
        const fragment = fragmentRef(message.id, "text", textOrdinal++);
        const visible = render && (showTools() || !hasTools);
        const update = state.fragments.project(fragment, item.text, visible);
        if (visible && item.text.length > update.previous.length)
          write([
            {
              kind: "assistant",
              source: "assistant",
              text: item.text.slice(update.previous.length),
              phase: "progress",
              messageID: message.id,
              partID: fragment.partID
            }
          ]);
        continue;
      }
      if (item.type === "reasoning") {
        const fragment = fragmentRef(message.id, "reasoning", reasoningOrdinal++);
        const update = state.fragments.project(fragment, item.text, render);
        if (render && input.thinking && item.text.length > update.previous.length)
          write([
            {
              kind: "reasoning",
              source: "reasoning",
              text: update.previous.length === 0 ? `Thinking: ${item.text}` : item.text.slice(update.previous.length),
              phase: "progress",
              messageID: message.id,
              partID: fragment.partID
            }
          ]);
        continue;
      }
      renderTool(message.id, item, render);
    }
    if (message.error && !state.errors.has(message.id)) {
      state.errors.add(message.id);
      if (!render) return;
      if (state.wait) state.wait.failureRendered = true;
      write([
        {
          kind: "error",
          source: "system",
          text: errorMessage(message.error),
          phase: "start",
          messageID: message.id
        }
      ]);
    }
  };
  const projectedMessages = async (client, signal) => {
    const limit = input.replayLimit ?? 200;
    const listed = [];
    let cursor;
    while (true) {
      const size = Math.min(limit - listed.length, 200);
      const page = await client.message.list(
        cursor ? { sessionID: input.sessionID, limit: size, cursor } : { sessionID: input.sessionID, limit: size, order: "desc" },
        { signal }
      );
      listed.push(...page.data.filter((message) => replayedTypes.has(message.type)));
      if (listed.length >= limit || page.data.length < size || !page.cursor.next) return listed.toReversed();
      cursor = page.cursor.next;
    }
  };
  const waitForSession = async (initial) => {
    let client = initial;
    while (true) {
      try {
        await client.experimental.session.wait({ sessionID: input.sessionID }, { signal: controller.signal });
        return client;
      } catch (error) {
        if (controller.signal.aborted || !(error instanceof ClientError) || error.reason !== "Transport") throw error;
        input.trace?.write("recv.wait.retry", { error: formatUnknownError(error) });
        await wait(250, controller.signal);
        await waitUntilConnected();
        client = sdk;
      }
    }
  };
  const settleSession = async (initial) => {
    const client = await waitForSession(initial);
    for (const message of await projectedMessages(client, controller.signal)) renderMessage(message, true);
    paintIdle(blockerStatus(state.view));
    await input.footer.idle();
  };
  const resolvePermissionSources = async (client, permissions, attempt) => {
    const pending = new Set(
      permissions.flatMap(
        (request) => request.source?.type === "tool" ? [permissionSourceKey(request.source.messageID, request.source.id)] : []
      )
    );
    const messageIDs = [
      ...new Set(
        permissions.flatMap((request) => {
          if (request.source?.type !== "tool") return [];
          const key = permissionSourceKey(request.source.messageID, request.source.id);
          return state.toolSources.has(key) ? [] : [request.source.messageID];
        })
      )
    ];
    const messages = await Promise.allSettled(
      messageIDs.map(
        (messageID) => client.session.message.get({ sessionID: input.sessionID, messageID }, { signal: attempt.signal })
      )
    );
    if (!current(attempt)) return permissions;
    for (const result of messages) {
      if (result.status !== "fulfilled" || result.value.type !== "assistant") continue;
      for (const item of result.value.content) {
        if (item.type !== "tool") continue;
        const key = permissionSourceKey(result.value.id, item.id);
        if (pending.has(key)) state.toolSources.set(key, normalizeTool(item));
      }
    }
    return permissions.map((request) => permissionTool(request, state.toolSources));
  };
  const hydrate = async (attempt, next) => {
    const client = attempt.client;
    const options = { signal: attempt.signal };
    const [projected, pending, permissions, forms, globals, active] = await Promise.all([
      projectedMessages(client, attempt.signal),
      client.session.inbox.list({ sessionID: input.sessionID }, options),
      client.permission.list({ sessionID: input.sessionID }, options),
      client.session.form.list({ sessionID: input.sessionID }, options),
      input.location ? client.form.list(
        {
          location: { directory: input.location.directory }
        },
        options
      ) : Promise.resolve(void 0),
      client.session.active(options)
    ]);
    if (!current(attempt)) return;
    state.pending = new Map(
      pending.flatMap((item) => {
        const prompt = pendingPrompt(item);
        return prompt ? [[prompt.messageID, prompt]] : [];
      })
    );
    syncPending();
    state.permissions = permissions;
    pruneToolSources();
    for (const message of projected) renderMessage(message, next.render);
    state.permissions = await resolvePermissionSources(client, permissions, attempt);
    if (!current(attempt)) return;
    pruneToolSources();
    state.forms = forms;
    state.globalForms = globals ? globals.data.filter((form) => form.sessionID === "global").map((form) => globalForm(form, globals.location)) : [];
    state.rootActive = input.sessionID in active;
    syncBlockers();
    await subagents.hydrate({
      sdk: client,
      messages: [...projected],
      active,
      signal: attempt.signal,
      reconnect: next.reconnect
    });
    if (!current(attempt)) return;
    write([], {
      phase: state.rootActive ? "running" : "idle",
      status: state.rootActive ? "assistant responding" : blockerStatus(state.view)
    });
    if (!state.rootActive && !next.reconnect) await input.footer.idle();
    if (!current(attempt)) return;
  };
  const apply = (attempt, event) => {
    if (!current(attempt)) return;
    const client = attempt.client;
    if (catalogEvents.has(event.type)) {
      if (input.location && event.location && event.location.directory !== input.location.directory)
        return;
      void refreshCatalog(attempt);
      return;
    }
    const source = sessionID(event);
    if (source === "global" && (event.type === "form.created" || event.type === "form.replied" || event.type === "form.cancelled")) {
      if (!sameLocation(event.location, input.location)) return;
      if (event.type === "form.created") {
        if (!state.globalForms.some((item) => item.id === event.data.form.id))
          state.globalForms.push(globalForm(event.data.form, event.location));
      } else {
        state.globalForms = state.globalForms.filter((item) => item.id !== event.data.id);
      }
      syncBlockers();
      return;
    }
    if (source !== input.sessionID) {
      if (source) subagents.foreign(client, source, event, attempt.signal);
      return;
    }
    input.trace?.write("recv.event", event);
    subagents.main(client, event, attempt.signal);
    if (event.type === "session.renamed") {
      input.onSessionTitle?.(event.data.title);
      return;
    }
    if (event.type === "session.inbox.enqueued") {
      if (event.data.item.type !== "user") return;
      mergePending({
        id: event.data.inboxID,
        sessionID: event.data.sessionID,
        time: { created: event.created },
        ...event.data.item
      });
      return;
    }
    if (event.type === "session.inbox.delivered") {
      if (state.wait) promoteWait(state.wait, true, event.data.inboxID);
      state.admitted.delete(event.data.inboxID);
      state.promotedMessages.add(event.data.inboxID);
      const pending = state.pending.get(event.data.inboxID);
      state.pending.delete(event.data.inboxID);
      syncPending();
      if (pending) renderUser(pending.messageID, pending.prompt.text, pending.files, pending.skills);
      write([], { phase: "running", status: "waiting for assistant" });
      return;
    }
    if (event.type === "session.inbox.delivery.changed") {
      const pending = state.pending.get(event.data.inboxID);
      if (!pending) return;
      state.pending.set(event.data.inboxID, { ...pending, delivery: event.data.delivery });
      syncPending();
      return;
    }
    if (event.type === "session.inbox.cancelled") {
      state.admitted.delete(event.data.inboxID);
      if (state.pending.delete(event.data.inboxID)) syncPending();
      return;
    }
    if (event.type === "session.step.started") {
      state.stepModel = { providerID: event.data.model.providerID, modelID: event.data.model.id };
      write([], { phase: "running", status: "assistant responding" });
      return;
    }
    if (event.type === "session.skill.activated") {
      const messageID = messageIDFromEvent(event.id);
      if (state.wait?.messageID === messageID) promoteWait(state.wait, true);
      if (state.skillMessages.has(messageID)) return;
      state.skillMessages.add(messageID);
      if (showTools()) write([skillCommit(messageID, event.data.name)]);
      return;
    }
    if (event.type === "session.compaction.started") {
      const messageID = event.data.inputID ?? messageIDFromEvent(event.id);
      state.activeCompaction = messageID;
      if (state.messageIDs.has(messageID)) return;
      state.messageIDs.add(messageID);
      write([compactionCommit(messageID)], { phase: "running", status: "compacting session" });
      return;
    }
    if (event.type === "session.compaction.delta") {
      if (!state.activeCompaction) return;
      const fragment = { messageID: state.activeCompaction, partID: "compaction:summary" };
      if (!state.fragments.delta(fragment, event.data.text)) return;
      write([compactionSummary(state.activeCompaction, event.data.text, "progress")]);
      return;
    }
    if (event.type === "session.compaction.ended") {
      if (!state.activeCompaction) return;
      const messageID = state.activeCompaction;
      state.activeCompaction = void 0;
      const update = state.fragments.end({ messageID, partID: "compaction:summary" }, event.data.text);
      write([
        ...event.data.text.length > update.previous.length ? [compactionSummary(messageID, event.data.text.slice(update.previous.length), "progress")] : [],
        compactionSummary(messageID, "", "final")
      ]);
      return;
    }
    if (event.type === "session.compaction.failed") {
      if (!state.activeCompaction) return;
      const messageID = state.activeCompaction;
      state.activeCompaction = void 0;
      if (event.data.error.type === "aborted") {
        write([compactionSummary(messageID, "", "final")]);
        return;
      }
      write([compactionSummary(messageID, "", "final"), compactionError(messageID, event.data.error.message)]);
      return;
    }
    if (event.type === "session.shell.started") {
      state.shellCommands.set(event.data.shell.id, event.data.shell.command);
      const wait2 = state.shellWait;
      if (wait2?.eventID === event.id) wait2.id = event.data.shell.id;
      if (state.shellStarted.has(event.data.shell.id)) return;
      state.shellStarted.add(event.data.shell.id);
      write(
        [
          shellCommit(event.data.shell.id, event.data.shell.command, {
            text: "running shell",
            phase: "start",
            toolState: "running"
          })
        ],
        {
          phase: "running",
          status: "running shell"
        }
      );
      return;
    }
    if (event.type === "session.shell.ended") {
      const command = state.shellCommands.get(event.data.shell.id) ?? event.data.shell.command;
      const commits = [];
      if (!state.shellStarted.has(event.data.shell.id)) {
        state.shellStarted.add(event.data.shell.id);
        if (command)
          commits.push(
            shellCommit(event.data.shell.id, command, { text: "running shell", phase: "start", toolState: "running" })
          );
      }
      if (!state.shellEnded.has(event.data.shell.id)) {
        state.shellEnded.add(event.data.shell.id);
        commits.push(...shellTerminal(event.data.shell.id, command, event.data.shell, event.data.output));
      }
      const wait2 = state.shellWait;
      const owned = wait2?.id === event.data.shell.id;
      write(commits, owned || state.wait || state.shellWait ? void 0 : { phase: "idle", status: "" });
      if (owned) wait2.resolve();
      return;
    }
    if (event.type === "session.text.started") {
      return;
    }
    if (event.type === "session.text.delta") {
      const fragment = fragmentRef(event.data.assistantMessageID, "text", event.data.ordinal);
      if (!state.fragments.delta(fragment, event.data.delta)) return;
      if (!showTools()) {
        bufferQuietText(event.data.assistantMessageID, fragment.partID, event.data.delta, false);
        return;
      }
      write([
        {
          kind: "assistant",
          source: "assistant",
          text: event.data.delta,
          phase: "progress",
          messageID: event.data.assistantMessageID,
          partID: fragment.partID
        }
      ]);
      return;
    }
    if (event.type === "session.text.ended") {
      const update = state.fragments.end(
        fragmentRef(event.data.assistantMessageID, "text", event.data.ordinal),
        event.data.text
      );
      if (!showTools()) {
        bufferQuietText(event.data.assistantMessageID, update.partID, event.data.text, true);
        return;
      }
      if (event.data.text.length > update.previous.length)
        write([
          {
            kind: "assistant",
            source: "assistant",
            text: event.data.text.slice(update.previous.length),
            phase: "progress",
            messageID: event.data.assistantMessageID,
            partID: update.partID
          }
        ]);
      return;
    }
    if (event.type === "session.reasoning.started") {
      return;
    }
    if (event.type === "session.reasoning.delta") {
      const update = state.fragments.delta(
        fragmentRef(event.data.assistantMessageID, "reasoning", event.data.ordinal),
        event.data.delta
      );
      if (!update) return;
      if (input.thinking)
        write([
          {
            kind: "reasoning",
            source: "reasoning",
            text: update.previous ? event.data.delta : `Thinking: ${event.data.delta}`,
            phase: "progress",
            messageID: event.data.assistantMessageID,
            partID: update.partID
          }
        ]);
      return;
    }
    if (event.type === "session.reasoning.ended") {
      const update = state.fragments.end(
        fragmentRef(event.data.assistantMessageID, "reasoning", event.data.ordinal),
        event.data.text
      );
      if (input.thinking && event.data.text.length > update.previous.length)
        write([
          {
            kind: "reasoning",
            source: "reasoning",
            text: update.previous ? event.data.text.slice(update.previous.length) : `Thinking: ${event.data.text}`,
            phase: "progress",
            messageID: event.data.assistantMessageID,
            partID: update.partID
          }
        ]);
      return;
    }
    if (event.type === "session.tool.input.started") {
      renderTool(event.data.assistantMessageID, {
        type: "tool",
        id: event.data.id,
        name: event.data.name,
        state: { status: "streaming", input: "" },
        time: { created: event.created }
      });
      return;
    }
    if (event.type === "session.tool.input.delta" || event.type === "session.tool.input.ended") {
      const current2 = state.tools.get(streamPartKey(event.data.assistantMessageID, event.data.id));
      if (!current2 || current2.part.state.status !== "streaming") return;
      renderTool(event.data.assistantMessageID, {
        ...current2.part,
        state: {
          status: "streaming",
          input: event.type === "session.tool.input.ended" ? event.data.text : current2.part.state.input + event.data.delta
        }
      });
      return;
    }
    if (event.type === "session.tool.called") {
      const key = streamPartKey(event.data.assistantMessageID, event.data.id);
      if (state.finishedTools.has(key)) return;
      const current2 = state.tools.get(key);
      const item = {
        type: "tool",
        id: event.data.id,
        name: current2?.part.name ?? "tool",
        executed: event.data.executed,
        native: event.data.native,
        state: { status: "running", input: event.data.input, metadata: {} },
        time: { created: current2?.part.time.created ?? event.created, ran: event.created }
      };
      renderTool(event.data.assistantMessageID, item);
      return;
    }
    if (event.type === "session.tool.progress") {
      const key = streamPartKey(event.data.assistantMessageID, event.data.id);
      if (state.finishedTools.has(key)) return;
      const current2 = state.tools.get(key);
      const part = current2?.part;
      renderTool(event.data.assistantMessageID, {
        type: "tool",
        id: event.data.id,
        name: part?.name ?? "tool",
        executed: part?.executed,
        native: part?.native,
        state: {
          status: "running",
          input: part && part.state.status !== "streaming" ? part.state.input : {},
          metadata: event.data.metadata
        },
        time: { created: part?.time.created ?? event.created, ran: part?.time.ran ?? event.created }
      });
      return;
    }
    if (event.type === "session.tool.success" || event.type === "session.tool.failed") {
      const current2 = state.tools.get(streamPartKey(event.data.assistantMessageID, event.data.id));
      const part = current2?.part;
      const failed = event.type === "session.tool.failed";
      const item = {
        type: "tool",
        id: event.data.id,
        name: part?.name ?? "tool",
        executed: event.data.executed,
        native: event.data.native ? { ...part?.native, ...event.data.native } : part?.native,
        state: failed ? {
          status: "error",
          input: part && part.state.status !== "streaming" ? part.state.input : {},
          metadata: event.data.metadata,
          content: event.data.content,
          error: event.data.error
        } : {
          status: "completed",
          input: part && part.state.status !== "streaming" ? part.state.input : {},
          metadata: event.data.metadata,
          content: event.data.content
        },
        time: { created: part?.time.created ?? event.created, ran: part?.time.ran, completed: event.created }
      };
      renderTool(event.data.assistantMessageID, item);
      return;
    }
    if (event.type === "permission.asked") {
      if (!state.permissions.some((item) => item.id === event.data.id))
        state.permissions.push(permissionTool(event.data, state.toolSources));
      syncBlockers();
      return;
    }
    if (event.type === "permission.replied") {
      state.permissions = state.permissions.filter((item) => item.id !== event.data.requestID);
      pruneToolSources();
      syncBlockers();
      return;
    }
    if (event.type === "form.created") {
      if (!state.forms.some((item) => item.id === event.data.form.id)) state.forms.push(event.data.form);
      syncBlockers();
      return;
    }
    if (event.type === "form.replied" || event.type === "form.cancelled") {
      state.forms = state.forms.filter((item) => item.id !== event.data.id);
      syncBlockers();
      return;
    }
    if (event.type === "session.step.ended") {
      const total = event.data.tokens.input + event.data.tokens.output + event.data.tokens.reasoning + event.data.tokens.cache.read + event.data.tokens.cache.write;
      const limit = state.stepModel ? input.contextLimit?.(state.stepModel) : void 0;
      state.stepModel = void 0;
      if (!showTools()) flushQuietText(event.data.assistantMessageID);
      write([], {
        usage: total > 0 || event.data.cost ? {
          tokens: total,
          percent: limit ? Math.round(total / limit * 100) : void 0,
          cost: event.data.cost || void 0
        } : void 0
      });
      return;
    }
    if (event.type === "session.step.failed") {
      state.stepModel = void 0;
      if (!showTools()) flushQuietText(event.data.assistantMessageID);
      const rendered = state.errors.has(event.data.assistantMessageID);
      state.errors.add(event.data.assistantMessageID);
      if (state.wait) state.wait.failureRendered = true;
      if (rendered) return;
      write([
        {
          kind: "error",
          source: "system",
          text: errorMessage(event.data.error),
          phase: "start",
          messageID: event.data.assistantMessageID
        }
      ]);
      return;
    }
    if (event.type === "session.execution.started") {
      state.executionEpoch++;
      state.rootActive = true;
      write([], { phase: "running" });
      return;
    }
    if (event.type === "session.execution.succeeded" || event.type === "session.execution.failed" || event.type === "session.execution.interrupted") {
      state.executionEpoch++;
      if (!showTools()) for (const messageID of [...state.quietText.keys()]) flushQuietText(messageID);
      paintIdle("");
      const current2 = state.wait;
      if (!current2) return;
      if (current2.interrupted && event.type === "session.execution.interrupted" && event.data.reason === "user") {
        return;
      }
      if (event.type === "session.execution.failed") {
        if (!current2.failureRendered) current2.terminalError = new Error(errorMessage(event.data.error));
        return;
      }
      if (event.type === "session.execution.interrupted") {
        current2.terminalError = new Error(`Session interrupted: ${event.data.reason}`);
      }
    }
  };
  const receive = (attempt, event) => {
    if (!current(attempt)) return;
    if (state.buffered?.attempt === attempt) {
      state.buffered.events.push(event);
      return;
    }
    apply(attempt, event);
  };
  const hydration = /* @__PURE__ */ new Map();
  const serializeHydration = (attempt, run) => {
    const previous = hydration.get(attempt.generation) ?? Promise.resolve();
    const task = previous.then(run, run);
    const tail = task.then(
      () => {
      },
      () => {
      }
    );
    hydration.set(attempt.generation, tail);
    void tail.then(() => {
      if (hydration.get(attempt.generation) === tail) hydration.delete(attempt.generation);
    });
    return task;
  };
  const settleHydration = async () => {
    while (hydration.size > 0) await Promise.all(hydration.values());
  };
  const catalogRefreshes = /* @__PURE__ */ new Map();
  const refreshCatalog = (attempt) => {
    if (!current(attempt)) return Promise.resolve();
    const task = Promise.resolve(input.onCatalogRefresh?.(attempt.signal)).then(() => {
    }).catch(() => {
    });
    const refreshes = catalogRefreshes.get(attempt.generation) ?? /* @__PURE__ */ new Set();
    refreshes.add(task);
    catalogRefreshes.set(attempt.generation, refreshes);
    void task.finally(() => {
      refreshes.delete(task);
      if (refreshes.size === 0 && catalogRefreshes.get(attempt.generation) === refreshes)
        catalogRefreshes.delete(attempt.generation);
    });
    return task;
  };
  const settleCatalogRefreshes = async () => {
    while (catalogRefreshes.size > 0)
      await Promise.all([...catalogRefreshes.values()].flatMap((refreshes) => [...refreshes]));
  };
  const connect = async () => {
    while (!controller.signal.aborted && !input.footer.isClosed) {
      const client = sdk;
      const error = await (async () => {
        const connection2 = new AbortController();
        const abortConnection = () => connection2.abort();
        controller.signal.addEventListener("abort", abortConnection, { once: true });
        const attempt = { client, signal: connection2.signal, generation: ++generation };
        const stream = client.event.subscribe({ signal: connection2.signal })[Symbol.asyncIterator]();
        activeAttempt = attempt;
        try {
          const first = await nextEvent(stream, connection2.signal);
          if (first.done || first.value.type !== "server.connected") throw new Error("Event stream disconnected");
          const buffered = [];
          let booting = true;
          const consume = (async () => {
            while (true) {
              const next = await nextEvent(stream, connection2.signal);
              if (next.done) throw new Error("Event stream disconnected");
              if (booting) buffered.push(next.value);
              else receive(attempt, next.value);
            }
          })();
          await Promise.race([
            serializeHydration(
              attempt,
              () => hydrate(attempt, {
                render: state.initial ? input.replay === true : true,
                reconnect: !state.initial
              })
            ),
            consume
          ]);
          if (!current(attempt)) throw new Error("Event stream disconnected");
          state.initial = false;
          for (const event of buffered.splice(0)) apply(attempt, event);
          if (!current(attempt)) throw new Error("Event stream disconnected");
          booting = false;
          state.connected = true;
          readyResolve();
          void refreshCatalog(attempt);
          await consume;
        } finally {
          connection2.abort();
          if (activeAttempt === attempt) activeAttempt = void 0;
          if (state.buffered?.attempt === attempt) state.buffered = void 0;
          if (generation === attempt.generation) generation++;
          controller.signal.removeEventListener("abort", abortConnection);
          void stream.return?.(void 0).catch(() => {
          });
        }
      })().catch((error2) => error2);
      state.connected = false;
      if (controller.signal.aborted || input.footer.isClosed) return;
      input.trace?.write("recv.reconnect", { error: formatUnknownError(error) });
      write([], { phase: "running", status: "reconnecting" });
      if (input.reconnect) {
        try {
          const next = await input.reconnect(controller.signal);
          if (controller.signal.aborted || input.footer.isClosed) return;
          sdk = next;
          input.onClient?.(next);
        } catch (resolveError) {
          if (controller.signal.aborted || input.footer.isClosed) return;
          input.trace?.write("recv.reresolve", { error: formatUnknownError(resolveError) });
        }
      }
      await wait(250, controller.signal);
    }
  };
  const connection = connect();
  try {
    await ready;
  } catch (error) {
    offFooterClose();
    controller.abort();
    await connection.catch(() => {
    });
    await settleHydration();
    await settleCatalogRefreshes();
    await subagents.ready();
    throw error;
  } finally {
    controller.signal.removeEventListener("abort", abortReady);
  }
  const runShellTurn = async (next) => {
    if (state.wait || state.shellWait) throw new Error("prompt already running");
    await waitUntilConnected(next.signal);
    const client = sdk;
    const abort = new AbortController();
    const onAbort = () => abort.abort();
    next.signal?.addEventListener("abort", onAbort, { once: true });
    let rendered;
    const output = new Promise((resolve) => {
      rendered = resolve;
    });
    const messageID = ID.create();
    const eventID = eventIDFromMessage(messageID);
    const active = {
      eventID,
      messageID,
      resolve: rendered,
      abort: () => abort.abort()
    };
    state.shellWait = active;
    input.trace?.write("send.shell", { sessionID: input.sessionID, id: messageID, command: next.prompt.text });
    write([], { phase: "running", status: "running shell" });
    try {
      await client.session.shell(
        { sessionID: input.sessionID, id: messageID, command: next.prompt.text },
        { signal: abort.signal }
      );
      await Promise.race([output, wait(SHELL_OUTPUT_GRACE_MS, abort.signal)]);
    } catch (error) {
      if (abort.signal.aborted) return;
      throw error;
    } finally {
      next.signal?.removeEventListener("abort", onAbort);
      if (state.shellWait === active) state.shellWait = void 0;
    }
  };
  const runTurnWait = async (next, messageID, client, send, onAdmitted) => {
    const active = {
      messageID,
      failureMessageID: messageID,
      promoted: false,
      promotionObserved: false,
      interrupted: false,
      failureRendered: false
    };
    state.wait = active;
    const interrupt = () => {
      active.interrupted = true;
      void sdk.session.interrupt({ sessionID: input.sessionID, resume: true }).catch(() => {
      });
    };
    next.signal?.addEventListener("abort", interrupt, { once: true });
    try {
      const admitted = await send();
      if (admitted) mergePending(admitted);
      onAdmitted?.();
      await settleSession(client);
      if (active.terminalError && !active.failureRendered)
        write([
          {
            kind: "error",
            source: "system",
            text: active.terminalError.message,
            phase: "start",
            messageID: active.failureMessageID
          }
        ]);
    } catch (error) {
      if (next.signal?.aborted) return;
      throw error;
    } finally {
      next.signal?.removeEventListener("abort", interrupt);
      if (state.wait === active) state.wait = void 0;
    }
  };
  const performResizeReplay = async (attempt, next) => {
    if (!input.replay || !state.connected || !current(attempt) || state.closed || input.footer.isClosed) return false;
    const localRows = next.localRows();
    const buffered = [];
    const replayBuffer = { attempt, events: buffered };
    let failure;
    let reset = false;
    state.buffered = replayBuffer;
    try {
      await input.footer.idle();
      if (!current(attempt)) return false;
      await next.reset();
      if (!current(attempt)) return false;
      reset = true;
      state.messageIDs.clear();
      state.imageIDs.clear();
      state.fragments.clear();
      state.tools.clear();
      state.toolSources.clear();
      state.finishedTools.clear();
      state.toolMessages.clear();
      state.quietText.clear();
      state.skillMessages.clear();
      state.shellCommands.clear();
      state.shellStarted.clear();
      state.activeCompaction = void 0;
      state.shellEnded.clear();
      state.errors.clear();
      await hydrate(attempt, { render: true });
    } catch (error) {
      failure = error;
    } finally {
      if (state.buffered === replayBuffer) state.buffered = void 0;
    }
    if (!current(attempt)) return false;
    try {
      if (reset) {
        for (const row of localRows) {
          if (row.commit.image && row.commit.messageID && row.commit.partID) {
            const key = streamPartKey(row.commit.messageID, row.commit.partID);
            if (state.imageIDs.has(key)) continue;
            state.imageIDs.add(key);
            input.footer.append(row.commit);
            continue;
          }
          if (row.commit.messageID && row.commit.partID && (row.commit.kind === "assistant" || row.commit.kind === "reasoning")) {
            const prefix = row.commit.kind === "reasoning" ? "Thinking: " : "";
            const text = row.commit.text.startsWith(prefix) ? row.commit.text.slice(prefix.length) : row.commit.text;
            const restored = state.fragments.restore(
              { messageID: row.commit.messageID, partID: row.commit.partID },
              text
            );
            if (restored.type === "covered") continue;
            if (restored.type === "append") {
              if (restored.suffix)
                input.footer.append(restored.suffix === text ? row.commit : { ...row.commit, text: restored.suffix });
              continue;
            }
          }
          if (row.commit.kind === "error" && row.commit.messageID) {
            if (state.errors.has(row.commit.messageID)) continue;
            state.errors.add(row.commit.messageID);
            input.footer.append(row.commit);
            continue;
          }
          if (row.commit.messageID && state.messageIDs.has(row.commit.messageID)) continue;
          input.footer.append(row.commit);
        }
      }
    } finally {
      for (const event of buffered) apply(attempt, event);
    }
    if (reset) await input.footer.idle();
    if (failure) throw failure;
    return true;
  };
  let resizeReplay;
  let queuedResizeReplay;
  let closing;
  const admitPrompt = async (next, client, delivery) => {
    const messageID = next.prompt.messageID;
    if (!messageID) throw new Error("Prompt message ID is required");
    const command = next.prompt.command;
    const attachments = await prepareAttachments(next, command ? "command" : "prompt", input.readTextFile);
    const agents = promptAgents(next);
    const skills = promptSkills(next);
    if (!command) {
      input.trace?.write("send.prompt", { sessionID: input.sessionID, messageID, delivery });
      return client.session.prompt(
        {
          sessionID: input.sessionID,
          id: messageID,
          text: [next.prompt.text, ...attachments.text].join("\n\n"),
          files: attachments.files.length ? attachments.files : void 0,
          agents: agents.length ? agents : void 0,
          skills: skills.length ? skills : void 0,
          delivery
        },
        { signal: next.signal }
      );
    }
    input.trace?.write("send.command", { sessionID: input.sessionID, messageID, command: command.name, delivery });
    return client.session.command(
      {
        sessionID: input.sessionID,
        name: command.name,
        text: command.arguments,
        files: attachments.files.length ? attachments.files : void 0,
        agents: agents.length ? agents : void 0,
        skills: skills.length ? skills : void 0,
        delivery
      },
      { signal: next.signal }
    );
  };
  const replayOnResize = (next) => {
    queuedResizeReplay = next;
    if (resizeReplay) return resizeReplay;
    resizeReplay = (async () => {
      let replayed = false;
      let failure;
      while (queuedResizeReplay) {
        const next2 = queuedResizeReplay;
        queuedResizeReplay = void 0;
        const attempt = activeAttempt;
        if (!attempt || !current(attempt)) continue;
        try {
          replayed = await serializeHydration(attempt, () => performResizeReplay(attempt, next2)) || replayed;
        } catch (error) {
          failure ??= error;
        }
      }
      if (failure) throw failure;
      return replayed;
    })().finally(() => {
      resizeReplay = void 0;
    });
    return resizeReplay;
  };
  return {
    async admitPromptTurn(next, delivery) {
      if (next.prompt.mode === "shell") throw new Error("This prompt cannot be queued");
      await waitUntilConnected(next.signal);
      const client = sdk;
      if (!next.prompt.command && next.agent)
        await client.session.switchAgent({ sessionID: input.sessionID, agent: next.agent }, { signal: next.signal });
      if (!next.prompt.command) {
        const selected = await resolveSelectedModel(input, client, next);
        if (next.variant && !selected) throw new Error("Cannot select a variant before selecting a model");
        if (selected)
          await client.session.switchModel({ sessionID: input.sessionID, model: selected }, { signal: next.signal });
      }
      const admitted = await admitPrompt(next, client, delivery);
      if (admitted) mergePending(admitted);
      settlementClient = client;
    },
    async waitForIdle() {
      const client = settlementClient ?? sdk;
      await settleSession(client);
      if (settlementClient === client) settlementClient = void 0;
    },
    async runPromptTurn(next, admitted) {
      if (next.prompt.mode === "shell") {
        await runShellTurn(next);
        return;
      }
      if (state.wait || state.shellWait) throw new Error("prompt already running");
      await waitUntilConnected(next.signal);
      const client = sdk;
      const messageID = next.prompt.messageID;
      if (!messageID) throw new Error("Prompt message ID is required");
      const command = next.prompt.command;
      if (command) {
        await admitPrompt(next, client, next.prompt.delivery ?? "steer");
        admitted?.();
        return;
      }
      if (next.agent) {
        await client.session.switchAgent({ sessionID: input.sessionID, agent: next.agent }, { signal: next.signal });
      }
      const selected = await resolveSelectedModel(input, client, next);
      if (next.variant && !selected) throw new Error("Cannot select a variant before selecting a model");
      if (selected)
        await client.session.switchModel({ sessionID: input.sessionID, model: selected }, { signal: next.signal });
      await runTurnWait(
        next,
        messageID,
        client,
        () => admitPrompt(next, client, next.prompt.delivery ?? "steer"),
        admitted
      );
    },
    async interruptActiveTurn() {
      const shell = state.shellWait;
      if (shell) {
        shell.abort();
        return;
      }
      if (state.wait) state.wait.interrupted = true;
      const epoch = state.executionEpoch;
      await sdk.session.interrupt({ sessionID: input.sessionID, resume: true }).then(
        () => {
          if (state.executionEpoch === epoch) paintIdle(blockerStatus(state.view));
        },
        () => {
        }
      );
    },
    selectSubagent(sessionID2) {
      subagents.select(sdk, sessionID2);
    },
    settleForm(sessionID2, formID) {
      if (sessionID2 === input.sessionID) state.forms = state.forms.filter((item) => item.id !== formID);
      else if (sessionID2 === "global") state.globalForms = state.globalForms.filter((item) => item.id !== formID);
      else subagents.settleForm(sessionID2, formID);
      syncBlockers();
    },
    replayOnResize,
    close() {
      if (!closing) {
        state.closed = true;
        generation++;
        offFooterClose();
        controller.abort();
        closing = (async () => {
          await connection.catch(() => {
          });
          await settleHydration();
          await resizeReplay?.catch(() => {
          });
          await settleCatalogRefreshes();
          await subagents.ready();
        })();
      }
      return closing;
    }
  };
}

export { createSessionTransport, formatUnknownError };
