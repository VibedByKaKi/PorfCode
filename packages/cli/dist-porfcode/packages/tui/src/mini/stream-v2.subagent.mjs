import { titlecase } from '../util/locale.mjs';
import { fragmentRef, createFragmentReconciler } from './stream-v2.fragment.mjs';
import { userImageCommits, toolImageCommits } from './stream-v2.image.mjs';
import { normalizeTool, toolOutputText, toolView } from './tool.mjs';
import { canonicalToolName, toolDisplayContent } from '../util/tool-display.mjs';
import { isRecord } from '../util/record.mjs';

const CHILD_MESSAGE_LIMIT = 80;
const CHILD_FRAME_LIMIT = 80;
const CHILD_EVENT_BUFFER_LIMIT = 64;
const FAMILY_LIST_LIMIT = 100;
const FAMILY_DISCOVERY_CONCURRENCY = 8;
const BLOCKER_RETRY_INITIAL_MS = 50;
const BLOCKER_RETRY_MAX_MS = 2e3;
const FALLBACK_LABEL = "Subagent";
function toolCommit(input, messageID, phase, value, directory, version = 0) {
  const part = normalizeTool(input);
  const status = part.state.status;
  const output = status === "streaming" ? "" : toolOutputText(part.name, toolDisplayContent(part.state));
  const partial = status === "error" && phase === "progress" && value !== void 0;
  const text2 = status === "running" || partial ? value ?? (part.name === "subagent" ? "running subagent" : `running ${part.name}`) : status === "completed" ? value ?? output : status === "error" ? part.state.error.message : "";
  return {
    kind: "tool",
    source: "tool",
    text: text2,
    phase,
    messageID,
    partID: `prt_${part.id}${version > 0 ? `:snapshot:${version}` : ""}`,
    tool: part.name,
    directory,
    part,
    toolState: status === "error" && !partial ? "error" : status === "completed" ? "completed" : "running",
    toolError: status === "error" && !partial ? part.state.error.message : void 0
  };
}
function toolFinalPhase(part) {
  const tool = normalizeTool(part);
  if (tool.state.status !== "completed") return "final";
  return toolView(tool.name).output && toolOutputText(tool.name, tool.state.content) ? "progress" : "final";
}
function record(value) {
  return isRecord(value) ? value : void 0;
}
function text(value) {
  if (typeof value !== "string") return void 0;
  const next = value.trim();
  return next || void 0;
}
function sourceKey(messageID, id) {
  return `${messageID}\0${id}`;
}
function permissionTool(request, tools) {
  if (request.source?.type !== "tool") return request;
  const tool = tools.get(sourceKey(request.source.messageID, request.source.id));
  return tool ? { ...request, tool } : request;
}
function blockerCategory(event) {
  if (event.type === "permission.asked" || event.type === "permission.replied") return "permission";
  if (event.type === "form.created" || event.type === "form.replied" || event.type === "form.cancelled") return "form";
}
function childSessionID(metadata) {
  const sessionID = text(metadata?.sessionID);
  if (!sessionID || !sessionID.startsWith("ses")) return void 0;
  const status = metadata?.status;
  if (status !== "running" && status !== "completed") return void 0;
  return { sessionID, running: status === "running" };
}
function tab(child) {
  return {
    sessionID: child.sessionID,
    label: child.label,
    description: child.description || child.title || "",
    status: child.status,
    title: child.title
  };
}
function createSubagentTracker(input) {
  const children = /* @__PURE__ */ new Map();
  const pendingCalls = /* @__PURE__ */ new Map();
  const checked = /* @__PURE__ */ new Set();
  const pendingEvents = /* @__PURE__ */ new Map();
  const hydrationEvents = /* @__PURE__ */ new Map();
  const hydrationOverflow = /* @__PURE__ */ new Set();
  const hydrations = /* @__PURE__ */ new Map();
  const blockerEvents = /* @__PURE__ */ new Map();
  const blockerHydrations = /* @__PURE__ */ new Map();
  const blockerRetryTimers = /* @__PURE__ */ new Map();
  const blockerRetryAttempts = /* @__PURE__ */ new Map();
  const discoveryJobs = /* @__PURE__ */ new Map();
  const discoveryQueue = [];
  let activeDiscoveries = 0;
  let selected;
  let blockerEpoch = 0;
  let closed = false;
  const active = (signal = input.signal) => !closed && !input.signal.aborted && !signal.aborted;
  const admitChild = (sessionID) => {
    const existing = children.get(sessionID);
    if (!existing && children.size >= FAMILY_LIST_LIMIT) return;
    const child = existing ?? {
      sessionID,
      label: FALLBACK_LABEL,
      description: "",
      status: "running",
      lastUpdatedAt: 0,
      frames: [],
      fragments: createFragmentReconciler(),
      tools: /* @__PURE__ */ new Map(),
      toolSources: /* @__PURE__ */ new Map(),
      finishedTools: /* @__PURE__ */ new Set(),
      permissions: [],
      forms: [],
      messageIDs: /* @__PURE__ */ new Set(),
      prompts: /* @__PURE__ */ new Map(),
      hydrated: false,
      detailStale: false,
      blockersHydrated: false
    };
    if (!existing) children.set(sessionID, child);
    const buffered = pendingEvents.get(sessionID);
    if (buffered) {
      pendingEvents.delete(sessionID);
      for (const event of buffered) reduce(child, event);
    }
    return child;
  };
  const touch = (child, timestamp) => {
    child.lastUpdatedAt = Math.max(child.lastUpdatedAt, timestamp ?? Date.now());
  };
  const notifyDetail = (child) => {
    if (child.sessionID === selected) input.emit();
  };
  const setFrame = (child, key, commit) => {
    const index = child.frames.findIndex((item) => item.key === key);
    if (index === -1) {
      child.frames.push({ key, commit });
      if (child.frames.length > CHILD_FRAME_LIMIT) child.frames.splice(0, child.frames.length - CHILD_FRAME_LIMIT);
      return;
    }
    child.frames[index] = { key, commit };
  };
  const applyMeta = (child, meta) => {
    if (!meta) return;
    const agent = text(meta.agent);
    if (agent) child.label = titlecase(agent);
    const description = text(meta.description);
    if (description) child.description = description;
  };
  const userFrame = (child, messageID, prompt) => {
    if (child.messageIDs.has(messageID)) return false;
    child.messageIDs.add(messageID);
    if (prompt.text.trim())
      setFrame(child, `user:${messageID}`, {
        kind: "user",
        source: "system",
        text: prompt.text,
        phase: "start",
        messageID
      });
    for (const commit of userImageCommits(messageID, prompt.files))
      setFrame(child, sourceKey(messageID, commit.partID), commit);
    return true;
  };
  const childTool = (child, item, messageID) => {
    const part = normalizeTool(item);
    const key = sourceKey(messageID, part.id);
    const frame = `tool:${key}`;
    child.toolSources.set(key, part);
    if (part.state.status === "streaming") {
      child.tools.set(key, { part });
      return;
    }
    const current = child.tools.get(key);
    const output = toolOutputText(part.name, toolDisplayContent(part.state));
    if (part.state.status === "running") {
      const ready = part.name !== "websearch" || typeof part.state.metadata.provider === "string";
      const awaitingProvider = current?.part.name === "websearch" && current.part.state.status === "running" && typeof current.part.state.metadata.provider !== "string";
      if (ready && (!current || current.part.state.status === "streaming" || awaitingProvider))
        setFrame(child, frame, toolCommit(part, messageID, "start", void 0, input.directory));
      if (output) setFrame(child, frame, toolCommit(part, messageID, "progress", output, input.directory));
      child.tools.set(key, { part });
      return;
    }
    child.finishedTools.add(key);
    child.tools.delete(key);
    const partial = part.state.status === "error" && output;
    if (partial) setFrame(child, frame, toolCommit(part, messageID, "progress", output, input.directory));
    setFrame(
      child,
      partial ? `${frame}:final` : frame,
      toolCommit(part, messageID, toolFinalPhase(part), void 0, input.directory)
    );
    for (const commit of toolImageCommits(part, messageID)) setFrame(child, sourceKey(messageID, commit.partID), commit);
  };
  const rebuild = (child, messages) => {
    child.frames = [];
    child.fragments.clear();
    child.finishedTools.clear();
    child.toolSources.clear();
    child.messageIDs.clear();
    for (const message of messages) {
      if (message.type === "user") {
        child.prompts.delete(message.id);
        userFrame(child, message.id, message);
        continue;
      }
      if (message.type !== "assistant") continue;
      child.messageIDs.add(message.id);
      let textOrdinal = 0;
      let reasoningOrdinal = 0;
      for (const item of message.content) {
        if (item.type === "text") {
          const fragment = fragmentRef(message.id, "text", textOrdinal++);
          const update = child.fragments.project(fragment, item.text, true);
          setFrame(child, update.key, {
            kind: "assistant",
            source: "assistant",
            text: item.text,
            phase: "progress",
            messageID: message.id,
            partID: fragment.partID
          });
          continue;
        }
        if (item.type === "reasoning") {
          const fragment = fragmentRef(message.id, "reasoning", reasoningOrdinal++);
          const update = child.fragments.project(fragment, item.text, true);
          if (input.thinking)
            setFrame(child, update.key, {
              kind: "reasoning",
              source: "reasoning",
              text: `Thinking: ${item.text}`,
              phase: "progress",
              messageID: message.id,
              partID: fragment.partID
            });
          continue;
        }
        childTool(child, item, message.id);
      }
      if (message.error) {
        setFrame(child, `error:${message.id}`, {
          kind: "error",
          source: "system",
          text: message.error.message,
          phase: "start",
          messageID: message.id
        });
      }
    }
  };
  const hydrateChild = (sdk, child, signal = input.signal) => {
    if (!active(signal)) return Promise.resolve();
    const existing = hydrations.get(child.sessionID);
    if (existing) return existing;
    const pendingPrompts = new Map(child.prompts);
    const pendingTools = new Map(child.tools);
    let retry = false;
    const task = Promise.all([
      sdk.message.list({ sessionID: child.sessionID, limit: CHILD_MESSAGE_LIMIT, order: "desc" }, { signal }),
      sdk.session.inbox.list({ sessionID: child.sessionID }, { signal })
    ]).then(([response, pending]) => {
      if (!active(signal)) return;
      const buffered = hydrationEvents.get(child.sessionID) ?? [];
      hydrationEvents.delete(child.sessionID);
      if (hydrationOverflow.delete(child.sessionID)) {
        child.hydrated = false;
        retry = true;
        notifyDetail(child);
        return;
      }
      for (const item of pending) {
        if (item.type === "user") child.prompts.set(item.id, item.payload);
      }
      for (const [id, prompt] of pendingPrompts) {
        if (!child.prompts.has(id)) child.prompts.set(id, prompt);
      }
      rebuild(child, structuredClone(response.data).toReversed());
      child.permissions = child.permissions.map((request) => permissionTool(request, child.toolSources));
      for (const [id, tool] of pendingTools) {
        if (!child.finishedTools.has(id) && !child.tools.has(id)) child.tools.set(id, tool);
      }
      for (const event of buffered) reduce(child, event);
      child.hydrated = true;
      child.detailStale = false;
      notifyDetail(child);
    }).catch(() => {
      hydrationEvents.delete(child.sessionID);
      hydrationOverflow.delete(child.sessionID);
    }).finally(() => {
      hydrations.delete(child.sessionID);
      if (retry && active(signal)) queueMicrotask(() => void hydrateChild(sdk, child, signal));
    });
    hydrations.set(child.sessionID, task);
    return task;
  };
  const blockerCurrent = (child, epoch, signal = input.signal) => active(signal) && epoch === blockerEpoch && children.get(child.sessionID) === child;
  const resolvePermissionTools = async (sdk, child, permissions, epoch, signal = input.signal) => {
    const messageIDs = [
      ...new Set(
        permissions.flatMap((request) => {
          if (request.source?.type !== "tool") return [];
          const key = sourceKey(request.source.messageID, request.source.id);
          return child.toolSources.has(key) ? [] : [request.source.messageID];
        })
      )
    ];
    for (let offset = 0; offset < messageIDs.length; offset += FAMILY_DISCOVERY_CONCURRENCY) {
      const batch = messageIDs.slice(offset, offset + FAMILY_DISCOVERY_CONCURRENCY);
      const messages = await Promise.allSettled(
        batch.map((messageID) => sdk.session.message.get({ sessionID: child.sessionID, messageID }, { signal }))
      );
      if (!blockerCurrent(child, epoch, signal)) return permissions;
      if (messages.some(
        (result, index) => result.status !== "fulfilled" || result.value.type !== "assistant" || result.value.id !== batch[index]
      ))
        throw new Error("Permission source message is unavailable");
      for (const [index, result] of messages.entries()) {
        if (result.status !== "fulfilled" || result.value.type !== "assistant" || result.value.id !== batch[index])
          continue;
        for (const item of result.value.content) {
          if (item.type !== "tool") continue;
          child.toolSources.set(sourceKey(result.value.id, item.id), normalizeTool(item));
        }
      }
    }
    if (permissions.some(
      (request) => request.source?.type === "tool" && !child.toolSources.has(sourceKey(request.source.messageID, request.source.id))
    ))
      throw new Error("Permission source tool is unavailable");
    return permissions.map((request) => permissionTool(request, child.toolSources));
  };
  const replayBlockerEvents = (child, category) => {
    for (const event of blockerEvents.get(child.sessionID) ?? []) {
      if (blockerCategory(event) === category) reduce(child, event);
    }
  };
  function scheduleBlockerRetry(sdk, child, epoch, signal = input.signal) {
    if (!blockerCurrent(child, epoch, signal) || child.blockersHydrated || blockerRetryTimers.has(child.sessionID))
      return;
    const attempt = blockerRetryAttempts.get(child.sessionID) ?? 0;
    const delay = Math.min(BLOCKER_RETRY_INITIAL_MS * 2 ** Math.min(attempt, 30), BLOCKER_RETRY_MAX_MS);
    blockerRetryAttempts.set(child.sessionID, attempt + 1);
    const timer = setTimeout(() => {
      if (blockerRetryTimers.get(child.sessionID) !== timer) return;
      blockerRetryTimers.delete(child.sessionID);
      if (blockerCurrent(child, epoch, signal) && !child.blockersHydrated)
        void hydrateBlockers(sdk, child, epoch, signal);
    }, delay);
    blockerRetryTimers.set(child.sessionID, timer);
  }
  function hydrateBlockers(sdk, child, epoch = blockerEpoch, signal = input.signal) {
    if (!blockerCurrent(child, epoch, signal) || child.blockersHydrated) return Promise.resolve();
    const existing = blockerHydrations.get(child.sessionID);
    if (existing) return existing;
    const timer = blockerRetryTimers.get(child.sessionID);
    if (timer) clearTimeout(timer);
    blockerRetryTimers.delete(child.sessionID);
    const tasks = [
      sdk.permission.list({ sessionID: child.sessionID }, { signal }).then(async (permissions) => {
        if (!blockerCurrent(child, epoch, signal)) return;
        const resolved = await resolvePermissionTools(sdk, child, permissions, epoch, signal);
        if (!blockerCurrent(child, epoch, signal)) return;
        child.permissions = resolved;
        replayBlockerEvents(child, "permission");
        input.emit();
      }),
      sdk.session.form.list({ sessionID: child.sessionID }, { signal }).then((forms) => {
        if (!blockerCurrent(child, epoch, signal)) return;
        child.forms = forms;
        replayBlockerEvents(child, "form");
        input.emit();
      })
    ];
    const task = Promise.allSettled(tasks).then((results) => {
      if (!blockerCurrent(child, epoch, signal)) return;
      blockerEvents.delete(child.sessionID);
      child.blockersHydrated = results.every((result) => result.status === "fulfilled");
      if (child.blockersHydrated) blockerRetryAttempts.delete(child.sessionID);
    }).finally(() => {
      blockerHydrations.delete(child.sessionID);
      if (blockerCurrent(child, epoch, signal) && !child.blockersHydrated)
        scheduleBlockerRetry(sdk, child, epoch, signal);
    });
    blockerHydrations.set(child.sessionID, task);
    return task;
  }
  const resetBlockerHydration = () => {
    blockerEpoch++;
    for (const timer of blockerRetryTimers.values()) clearTimeout(timer);
    blockerRetryTimers.clear();
    blockerRetryAttempts.clear();
    blockerEvents.clear();
    return blockerEpoch;
  };
  const rememberChecked = (sessionID) => {
    checked.delete(sessionID);
    checked.add(sessionID);
    if (checked.size <= FAMILY_LIST_LIMIT) return;
    const oldest = checked.values().next().value;
    if (oldest) checked.delete(oldest);
  };
  const runDiscovery = async (job) => {
    try {
      const lineage = [];
      const visited = /* @__PURE__ */ new Set();
      let session = await job.sdk.session.get({ sessionID: job.sessionID }, { signal: job.signal });
      while (lineage.length < FAMILY_LIST_LIMIT && !visited.has(session.id)) {
        if (!active(job.signal)) return;
        visited.add(session.id);
        lineage.push(session);
        if (session.parentID === input.sessionID || session.parentID && children.has(session.parentID)) {
          const buffered = pendingEvents.get(job.sessionID) ?? [];
          pendingEvents.delete(job.sessionID);
          for (const item of lineage.toReversed()) {
            const child2 = admitChild(item.id);
            if (!child2) break;
            if (item.agent) child2.label = titlecase(item.agent);
            child2.title = item.title;
            touch(child2, item.time.updated);
          }
          const child = children.get(job.sessionID);
          if (!child) return;
          const blockers = hydrateBlockers(job.sdk, child, blockerEpoch, job.signal);
          blockerEvents.set(
            job.sessionID,
            buffered.filter((event) => blockerCategory(event) !== void 0)
          );
          for (const event of buffered) reduce(child, event);
          input.emit();
          void blockers;
          void hydrateChild(job.sdk, child, job.signal);
          return;
        }
        if (!session.parentID || visited.has(session.parentID)) break;
        session = await job.sdk.session.get({ sessionID: session.parentID }, { signal: job.signal });
      }
      pendingEvents.delete(job.sessionID);
      rememberChecked(job.sessionID);
    } catch {
      pendingEvents.delete(job.sessionID);
    }
  };
  const pumpDiscoveries = () => {
    while (activeDiscoveries < FAMILY_DISCOVERY_CONCURRENCY) {
      const job = discoveryQueue.shift();
      if (!job) return;
      activeDiscoveries++;
      void runDiscovery(job).finally(() => {
        activeDiscoveries--;
        if (discoveryJobs.get(job.sessionID) === job) discoveryJobs.delete(job.sessionID);
        job.resolve();
        pumpDiscoveries();
      });
    }
  };
  const discover = (sdk, sessionID, signal = input.signal) => {
    if (!active(signal) || children.size >= FAMILY_LIST_LIMIT) return Promise.resolve();
    if (checked.has(sessionID) || children.has(sessionID) || sessionID === input.sessionID) return Promise.resolve();
    const existing = discoveryJobs.get(sessionID);
    if (existing) return existing.task;
    let resolve;
    const task = new Promise((done) => {
      resolve = done;
    });
    const job = { sdk, sessionID, signal, task, resolve };
    discoveryJobs.set(sessionID, job);
    pendingEvents.set(sessionID, []);
    discoveryQueue.push(job);
    pumpDiscoveries();
    return task;
  };
  const reduce = (child, event) => {
    if (event.type === "session.inbox.enqueued") {
      if (event.data.item.type === "user") child.prompts.set(event.data.inboxID, event.data.item.payload);
      return;
    }
    if (event.type === "session.inbox.delivered") {
      const prompt = child.prompts.get(event.data.inboxID);
      if (prompt === void 0) return;
      child.prompts.delete(event.data.inboxID);
      if (userFrame(child, event.data.inboxID, prompt)) {
        touch(child, event.created);
        notifyDetail(child);
      }
      return;
    }
    if (event.type === "session.inbox.cancelled") {
      child.prompts.delete(event.data.inboxID);
      return;
    }
    if (event.type === "session.step.started") {
      touch(child, event.created);
      if (child.label === FALLBACK_LABEL && event.data.agent) child.label = titlecase(event.data.agent);
      if (child.status !== "running") child.status = "running";
      input.emit();
      return;
    }
    if (event.type === "session.text.started") {
      return;
    }
    if (event.type === "session.text.delta") {
      const update = child.fragments.delta(
        fragmentRef(event.data.assistantMessageID, "text", event.data.ordinal),
        event.data.delta
      );
      if (!update) return;
      setFrame(child, update.key, {
        kind: "assistant",
        source: "assistant",
        text: update.text,
        phase: "progress",
        messageID: event.data.assistantMessageID,
        partID: update.partID
      });
      touch(child, event.created);
      notifyDetail(child);
      return;
    }
    if (event.type === "session.text.ended") {
      const update = child.fragments.end(
        fragmentRef(event.data.assistantMessageID, "text", event.data.ordinal),
        event.data.text
      );
      setFrame(child, update.key, {
        kind: "assistant",
        source: "assistant",
        text: event.data.text,
        phase: "progress",
        messageID: event.data.assistantMessageID,
        partID: update.partID
      });
      touch(child, event.created);
      notifyDetail(child);
      return;
    }
    if (event.type === "session.reasoning.started") {
      return;
    }
    if (event.type === "session.reasoning.delta") {
      const update = child.fragments.delta(
        fragmentRef(event.data.assistantMessageID, "reasoning", event.data.ordinal),
        event.data.delta
      );
      if (!update) return;
      if (!input.thinking) return;
      setFrame(child, update.key, {
        kind: "reasoning",
        source: "reasoning",
        text: `Thinking: ${update.text}`,
        phase: "progress",
        messageID: event.data.assistantMessageID,
        partID: update.partID
      });
      notifyDetail(child);
      return;
    }
    if (event.type === "session.reasoning.ended") {
      const update = child.fragments.end(
        fragmentRef(event.data.assistantMessageID, "reasoning", event.data.ordinal),
        event.data.text
      );
      if (!input.thinking) return;
      setFrame(child, update.key, {
        kind: "reasoning",
        source: "reasoning",
        text: `Thinking: ${event.data.text}`,
        phase: "progress",
        messageID: event.data.assistantMessageID,
        partID: update.partID
      });
      notifyDetail(child);
      return;
    }
    if (event.type === "session.tool.input.started") {
      if (child.finishedTools.has(sourceKey(event.data.assistantMessageID, event.data.id))) return;
      childTool(
        child,
        {
          type: "tool",
          id: event.data.id,
          name: event.data.name,
          state: { status: "streaming", input: "" },
          time: { created: event.created }
        },
        event.data.assistantMessageID
      );
      return;
    }
    if (event.type === "session.tool.input.delta" || event.type === "session.tool.input.ended") {
      const current = child.tools.get(sourceKey(event.data.assistantMessageID, event.data.id));
      if (!current || current.part.state.status !== "streaming") return;
      childTool(
        child,
        {
          ...current.part,
          state: {
            status: "streaming",
            input: event.type === "session.tool.input.ended" ? event.data.text : current.part.state.input + event.data.delta
          }
        },
        event.data.assistantMessageID
      );
      return;
    }
    if (event.type === "session.tool.called") {
      const key = sourceKey(event.data.assistantMessageID, event.data.id);
      if (child.finishedTools.has(key)) return;
      const current = child.tools.get(key);
      childTool(
        child,
        {
          type: "tool",
          id: event.data.id,
          name: current?.part.name ?? "tool",
          executed: event.data.executed,
          native: event.data.native,
          state: { status: "running", input: event.data.input, metadata: {} },
          time: { created: current?.part.time.created ?? event.created, ran: event.created }
        },
        event.data.assistantMessageID
      );
      touch(child, event.created);
      notifyDetail(child);
      return;
    }
    if (event.type === "session.tool.progress") {
      const key = sourceKey(event.data.assistantMessageID, event.data.id);
      if (child.finishedTools.has(key)) return;
      const current = child.tools.get(key);
      const part = current?.part;
      childTool(
        child,
        {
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
          time: {
            created: part?.time.created ?? event.created,
            ran: part?.time.ran ?? event.created
          }
        },
        event.data.assistantMessageID
      );
      touch(child, event.created);
      notifyDetail(child);
      return;
    }
    if (event.type === "session.tool.success" || event.type === "session.tool.failed") {
      const key = sourceKey(event.data.assistantMessageID, event.data.id);
      if (child.finishedTools.has(key)) return;
      const current = child.tools.get(key);
      const part = current?.part;
      const failed = event.type === "session.tool.failed";
      childTool(
        child,
        {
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
          time: {
            created: part?.time.created ?? event.created,
            ran: part?.time.ran,
            completed: event.created
          }
        },
        event.data.assistantMessageID
      );
      touch(child, event.created);
      notifyDetail(child);
      return;
    }
    if (event.type === "permission.asked") {
      if (!child.permissions.some((item) => item.id === event.data.id))
        child.permissions.push(permissionTool(event.data, child.toolSources));
      input.emit();
      return;
    }
    if (event.type === "permission.replied") {
      child.permissions = child.permissions.filter((item) => item.id !== event.data.requestID);
      input.emit();
      return;
    }
    if (event.type === "form.created") {
      if (!child.forms.some((item) => item.id === event.data.form.id)) child.forms.push(event.data.form);
      input.emit();
      return;
    }
    if (event.type === "form.replied" || event.type === "form.cancelled") {
      child.forms = child.forms.filter((item) => item.id !== event.data.id);
      input.emit();
      return;
    }
    if (event.type === "session.step.ended") return;
    if (event.type === "session.step.failed") {
      setFrame(child, `error:${event.data.assistantMessageID}`, {
        kind: "error",
        source: "system",
        text: event.data.error.message,
        phase: "start",
        messageID: event.data.assistantMessageID
      });
      touch(child, event.created);
      notifyDetail(child);
      return;
    }
    if (event.type === "session.execution.started") {
      child.status = "running";
      touch(child, event.created);
      input.emit();
      return;
    }
    if (event.type === "session.execution.succeeded" || event.type === "session.execution.failed" || event.type === "session.execution.interrupted") {
      child.status = event.type === "session.execution.succeeded" ? "completed" : event.type === "session.execution.interrupted" ? "cancelled" : "error";
      touch(child, event.created);
      input.emit();
    }
  };
  const mainTool = (item, active2) => {
    const tool = normalizeTool(item);
    if (tool.name !== "subagent" || tool.state.status === "streaming") return;
    const found = childSessionID(record(tool.state.metadata));
    if (!found) return;
    const child = admitChild(found.sessionID);
    if (!child) return;
    applyMeta(child, record(tool.state.input));
    if (child.status === "running") {
      const running = found.running && (!active2 || found.sessionID in active2);
      child.status = running ? "running" : "completed";
    }
    touch(child, tool.time.completed ?? tool.time.created);
  };
  const settleHydrations = async () => {
    while (true) {
      await Promise.resolve();
      const pending = [...discoveryJobs.values()].map((job) => job.task).concat([...hydrations.values(), ...blockerHydrations.values()]);
      if (pending.length === 0) return;
      await Promise.allSettled(pending);
    }
  };
  return {
    main(sdk, event, signal = input.signal) {
      if (!active(signal)) return;
      if (event.type === "session.tool.input.started") {
        if (canonicalToolName(event.data.name) === "subagent")
          pendingCalls.set(sourceKey(event.data.assistantMessageID, event.data.id), {});
        return;
      }
      if (event.type === "session.tool.called") {
        const key2 = sourceKey(event.data.assistantMessageID, event.data.id);
        if (pendingCalls.has(key2)) pendingCalls.set(key2, event.data.input);
        return;
      }
      if (event.type !== "session.tool.progress" && event.type !== "session.tool.success" && event.type !== "session.tool.failed")
        return;
      const key = sourceKey(event.data.assistantMessageID, event.data.id);
      const pending = pendingCalls.get(key);
      if (event.type !== "session.tool.progress") pendingCalls.delete(key);
      const found = childSessionID(record(event.data.metadata));
      if (!found) return;
      const child = admitChild(found.sessionID);
      if (!child) return;
      applyMeta(child, pending);
      if (event.type === "session.tool.success" && found.running) child.status = "running";
      if (event.type === "session.tool.success" && !found.running && child.status === "running")
        child.status = "completed";
      touch(child, event.created);
      input.emit();
      if (!child.blockersHydrated) void hydrateBlockers(sdk, child, blockerEpoch, signal);
      if (!child.hydrated) void hydrateChild(sdk, child, signal);
    },
    foreign(sdk, sessionID, event, signal = input.signal) {
      if (!active(signal)) return;
      const child = children.get(sessionID);
      if (child) {
        if (blockerHydrations.has(sessionID) && blockerCategory(event)) {
          const buffered2 = blockerEvents.get(sessionID) ?? [];
          if (buffered2.length < CHILD_EVENT_BUFFER_LIMIT) buffered2.push(event);
          blockerEvents.set(sessionID, buffered2);
        }
        if (hydrations.has(sessionID)) {
          const buffered2 = hydrationEvents.get(sessionID) ?? [];
          if (buffered2.length < CHILD_EVENT_BUFFER_LIMIT) buffered2.push(event);
          else hydrationOverflow.add(sessionID);
          hydrationEvents.set(sessionID, buffered2);
        }
        reduce(child, event);
        return;
      }
      void discover(sdk, sessionID, signal);
      const buffered = pendingEvents.get(sessionID);
      if (buffered && buffered.length < CHILD_EVENT_BUFFER_LIMIT) buffered.push(event);
    },
    async hydrate(next) {
      const signal = next.signal ?? input.signal;
      if (!active(signal)) return;
      const blockerHydrationEpoch = resetBlockerHydration();
      await settleHydrations();
      if (!active(signal)) return;
      if (next.reconnect) {
        for (const child of children.values()) {
          child.hydrated = false;
          child.detailStale = true;
        }
      }
      for (const message of next.messages) {
        if (message.type !== "assistant") continue;
        for (const item of message.content) {
          if (item.type === "tool") mainTool(item, next.active);
        }
      }
      const queue = [input.sessionID];
      const visited = new Set(queue);
      while (queue.length > 0 && children.size < FAMILY_LIST_LIMIT) {
        const owner = queue.shift();
        if (!owner) continue;
        const family = await next.sdk.session.list({ parentID: owner, limit: FAMILY_LIST_LIMIT - children.size, order: "desc" }, { signal }).then((response) => response.data).catch(() => []);
        if (!active(signal)) return;
        for (const session of family) {
          if (visited.has(session.id) || children.size >= FAMILY_LIST_LIMIT) continue;
          visited.add(session.id);
          const child = admitChild(session.id);
          if (!child) break;
          if (session.agent && child.label === FALLBACK_LABEL) child.label = titlecase(session.agent);
          if (!child.title) child.title = session.title;
          touch(child, session.time.updated);
          queue.push(session.id);
        }
      }
      const activeSessions = Object.keys(next.active);
      for (let offset = 0; offset < activeSessions.length && children.size < FAMILY_LIST_LIMIT; offset += FAMILY_DISCOVERY_CONCURRENCY)
        await Promise.all(
          activeSessions.slice(offset, offset + FAMILY_DISCOVERY_CONCURRENCY).map((sessionID) => discover(next.sdk, sessionID, signal))
        );
      if (!active(signal)) return;
      for (const child of children.values()) {
        if (child.status === "running" && !(child.sessionID in next.active)) child.status = "completed";
        child.blockersHydrated = false;
      }
      const descendants = [...children.values()];
      for (let offset = 0; offset < descendants.length; offset += FAMILY_DISCOVERY_CONCURRENCY)
        await Promise.all(
          descendants.slice(offset, offset + FAMILY_DISCOVERY_CONCURRENCY).map((child) => hydrateBlockers(next.sdk, child, blockerHydrationEpoch, signal))
        );
      if (!active(signal)) return;
      const current = selected ? children.get(selected) : void 0;
      if (current) await hydrateChild(next.sdk, current, signal);
      if (!active(signal)) return;
      if (children.size > 0) input.emit();
    },
    ready: settleHydrations,
    select(sdk, sessionID) {
      selected = sessionID;
      const child = sessionID ? children.get(sessionID) : void 0;
      if (child && !child.hydrated) void hydrateChild(sdk, child);
      input.emit();
    },
    snapshot() {
      const tabs = [...children.values()].toSorted((a, b) => {
        const active2 = Number(b.status === "running") - Number(a.status === "running");
        if (active2 !== 0) return active2;
        return b.lastUpdatedAt - a.lastUpdatedAt;
      }).map(tab);
      const child = selected ? children.get(selected) : void 0;
      const details = child && !child.detailStale ? { [child.sessionID]: { commits: child.frames.map((item) => item.commit) } } : {};
      return {
        tabs,
        details,
        permissions: [...children.values()].flatMap((item) => item.permissions),
        forms: [...children.values()].flatMap((item) => item.forms)
      };
    },
    settleForm(sessionID, formID) {
      const child = children.get(sessionID);
      if (!child) return;
      child.forms = child.forms.filter((item) => item.id !== formID);
      input.emit();
    },
    close() {
      closed = true;
      resetBlockerHydration();
      for (const job of discoveryQueue.splice(0)) {
        if (discoveryJobs.get(job.sessionID) === job) discoveryJobs.delete(job.sessionID);
        job.resolve();
      }
      hydrationEvents.clear();
      hydrationOverflow.clear();
      pendingEvents.clear();
    }
  };
}

export { createSubagentTracker, toolCommit, toolFinalPhase };
