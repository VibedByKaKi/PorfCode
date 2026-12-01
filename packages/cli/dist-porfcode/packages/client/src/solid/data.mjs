import { adopt } from '../../../schema/src/worktree.mjs';
import { SessionID } from '../../../schema/src/session-id.mjs';
import { ID } from '../../../schema/src/session-message.mjs';
import { ClientError } from '../promise/generated/client-error.mjs';
import { isPermissionNotFoundError, isMessageNotFoundError, isSessionNotFoundError, isFormNotFoundError, isFormAlreadySettledError } from '../promise/generated/types.mjs';
import { createStore, reconcile, produce } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/store/dist/store.mjs';
import { createSignal, createMemo, createEffect, onCleanup, batch } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';

const messagePageLimit = 20;
const bridgePageLimits = [20, 40, 140];
const settleMs = 150;
function locationKey(location) {
  return JSON.stringify([location.directory, location.workspaceID]);
}
const catalogEvents = [
  "provider.updated",
  "model.updated",
  "agent.updated",
  "command.updated",
  "skill.updated"
];
function isCatalogEvent(type) {
  return catalogEvents.some((catalog) => catalog === type);
}
function locationQuery(ref) {
  return { directory: ref.directory };
}
function optimisticFiles(files) {
  const items = files?.flatMap((file) => {
    if (!file.uri.startsWith("data:")) return [];
    const comma = file.uri.indexOf(",");
    if (comma < 0) return [];
    const header = file.uri.slice(5, comma);
    const parts = header.split(";");
    if (!parts.slice(1).some((part) => part.toLowerCase() === "base64")) return [];
    const item = {
      data: file.uri.slice(comma + 1),
      mime: parts[0] || "application/octet-stream",
      source: { type: "inline" }
    };
    if (file.name !== void 0) item.name = file.name;
    if (file.description !== void 0) item.description = file.description;
    if (file.mention !== void 0) item.mention = { ...file.mention };
    return [item];
  });
  return items?.length ? items : void 0;
}
function omitFileData(content) {
  const omit = (item) => item.type === "file" && item.uri.startsWith("data:") ? { ...item, uri: `data:${item.mime};base64,` } : item;
  return [omit(content[0]), ...content.slice(1).map(omit)];
}
const hasFileData = (part) => part.type === "tool" && "content" in part.state && !!part.state.content?.some((item) => item.type === "file" && item.uri.startsWith("data:"));
const isDroppedFile = (item) => item.type === "file" && item.uri === `data:${item.mime};base64,`;
const hasDroppedFileData = (message) => message.type === "assistant" && message.content.some(
  (part) => part.type === "tool" && "content" in part.state && !!part.state.content?.some(isDroppedFile)
);
const unsettled = (message) => message.type === "assistant" ? !message.time.completed || message.content.some(
  (part) => part.type === "tool" && (part.state.status === "streaming" || part.state.status === "running")
) : (message.type === "shell" || message.type === "compaction") && message.status === "running";
function apart(history, fetched) {
  const oldest = history[0];
  const first = fetched[0];
  if (!oldest || !first) return false;
  return !history.some((item) => item.id === first.id) && !fetched.some((item) => item.id === oldest.id);
}
function before(history, fetched) {
  const at = history.findIndex((item) => item.id === fetched[0]?.id);
  return at < 0 ? void 0 : history.slice(0, at);
}
function omitMessageFileData(message) {
  if (message.type !== "assistant" || !message.content.some(hasFileData)) return message;
  return {
    ...message,
    content: message.content.map(
      (part) => part.type === "tool" && "content" in part.state && part.state.content ? { ...part, state: { ...part.state, content: omitFileData(part.state.content) } } : part
    )
  };
}
function formRequestOptions(sessionID, ref) {
  if (sessionID !== "global" || !ref) return void 0;
  return {
    headers: {
      "x-opencode-directory": encodeURIComponent(ref.directory)
    }
  };
}
function createSync() {
  const state = /* @__PURE__ */ new Map();
  const start = (key, load, wait) => {
    const entry = { promise: Promise.resolve(), invalidated: false, started: !wait };
    state.set(key, entry);
    const run = () => {
      entry.started = true;
      return load();
    };
    entry.promise = (wait ? wait.catch(() => void 0).then(run) : run()).then(() => {
      if (state.get(key) === entry && !entry.invalidated) state.set(key, true);
    }).finally(() => {
      if (state.get(key) === entry) state.delete(key);
    });
    return entry.promise;
  };
  return {
    run(key, load) {
      const active = state.get(key);
      if (active === true) return Promise.resolve();
      if (!active) return start(key, load);
      if (!active.invalidated) return active.promise;
      return start(key, load, active.promise);
    },
    complete(key) {
      if (state.has(key)) return;
      state.set(key, true);
    },
    has(key) {
      return state.has(key);
    },
    pending(key) {
      const active = state.get(key);
      return active !== void 0 && active !== true;
    },
    invalidate(key) {
      if (key) {
        const active = state.get(key);
        if (active === true) state.delete(key);
        if (active !== void 0 && active !== true && active.started) active.invalidated = true;
        return;
      }
      state.forEach((active, current) => {
        if (active === true) state.delete(current);
        if (active !== true && active.started) active.invalidated = true;
      });
    }
  };
}
const CHILD_PAGE = 200;
const SEQUENCE_HANDOFF_MS = 250;
const DELETED_SESSION_LIMIT = 512;
function createData(config) {
  const api = config.api;
  let disposed = false;
  onCleanup(() => disposed = true);
  function refresh(load) {
    if (disposed || config.connection && config.connection.status() !== "connected") return;
    void load().catch(refreshFailed);
  }
  function restoreMessageFiles(sessionID, messageID) {
    return api().session.message.get({ sessionID, messageID }).then((item) => {
      if (item.type !== "assistant" || omitFiles()) return;
      message.editAssistant(sessionID, item.id, (assistant) => {
        assistant.content.forEach((part) => {
          if (part.type !== "tool" || !("content" in part.state) || !part.state.content?.some(isDroppedFile)) return;
          const fetched = item.content.findLast((other) => other.type === "tool" && other.id === part.id);
          if (fetched?.type === "tool" && "content" in fetched.state && fetched.state.content)
            part.state.content = fetched.state.content;
        });
      });
    });
  }
  function refreshFailed(error) {
    if (disposed || config.connection && config.connection.status() !== "connected") return;
    if (isSessionNotFoundError(error)) {
      markDeleted(error.sessionID);
      return;
    }
    if (isMessageNotFoundError(error)) return;
    if (config.onError) return config.onError(error);
    console.error("Failed to refresh client data", error);
  }
  const settling = /* @__PURE__ */ new Map();
  onCleanup(() => settling.forEach((timer) => clearTimeout(timer)));
  function settle(key, load) {
    clearTimeout(settling.get(key));
    settling.set(
      key,
      setTimeout(() => {
        settling.delete(key);
        refresh(load);
      }, settleMs)
    );
  }
  const [store, setStore] = createStore({
    session: {
      info: {},
      missing: {},
      family: {},
      active: {},
      message: {},
      messageCursor: {},
      messageLoading: {},
      pending: {},
      permission: {},
      form: {}
    },
    project: {
      info: {},
      permission: {}
    },
    location: {},
    job: {},
    jobTree: {}
  });
  const [defaultLocation, setDefaultLocation] = createSignal({ directory: config.directory });
  const sessions = createMemo(
    () => Object.values(store.session.info).toSorted((a, b) => b.time.updated - a.time.updated)
  );
  const messageIndex = /* @__PURE__ */ new Map();
  const anchored = /* @__PURE__ */ new Set();
  const stranded = /* @__PURE__ */ new Map();
  const omitFiles = () => typeof config.omitToolFileData === "function" ? config.omitToolFileData() : config.omitToolFileData === true;
  const stored = (message2) => omitFiles() ? omitMessageFileData(message2) : message2;
  const sync = createSync();
  let activeUpdates;
  const jobUpdates = /* @__PURE__ */ new Map();
  const pendingUpdates = /* @__PURE__ */ new Map();
  function setSessionActive(sessionID, status) {
    activeUpdates?.set(sessionID, status);
    setStore("session", "active", sessionID, status);
  }
  function removePending(sessionID, inboxID) {
    if (!inboxID) return;
    pendingUpdates.get(sessionID)?.set(inboxID, void 0);
    if (store.session.pending[sessionID]?.some((item) => item.id === inboxID))
      setStore(
        "session",
        "pending",
        sessionID,
        (store.session.pending[sessionID] ?? []).filter((item) => item.id !== inboxID)
      );
  }
  function removePermission(sessionID, requestID) {
    const requests = store.session.permission[sessionID];
    if (!requests?.some((request) => request.id === requestID)) return;
    setStore(
      "session",
      "permission",
      sessionID,
      requests.filter((request) => request.id !== requestID)
    );
  }
  function removeForm(sessionID, formID, ref) {
    const forms = store.session.form[sessionID];
    if (!forms) return false;
    const location = ref && locationKey(ref);
    const next = forms.filter((form) => {
      if (form.id !== formID) return true;
      if (sessionID !== "global" || !location) return false;
      return !form.location || locationKey(form.location) !== location;
    });
    if (next.length === forms.length) return false;
    setStore("session", "form", sessionID, next);
    return true;
  }
  function settleForm(input, ref, request) {
    return request.catch((error) => {
      if (!isFormNotFoundError(error) && !isFormAlreadySettledError(error) || error.id !== input.formID) throw error;
    }).then(() => {
      if (!removeForm(input.sessionID, input.formID, ref)) return;
      result.session.form.invalidate(input.sessionID, ref);
      void result.session.form.sync(input.sessionID, ref).catch(() => void 0);
    });
  }
  function updatePending(sessionID, inboxID, delivery) {
    const index2 = store.session.pending[sessionID]?.findIndex((item2) => item2.id === inboxID) ?? -1;
    const item = store.session.pending[sessionID]?.[index2];
    pendingUpdates.get(sessionID)?.set(inboxID, item ? { ...item, delivery } : delivery);
    if (index2 < 0 || !item || item.delivery === delivery) return;
    setStore("session", "pending", sessionID, index2, { ...item, delivery });
  }
  const outbox = /* @__PURE__ */ new Set();
  const sessionOutbox = /* @__PURE__ */ new Set();
  const creating = /* @__PURE__ */ new Map();
  const sending = /* @__PURE__ */ new Map();
  const messageLoads = /* @__PURE__ */ new Map();
  const compacting = /* @__PURE__ */ new Map();
  onCleanup(() => compacting.clear());
  function track(map, key, promise) {
    map.set(key, promise);
    const settle2 = () => {
      if (map.get(key) === promise) map.delete(key);
    };
    void promise.then(settle2, settle2);
  }
  function sendAdmission(sessionID, send, gate, link) {
    const created = creating.get(sessionID);
    const previous = sending.get(sessionID);
    const request = Promise.resolve().then(() => Promise.all([gate, created, previous])).then(send);
    track(
      sending,
      sessionID,
      (link?.(request) ?? request).catch(() => void 0)
    );
    return request;
  }
  function admitLocal(item) {
    batch(() => {
      const pending = store.session.pending[item.sessionID] ?? [];
      const at = pending.findIndex((entry) => entry.id === item.id);
      setStore(
        "session",
        "pending",
        item.sessionID,
        at < 0 ? [...pending, item] : pending.map((entry, index2) => index2 === at ? item : entry)
      );
      if (item.type === "compaction") return;
      materializeInboxMessage(item);
    });
  }
  function materializeInboxMessage(item) {
    if (item.type !== "user" && item.type !== "synthetic") return;
    message.update(item.sessionID, (draft, index2) => {
      const row = item.type === "user" ? { id: item.id, type: "user", ...item.payload, time: { created: item.time.created } } : { id: item.id, type: "synthetic", ...item.payload, time: { created: item.time.created } };
      const position = index2.get(item.id);
      if (position === void 0) return message.append(draft, index2, row);
      draft[position] = row;
    });
  }
  function retractLocal(sessionID, inboxID) {
    batch(() => {
      removePending(sessionID, inboxID);
      if (!messageIndex.get(sessionID)?.has(inboxID)) return;
      message.update(sessionID, (draft, index2) => {
        const position = index2.get(inboxID);
        if (position === void 0) return;
        draft.splice(position, 1);
        index2.delete(inboxID);
        message.reindex(draft, index2, position);
      });
    });
  }
  const message = {
    update(sessionID, fn) {
      setStore(
        "session",
        "message",
        produce((draft) => {
          fn(draft[sessionID] ??= [], index(sessionID));
        })
      );
    },
    append(messages, index2, item) {
      if (index2.has(item.id)) return;
      index2.set(item.id, messages.length);
      messages.push(item);
    },
    insert(sessionID, item) {
      message.update(sessionID, (draft, index2) => message.append(draft, index2, item));
    },
    // Streaming events target one assistant message and, within it, the latest part of a kind.
    // A missing target means the row was never loaded or was evicted; the event is dropped.
    editAssistant(sessionID, messageID, fn) {
      if (!messageIndex.get(sessionID)?.has(messageID)) return;
      message.update(sessionID, (draft, index2) => {
        const position = index2.get(messageID);
        const item = position === void 0 ? void 0 : draft[position];
        if (item?.type === "assistant") fn(item);
      });
    },
    editTool(sessionID, messageID, toolID, fn) {
      message.editAssistant(sessionID, messageID, (assistant) => {
        const tool = assistant.content.findLast(
          (item) => item.type === "tool" && item.id === toolID
        );
        if (tool) fn(tool);
      });
    },
    editText(sessionID, messageID, fn) {
      message.editAssistant(sessionID, messageID, (assistant) => {
        const text = assistant.content.findLast((item) => item.type === "text");
        if (text) fn(text);
      });
    },
    editReasoning(sessionID, messageID, fn) {
      message.editAssistant(sessionID, messageID, (assistant) => {
        const reasoning = assistant.content.findLast(
          (item) => item.type === "reasoning" && !item.time?.completed
        );
        if (reasoning) fn(reasoning);
      });
    },
    activeAssistant(messages) {
      const item = messages.findLast((item2) => item2.type === "assistant" && !item2.time.completed);
      return item?.type === "assistant" ? item : void 0;
    },
    shell(messages, shellID) {
      const item = messages.findLast((item2) => item2.type === "shell" && item2.shellID === shellID);
      return item?.type === "shell" ? item : void 0;
    },
    compaction(messages) {
      const item = messages.findLast((item2) => item2.type === "compaction" && item2.status === "running");
      return item?.type === "compaction" ? item : void 0;
    },
    reindex(messages, index2, start) {
      for (let position = start; position < messages.length; position++) {
        const item = messages[position];
        if (item) index2.set(item.id, position);
      }
    }
  };
  function index(sessionID) {
    const existing = messageIndex.get(sessionID);
    if (existing) return existing;
    const created = /* @__PURE__ */ new Map();
    messageIndex.set(sessionID, created);
    return created;
  }
  async function listChildren(input) {
    const page = await api().session.list(input);
    if (page.data.length < CHILD_PAGE || !page.cursor.next) return page.data;
    return [...page.data, ...await listChildren({ cursor: page.cursor.next, limit: CHILD_PAGE })];
  }
  function resolveRoot(sessionID) {
    let current = sessionID;
    let parentID = store.session.info[sessionID]?.parentID;
    const seen = /* @__PURE__ */ new Set([sessionID]);
    while (parentID) {
      if (seen.has(parentID)) break;
      seen.add(parentID);
      current = parentID;
      parentID = store.session.info[parentID]?.parentID;
    }
    return current;
  }
  function registerSession(sessionID) {
    const info = store.session.info[sessionID];
    if (!info) return;
    const rootID = resolveRoot(sessionID);
    setStore(
      "session",
      "family",
      produce((draft) => {
        if (sessionID !== rootID && draft[sessionID]) {
          const members = draft[rootID] ??= [];
          for (const id of draft[sessionID]) {
            if (!members.includes(id)) members.push(id);
          }
          delete draft[sessionID];
        }
        const family = draft[rootID] ??= [];
        if (!family.includes(sessionID)) family.push(sessionID);
      })
    );
  }
  function evictSession(sessionID) {
    if (sessionOutbox.has(sessionID)) return;
    sync.invalidate(`session.pending:${sessionID}`);
    sync.invalidate(`session.message:${sessionID}`);
    messageLoads.delete(sessionID);
    anchored.delete(sessionID);
    stranded.delete(sessionID);
    const pending = store.session.pending[sessionID]?.filter((item) => outbox.has(item.id)) ?? [];
    const messages = store.session.message[sessionID]?.filter((item) => outbox.has(item.id)) ?? [];
    messageIndex.delete(sessionID);
    if (messages.length) messageIndex.set(sessionID, new Map(messages.map((item, index2) => [item.id, index2])));
    setStore(
      "session",
      produce((draft) => {
        delete draft.message[sessionID];
        delete draft.messageCursor[sessionID];
        delete draft.messageLoading[sessionID];
        delete draft.pending[sessionID];
        if (messages.length) draft.message[sessionID] = messages;
        if (pending.length) draft.pending[sessionID] = pending;
      })
    );
  }
  let deletionEpoch = 0;
  const deletedAt = /* @__PURE__ */ new Map();
  function clearDeleted(sessionID) {
    deletedAt.delete(sessionID);
    if (store.session.missing[sessionID]) setStore("session", "missing", sessionID, void 0);
  }
  function markDeleted(sessionID) {
    if (sessionOutbox.has(sessionID)) return;
    batch(() => {
      deletedAt.delete(sessionID);
      deletedAt.set(sessionID, ++deletionEpoch);
      if (deletedAt.size > DELETED_SESSION_LIMIT) {
        const oldest = deletedAt.keys().next().value;
        if (oldest !== void 0) {
          deletedAt.delete(oldest);
          setStore("session", "missing", oldest, void 0);
        }
      }
      setStore("session", "missing", sessionID, true);
      removeSession(sessionID);
    });
  }
  function evictMissing(error) {
    if (isSessionNotFoundError(error)) markDeleted(error.sessionID);
    throw error;
  }
  function removeSession(sessionID) {
    activeUpdates?.set(sessionID, void 0);
    removeJobTree(sessionID);
    store.session.pending[sessionID]?.forEach((item) => outbox.delete(item.id));
    messageIndex.delete(sessionID);
    anchored.delete(sessionID);
    stranded.delete(sessionID);
    sync.invalidate(`session:${sessionID}`);
    sync.invalidate(`session.family:${sessionID}`);
    sync.invalidate(`session.pending:${sessionID}`);
    sync.invalidate(`session.message:${sessionID}`);
    sync.invalidate(`session.permission:${sessionID}`);
    sync.invalidate(`session.form:${sessionID}:`);
    setStore(
      "session",
      produce((draft) => {
        delete draft.info[sessionID];
        delete draft.active[sessionID];
        delete draft.message[sessionID];
        delete draft.messageCursor[sessionID];
        delete draft.messageLoading[sessionID];
        delete draft.pending[sessionID];
        delete draft.permission[sessionID];
        delete draft.form[sessionID];
        for (const [rootID, family] of Object.entries(draft.family)) {
          const next = family.filter((id) => id !== sessionID);
          if (next.length === 0) delete draft.family[rootID];
          else draft.family[rootID] = next;
        }
      })
    );
  }
  function handleEvent(event) {
    switch (event.type) {
      case "server.connected": {
        const updates = /* @__PURE__ */ new Map();
        activeUpdates = updates;
        refresh(
          () => api().session.active().then((active) => {
            if (activeUpdates !== updates) return;
            const snapshot = new Map(Object.keys(active).map((id) => [id, "running"]));
            updates.forEach((status, id) => {
              if (status === void 0) return snapshot.delete(id);
              snapshot.set(id, status);
            });
            activeUpdates = void 0;
            setStore("session", "active", reconcile(Object.fromEntries(snapshot)));
            snapshot.forEach((status, id) => {
              if (status === "running" && !store.session.info[id]) refresh(() => result.session.sync(id));
            });
          }).catch(() => {
            if (activeUpdates === updates) activeUpdates = void 0;
          })
        );
        refresh(
          () => api().location.get({ location: locationQuery(defaultLocation()) }).then((location2) => {
            const key = locationKey(location2);
            setStore("location", key, { info: location2 });
          })
        );
        refresh(() => result.location.vcs.sync());
        refresh(() => result.project.sync());
        Object.entries(store.location).forEach(([key, data]) => {
          if (data.flags === void 0 || dormantFlags.has(key)) return;
          const ref = JSON.parse(key);
          const location2 = { directory: ref[0], workspaceID: ref[1] ?? void 0 };
          flags.invalidate(location2);
          refresh(() => flags.sync(location2));
        });
        Object.keys(store.jobTree).forEach((sessionID) => {
          result.job.invalidate(sessionID);
          refresh(() => result.job.sync(sessionID));
        });
        return;
      }
      case "experimental.job.updated": {
        const info = event.data.info;
        const running = info.status === "running";
        jobUpdates.forEach((updates) => updates.set(info.id, running ? info : void 0));
        if (!running) {
          if (!store.job[info.id]) return;
          setStore(
            produce((draft) => {
              delete draft.job[info.id];
              Object.values(draft.jobTree).forEach((members) => delete members[info.id]);
            })
          );
          return;
        }
        setStore(
          produce((draft) => {
            draft.job[info.id] = info;
            Object.entries(draft.jobTree).forEach(([rootID, members]) => {
              if (jobWithin(info, rootID)) members[info.id] = true;
            });
          })
        );
        return;
      }
      case "project.updated":
        setStore("project", "info", event.data.id, reconcile(event.data));
        return;
      case "session.created":
        clearDeleted(event.data.sessionID);
        sessionOutbox.delete(event.data.sessionID);
        result.session.invalidate(event.data.sessionID);
        refresh(() => result.session.sync(event.data.sessionID));
        sync.complete(`session.pending:${event.data.sessionID}`);
        sync.complete(`session.message:${event.data.sessionID}`);
        anchored.add(event.data.sessionID);
        return;
      case "session.deleted":
        markDeleted(event.data.sessionID);
        return;
      case "session.usage.updated":
        if (store.session.info[event.data.sessionID])
          setStore("session", "info", event.data.sessionID, {
            cost: event.data.cost,
            tokens: event.data.tokens
          });
        return;
      case "session.agent.selected": {
        const previous = store.session.info[event.data.sessionID]?.agent;
        if (store.session.info[event.data.sessionID])
          setStore("session", "info", event.data.sessionID, "agent", event.data.agent);
        message.insert(event.data.sessionID, {
          id: ID.fromEvent(event.id),
          type: "agent-switched",
          agent: event.data.agent,
          previous,
          time: { created: event.created }
        });
        return;
      }
      case "session.model.selected": {
        const previous = event.data.previous ?? store.session.info[event.data.sessionID]?.model;
        if (store.session.info[event.data.sessionID])
          setStore("session", "info", event.data.sessionID, "model", event.data.model);
        if (!store.session.message[event.data.sessionID]) return;
        message.insert(event.data.sessionID, {
          id: ID.fromEvent(event.id),
          type: "model-switched",
          model: event.data.model,
          previous,
          time: { created: event.created }
        });
        refresh(
          () => api().session.message.get({ sessionID: event.data.sessionID, messageID: ID.fromEvent(event.id) }).then((item) => {
            message.update(event.data.sessionID, (draft, index2) => {
              const position = index2.get(item.id);
              if (position === void 0) return message.append(draft, index2, item);
              draft[position] = item;
            });
          })
        );
        return;
      }
      case "session.renamed": {
        refresh(() => {
          const family = sync.pending(`session.family:${event.data.sessionID}`) ? result.session.sync(event.data.sessionID, { children: true }) : Promise.resolve();
          return Promise.all([result.session.sync(event.data.sessionID), family]).then(() => {
            if (store.session.info[event.data.sessionID])
              setStore("session", "info", event.data.sessionID, "title", event.data.title);
          });
        });
        return;
      }
      case "session.permissions":
        if (store.session.info[event.data.sessionID])
          setStore("session", "info", event.data.sessionID, "permissions", event.data.permissions);
        return;
      case "session.metadata.updated":
        if (store.session.info[event.data.sessionID])
          setStore("session", "info", event.data.sessionID, "metadata", reconcile(event.data.metadata));
        return;
      case "session.archived":
        if (store.session.info[event.data.sessionID])
          setStore("session", "info", event.data.sessionID, "time", "archived", event.created);
        return;
      case "session.unarchived":
        if (store.session.info[event.data.sessionID])
          setStore("session", "info", event.data.sessionID, "time", "archived", void 0);
        return;
      case "session.moved": {
        const current = store.session.info[event.data.sessionID];
        if (current) {
          const previous = {
            location: { ...current.location },
            projectID: current.projectID,
            subpath: current.subpath
          };
          setStore("session", "info", event.data.sessionID, "location", event.data.location);
          setStore("session", "info", event.data.sessionID, "projectID", event.data.projectID);
          setStore("session", "info", event.data.sessionID, "subpath", event.data.subpath);
          message.insert(event.data.sessionID, {
            id: ID.fromEvent(event.id),
            type: "location-switched",
            location: event.data.location,
            projectID: event.data.projectID,
            subpath: event.data.subpath,
            previous,
            time: { created: event.created }
          });
        }
        return;
      }
      case "worktree.resolved": {
        for (const [sessionID, info] of Object.entries(store.session.info)) {
          const explicit = event.data.adopted?.includes(info.projectID);
          const directory = explicit ? store.project.info[info.projectID]?.canonical : info.location.directory;
          if (!directory) {
            result.session.invalidate(sessionID);
            refresh(() => result.session.sync(sessionID));
            continue;
          }
          const adopted = adopt(
            {
              projectID: info.projectID,
              directory
            },
            event.data
          );
          if (!adopted) continue;
          setStore("session", "info", sessionID, "projectID", adopted.projectID);
          setStore("session", "info", sessionID, "subpath", adopted.subpath);
        }
        return;
      }
      case "session.inbox.delivered": {
        const admitted = result.session.input.has(event.data.sessionID, event.data.inboxID);
        removePending(event.data.sessionID, event.data.inboxID);
        message.update(event.data.sessionID, (draft, index2) => {
          const position = index2.get(event.data.inboxID);
          if (position === void 0) return;
          const existing = draft[position];
          if (!existing || !admitted) return;
          existing.time.created = event.created;
          draft.splice(position, 1);
          draft.push(existing);
          message.reindex(draft, index2, position);
        });
        compacting.get(event.data.sessionID)?.observed.add(event.data.inboxID);
        return;
      }
      case "session.inbox.delivery.changed":
        updatePending(event.data.sessionID, event.data.inboxID, event.data.delivery);
        return;
      case "session.inbox.cancelled": {
        retractLocal(event.data.sessionID, event.data.inboxID);
        compacting.get(event.data.sessionID)?.observed.add(event.data.inboxID);
        return;
      }
      case "session.inbox.enqueued": {
        outbox.delete(event.data.inboxID);
        const item = {
          id: event.data.inboxID,
          sessionID: event.data.sessionID,
          time: { created: event.created },
          ...event.data.item
        };
        pendingUpdates.get(item.sessionID)?.set(item.id, item);
        admitLocal(item);
        if (event.data.item.type === "compaction") {
          const active = compacting.get(event.data.sessionID);
          active?.observed.add(event.data.inboxID);
          if (active && active.id !== event.data.inboxID && outbox.delete(active.id))
            removePending(event.data.sessionID, active.id);
        }
        return;
      }
      case "session.instructions.updated":
        const updateText = event.data.text;
        if (updateText === void 0) return;
        message.insert(event.data.sessionID, {
          id: ID.fromEvent(event.id),
          type: "system",
          text: updateText,
          description: `Instructions updated: ${Object.keys(event.data.delta).join(", ")}`,
          metadata: event.metadata,
          time: { created: event.created }
        });
        return;
      case "session.synthetic":
        message.insert(event.data.sessionID, {
          id: ID.fromEvent(event.id),
          type: "synthetic",
          text: event.data.text,
          description: event.data.description,
          metadata: event.data.metadata,
          time: { created: event.created }
        });
        return;
      case "session.shell.started":
        message.insert(event.data.sessionID, {
          id: ID.fromEvent(event.id),
          type: "shell",
          shellID: event.data.shell.id,
          command: event.data.shell.command,
          status: event.data.shell.status,
          exit: event.data.shell.exit,
          metadata: event.data.shell.metadata.background === true ? { ...event.metadata, background: true } : event.metadata,
          time: { created: event.created }
        });
        return;
      case "session.shell.ended":
        if (!store.session.message[event.data.sessionID]) return;
        message.update(event.data.sessionID, (draft) => {
          const match = message.shell(draft, event.data.shell.id);
          if (!match) return;
          match.status = event.data.shell.status;
          match.exit = event.data.shell.exit;
          match.output = event.data.output;
          match.time.completed = event.created;
        });
        return;
      case "session.step.started":
        message.update(event.data.sessionID, (draft, index2) => {
          const position = index2.get(event.data.assistantMessageID);
          const existing = position === void 0 ? void 0 : draft[position];
          if (existing?.type === "assistant") {
            existing.agent = event.data.agent;
            existing.model = event.data.model;
            existing.retry = void 0;
            existing.error = void 0;
            existing.finish = void 0;
            existing.rawFinish = void 0;
            existing.native = void 0;
            existing.time.created = event.data.started;
            existing.time.firstToken = void 0;
            existing.time.streamed = void 0;
            existing.time.completed = void 0;
            if (event.data.snapshot) existing.snapshot = { ...existing.snapshot, start: event.data.snapshot };
            return;
          }
          const currentAssistant = message.activeAssistant(draft);
          if (currentAssistant) {
            currentAssistant.retry = void 0;
            currentAssistant.time.completed = event.created;
          }
          message.append(draft, index2, {
            id: event.data.assistantMessageID,
            type: "assistant",
            agent: event.data.agent,
            model: event.data.model,
            metadata: event.metadata,
            content: [],
            snapshot: event.data.snapshot ? { start: event.data.snapshot } : void 0,
            time: { created: event.data.started }
          });
        });
        return;
      case "session.step.streamed":
        message.editAssistant(event.data.sessionID, event.data.assistantMessageID, (assistant) => {
          assistant.time.streamed = event.created;
        });
        return;
      case "session.step.first-token":
        message.editAssistant(event.data.sessionID, event.data.assistantMessageID, (assistant) => {
          assistant.time.firstToken = event.created;
        });
        return;
      case "session.step.ended": {
        message.editAssistant(event.data.sessionID, event.data.assistantMessageID, (assistant) => {
          assistant.time.completed = event.created;
          assistant.finish = event.data.finish;
          assistant.rawFinish = event.data.rawFinish;
          assistant.native = event.data.native;
          assistant.cost = event.data.cost;
          assistant.tokens = event.data.tokens;
          if (event.data.snapshot) assistant.snapshot = { ...assistant.snapshot, end: event.data.snapshot };
        });
        return;
      }
      case "session.step.failed":
        if (event.location && (event.data.error.type === "provider.budget-limit" || event.data.error.type === "provider.model-budget-limit"))
          refreshUsageLimits(event.location);
        message.editAssistant(event.data.sessionID, event.data.assistantMessageID, (assistant) => {
          assistant.time.completed = event.created;
          assistant.finish = event.data.finish ?? "error";
          assistant.rawFinish = event.data.rawFinish;
          assistant.native = event.data.native;
          assistant.error = event.data.error;
          assistant.retry = void 0;
          if (event.data.cost !== void 0 && event.data.tokens !== void 0) {
            assistant.cost = event.data.cost;
            assistant.tokens = event.data.tokens;
          }
        });
        return;
      case "session.text.started":
        message.editAssistant(event.data.sessionID, event.data.assistantMessageID, (assistant) => {
          assistant.content.push({ type: "text", text: "" });
        });
        return;
      case "session.text.delta":
        message.editText(event.data.sessionID, event.data.assistantMessageID, (text) => {
          text.text += event.data.delta;
        });
        return;
      case "session.text.ended":
        message.editText(event.data.sessionID, event.data.assistantMessageID, (text) => {
          text.text = event.data.text;
        });
        return;
      case "session.tool.input.started":
        message.editAssistant(event.data.sessionID, event.data.assistantMessageID, (assistant) => {
          assistant.content.push({
            type: "tool",
            id: event.data.id,
            name: event.data.name,
            time: { created: event.created },
            state: { status: "streaming", input: "" }
          });
        });
        return;
      case "session.tool.input.delta":
        message.editTool(event.data.sessionID, event.data.assistantMessageID, event.data.id, (tool) => {
          if (tool.state.status === "streaming") tool.state.input += event.data.delta;
        });
        return;
      case "session.tool.input.ended":
        message.editTool(event.data.sessionID, event.data.assistantMessageID, event.data.id, (tool) => {
          if (tool.state.status === "streaming") tool.state.input = event.data.text;
        });
        return;
      case "session.tool.called":
        message.editTool(event.data.sessionID, event.data.assistantMessageID, event.data.id, (tool) => {
          tool.time.ran = event.created;
          tool.executed = event.data.executed;
          tool.native = event.data.native;
          tool.state = { status: "running", input: event.data.input, metadata: {} };
        });
        return;
      case "session.tool.progress":
        message.editTool(event.data.sessionID, event.data.assistantMessageID, event.data.id, (tool) => {
          if (tool.state.status === "running") tool.state.metadata = event.data.metadata;
        });
        return;
      case "session.tool.success":
        message.editTool(event.data.sessionID, event.data.assistantMessageID, event.data.id, (tool) => {
          if (tool.state.status !== "running") return;
          tool.state = {
            status: "completed",
            input: tool.state.input,
            metadata: event.data.metadata,
            content: omitFiles() ? omitFileData(event.data.content) : [...event.data.content]
          };
          tool.executed = event.data.executed || tool.executed === true;
          if (event.data.native) tool.native = { ...tool.native, ...event.data.native };
          tool.time.completed = event.created;
        });
        return;
      case "session.tool.failed":
        message.editTool(event.data.sessionID, event.data.assistantMessageID, event.data.id, (tool) => {
          if (tool.state.status !== "streaming" && tool.state.status !== "running") return;
          tool.state = {
            status: "error",
            error: event.data.error,
            input: typeof tool.state.input === "string" ? {} : tool.state.input,
            metadata: event.data.metadata,
            content: omitFiles() && event.data.content ? omitFileData(event.data.content) : event.data.content
          };
          tool.executed = event.data.executed || tool.executed === true;
          if (event.data.native) tool.native = { ...tool.native, ...event.data.native };
          tool.time.completed = event.created;
        });
        return;
      case "session.reasoning.started":
        message.editAssistant(event.data.sessionID, event.data.assistantMessageID, (assistant) => {
          assistant.content.push({
            type: "reasoning",
            text: "",
            native: event.data.native,
            time: { created: event.created }
          });
        });
        return;
      case "session.reasoning.delta":
        message.editReasoning(event.data.sessionID, event.data.assistantMessageID, (reasoning) => {
          reasoning.text += event.data.delta;
        });
        return;
      case "session.reasoning.ended":
        message.editReasoning(event.data.sessionID, event.data.assistantMessageID, (reasoning) => {
          reasoning.text = event.data.text;
          reasoning.time = { created: reasoning.time?.created ?? event.created, completed: event.created };
          if (event.data.native !== void 0) reasoning.native = event.data.native;
        });
        return;
      case "session.retry.scheduled":
        message.editAssistant(event.data.sessionID, event.data.assistantMessageID, (assistant) => {
          assistant.retry = { attempt: event.data.attempt, at: event.data.at, error: event.data.error };
        });
        return;
      case "session.execution.started":
        setSessionActive(event.data.sessionID, "running");
        if (!store.session.info[event.data.sessionID] && !sync.has(`session:${event.data.sessionID}`)) return;
        result.session.invalidate(event.data.sessionID);
        refresh(() => result.session.sync(event.data.sessionID));
        return;
      case "session.compaction.started":
        if (event.data.inputID) removePending(event.data.sessionID, event.data.inputID);
        message.insert(event.data.sessionID, {
          id: event.data.inputID ?? ID.fromEvent(event.id),
          type: "compaction",
          status: "running",
          reason: event.data.reason,
          summary: "",
          time: { created: event.created }
        });
        if (event.data.inputID) compacting.get(event.data.sessionID)?.observed.add(event.data.inputID);
        return;
      case "session.execution.succeeded":
      case "session.execution.failed":
      case "session.execution.interrupted":
        setSessionActive(event.data.sessionID, "idle");
        message.update(event.data.sessionID, (draft) => {
          const currentAssistant = message.activeAssistant(draft);
          if (currentAssistant) currentAssistant.retry = void 0;
        });
        if (event.type === "session.execution.interrupted" && event.data.reason === "shutdown") return;
        message.insert(event.data.sessionID, {
          id: ID.fromEvent(event.id),
          type: "idle",
          outcome: event.type === "session.execution.succeeded" ? "succeeded" : event.type === "session.execution.failed" ? "failed" : "interrupted",
          ...event.type === "session.execution.failed" ? { error: event.data.error } : {},
          time: { created: event.created }
        });
        if (store.session.message[event.data.sessionID]?.some(
          (item) => item.type === "assistant" && item.content.some(
            (part) => part.type === "tool" && (part.state.status === "streaming" || part.state.status === "running")
          )
        )) {
          sync.invalidate(`session.message:${event.data.sessionID}`);
          refresh(() => result.session.message.sync(event.data.sessionID));
        }
        if (!store.session.info[event.data.sessionID] && !sync.has(`session:${event.data.sessionID}`)) return;
        result.session.invalidate(event.data.sessionID);
        refresh(() => result.session.sync(event.data.sessionID));
        return;
      case "session.viewed":
        if (!store.session.info[event.data.sessionID] && !sync.has(`session:${event.data.sessionID}`)) return;
        result.session.invalidate(event.data.sessionID);
        refresh(() => result.session.sync(event.data.sessionID));
        return;
      case "session.revert.staged":
        if (store.session.info[event.data.sessionID])
          setStore("session", "info", event.data.sessionID, "revert", event.data.revert);
        return;
      case "session.revert.cleared":
        if (store.session.info[event.data.sessionID])
          setStore("session", "info", event.data.sessionID, "revert", void 0);
        return;
      case "session.revert.committed":
        if (store.session.info[event.data.sessionID]) {
          setStore("session", "info", event.data.sessionID, "revert", void 0);
        }
        setStore(
          "session",
          "pending",
          event.data.sessionID,
          (store.session.pending[event.data.sessionID] ?? []).filter((item) => item.id < event.data.to)
        );
        message.update(event.data.sessionID, (draft, index2) => {
          const position = draft.findIndex((item) => item.id >= event.data.to);
          if (position === -1) return;
          for (const item of draft.splice(position)) index2.delete(item.id);
        });
        return;
      case "session.compaction.delta":
        if (!store.session.message[event.data.sessionID]) return;
        message.update(event.data.sessionID, (draft) => {
          const current = message.compaction(draft);
          if (current?.status === "running") current.summary += event.data.text;
        });
        return;
      case "session.compaction.ended":
        message.update(event.data.sessionID, (draft, index2) => {
          const position = draft.findLastIndex((item) => item.type === "compaction" && item.status === "running");
          const current = draft[position];
          if (current?.type === "compaction") {
            Object.assign(current, {
              status: "completed",
              reason: event.data.reason,
              model: event.data.model,
              native: event.data.native,
              summary: event.data.text,
              cost: event.data.cost,
              tokens: event.data.tokens
            });
            return;
          }
          message.append(draft, index2, {
            id: ID.fromEvent(event.id),
            type: "compaction",
            status: "completed",
            reason: event.data.reason,
            model: event.data.model,
            native: event.data.native,
            summary: event.data.text,
            cost: event.data.cost,
            tokens: event.data.tokens,
            time: { created: event.created }
          });
        });
        return;
      case "session.compaction.failed":
        if (event.data.inputID) removePending(event.data.sessionID, event.data.inputID);
        message.update(event.data.sessionID, (draft, index2) => {
          const position = draft.findLastIndex((item) => item.type === "compaction" && item.status === "running");
          const current = draft[position];
          const failed = {
            id: current?.id ?? event.data.inputID ?? ID.fromEvent(event.id),
            type: "compaction",
            status: "failed",
            reason: event.data.reason,
            error: event.data.error,
            metadata: current?.type === "compaction" ? current.metadata : event.metadata,
            cost: event.data.cost,
            tokens: event.data.tokens,
            time: current?.type === "compaction" ? current.time : { created: event.created }
          };
          if (current?.type === "compaction") {
            draft[position] = failed;
            return;
          }
          message.append(draft, index2, failed);
        });
        if (event.data.inputID) compacting.get(event.data.sessionID)?.observed.add(event.data.inputID);
        return;
      case "permission.asked":
        if (store.session.permission[event.data.sessionID]?.some((request) => request.id === event.data.id)) return;
        setStore("session", "permission", event.data.sessionID, [
          ...store.session.permission[event.data.sessionID] ?? [],
          event.data
        ]);
        return;
      case "permission.replied":
        removePermission(event.data.sessionID, event.data.requestID);
        return;
      case "form.replied":
      case "form.cancelled":
        removeForm(event.data.sessionID, event.data.id, event.location);
        return;
    }
    if (event.type === "credential.updated" || event.type === "credential.switched") {
      Object.keys(store.location).forEach((key) => {
        const ref = JSON.parse(key);
        const location2 = { directory: ref[0], workspaceID: ref[1] ?? void 0 };
        refreshUsageLimits(location2);
        if (event.type === "credential.updated") {
          refreshLocation("integration", result.location.integration, location2);
          return;
        }
        if (store.location[key]?.integration)
          setStore("location", key, (data) => ({
            integration: data?.integration?.map((integration) => {
              if (integration.id !== event.data.integrationID) return integration;
              const active2 = integration.connections.find(
                (connection) => connection.type === "credential" && connection.id === event.data.credentialID
              );
              if (!active2) return integration;
              return {
                ...integration,
                connections: [active2, ...integration.connections.filter((connection) => connection !== active2)]
              };
            })
          }));
        const active = hasLocation("integration", location2) || hasLocation("model", location2) || hasLocation("provider", location2);
        result.location.model.invalidate(location2);
        result.location.provider.invalidate(location2);
        if (active)
          refresh(() => Promise.all([result.location.model.sync(location2), result.location.provider.sync(location2)]));
      });
      return;
    }
    if (!event.location) {
      const type = event.type;
      if (isCatalogEvent(type))
        Object.keys(store.location).forEach((key) => {
          const ref = JSON.parse(key);
          refreshCatalog(type, { directory: ref[0], workspaceID: ref[1] ?? void 0 });
        });
      return;
    }
    const location = event.location;
    switch (event.type) {
      case "provider.updated":
      case "model.updated":
      case "agent.updated":
      case "command.updated":
      case "skill.updated":
        refreshCatalog(event.type, location);
        break;
      case "vcs.branch.updated":
        refreshLocation("vcs", result.location.vcs, location);
        break;
      case "form.created":
        if (store.session.form[event.data.form.sessionID]?.some((form) => form.id === event.data.form.id)) break;
        setStore("session", "form", event.data.form.sessionID, [
          ...store.session.form[event.data.form.sessionID] ?? [],
          event.data.form.sessionID === "global" ? { ...event.data.form, location } : event.data.form
        ]);
        break;
      case "shell.created":
        setStore("location", locationKey(location), (data) => ({
          shell: {
            ...data?.shell,
            [event.data.info.id]: { ...event.data.info, location }
          }
        }));
        break;
      case "shell.exited":
      case "shell.deleted":
        if (!store.location[locationKey(location)]?.shell?.[event.data.id]) break;
        setStore("location", locationKey(location), (data) => ({
          shell: Object.fromEntries(Object.entries(data?.shell ?? {}).filter(([id]) => id !== event.data.id))
        }));
        break;
      case "reference.updated":
        refreshLocation("reference", result.location.reference, location);
        break;
      case "integration.updated": {
        refreshUsageLimits(location);
        const active = hasLocation("integration", location) || hasLocation("model", location) || hasLocation("provider", location);
        result.location.integration.invalidate(location);
        result.location.model.invalidate(location);
        result.location.provider.invalidate(location);
        if (active)
          refresh(
            () => Promise.all([
              result.location.integration.sync(location),
              result.location.model.sync(location),
              result.location.provider.sync(location)
            ])
          );
        break;
      }
      case "config.updated":
        refreshLocation("config", result.location.config, location);
        dormantFlags.delete(locationKey(location));
        refreshLocation("flags", flags, location);
        if (hasLocation("websearch", location)) refresh(() => result.location.websearch.refresh(location));
        break;
      case "websearch.updated":
        if (hasLocation("websearch", location)) refresh(() => result.location.websearch.refresh(location));
        break;
      // Authenticating an MCP integration reconnects its server, which emits mcp.status.changed,
      // so the mcp list syncs here rather than off integration.updated. The server emits one event
      // per MCP server as each settles, so a location booting nine servers emitted nine refetches.
      case "mcp.status.changed": {
        const active = hasLocation("mcpServer", location);
        result.location.mcp.server.invalidate(location);
        if (active) settle(`mcp.status:${locationKey(location)}`, () => result.location.mcp.server.sync(location));
        break;
      }
      case "mcp.resources.changed":
        refreshLocation("mcpResource", result.location.mcp.resource, location);
        break;
      // Fetching here would boot the location again, so a location that was evicted for being idle never stays
      // down. Its flags keep their last value until the next sync of the location.
      case "location.shutdown":
        dormantFlags.add(locationKey(location));
        flags.invalidate(location);
        break;
    }
  }
  function hasLocation(field, ref) {
    const id = locationKey(ref ?? defaultLocation());
    return store.location[id]?.[field] !== void 0 || sync.has(`location.${field}:${id}`);
  }
  function refreshCatalog(type, location) {
    if (type === "provider.updated") return refreshLocation("provider", result.location.provider, location);
    if (type === "model.updated") return refreshLocation("model", result.location.model, location);
    if (type === "agent.updated") return refreshLocation("agent", result.location.agent, location);
    if (type === "command.updated") return refreshLocation("command", result.location.command, location);
    refreshLocation("skill", result.location.skill, location);
  }
  function refreshLocation(field, resource, location) {
    const active = hasLocation(field, location);
    resource.invalidate(location);
    if (active) refresh(() => resource.sync(location));
  }
  function refreshUsageLimits(location) {
    const loaded = store.location[locationKey(location)]?.usageLimits !== void 0 || sync.has(`location.usageLimits:${locationKey(location)}`);
    usageLimits.invalidate(location);
    if (loaded) refresh(() => usageLimits.sync(location));
  }
  function locationResource(field, load, options) {
    const publish = (key, value) => setStore("location", key, { [field]: value });
    return {
      list: (ref) => store.location[locationKey(ref ?? defaultLocation())]?.[field],
      sync: (ref) => {
        const location = ref ?? defaultLocation();
        const id = locationKey(location);
        return sync.run(`location.${field}:${id}`, async () => {
          const response = await load(locationQuery(location));
          const key = locationKey(response.location);
          publish(key, response.data);
          if (options?.alias && key !== id) publish(id, response.data);
        });
      },
      invalidate: (ref) => sync.invalidate(`location.${field}:${locationKey(ref ?? defaultLocation())}`)
    };
  }
  const vcs = locationResource("vcs", (location) => api().vcs.get({ location }));
  const usageLimits = locationResource("usageLimits", (location) => api().experimental.usage.limits({ location }));
  const dormantFlags = /* @__PURE__ */ new Set();
  const [canonicalDirectory, setCanonicalDirectory] = createStore({});
  const canonicalRef = (location) => {
    const directory = canonicalDirectory[location.directory];
    return directory ? { directory, workspaceID: location.workspaceID } : location;
  };
  const flagResource = locationResource(
    "flags",
    (location) => api().experimental.flag.get({ location }).catch((error) => {
      if (!missingEndpoint(error)) throw error;
      return { location: { directory: location.directory }, data: {} };
    })
  );
  const flags = {
    list: (ref) => {
      const location = ref ?? defaultLocation();
      return flagResource.list(location) ?? flagResource.list(canonicalRef(location));
    },
    sync: (ref) => {
      const location = canonicalRef(ref ?? defaultLocation());
      dormantFlags.delete(locationKey(location));
      return flagResource.sync(location);
    },
    invalidate: (ref) => flagResource.invalidate(canonicalRef(ref ?? defaultLocation()))
  };
  const shells = locationResource("shell", async (location) => {
    const response = await api().shell.list({ location });
    const ref = { directory: response.location.directory };
    return {
      location: response.location,
      data: Object.fromEntries(response.data.map((info) => [info.id, { ...info, location: ref }]))
    };
  });
  function withinTree(sessionID, ancestorID) {
    const seen = /* @__PURE__ */ new Set();
    let current = sessionID;
    while (current && !seen.has(current)) {
      if (current === ancestorID) return true;
      seen.add(current);
      current = store.session.info[current]?.parentID;
    }
    return false;
  }
  function jobWithin(job, ancestorID) {
    return withinTree(job.sessionID, ancestorID) || job.kind === "subagent" && withinTree(job.childSessionID, ancestorID);
  }
  function removeJobTree(rootID) {
    jobUpdates.delete(rootID);
    sync.invalidate(`job:${rootID}`);
    const members = store.jobTree[rootID];
    if (!members) return;
    setStore(
      produce((draft) => {
        Object.keys(members).forEach((id) => delete draft.job[id]);
        delete draft.jobTree[rootID];
      })
    );
  }
  const result = {
    on: config.event.on,
    listen: config.event.listen,
    session: {
      list() {
        return sessions();
      },
      get(sessionID) {
        return store.session.info[sessionID];
      },
      missing(sessionID) {
        return Boolean(store.session.missing[sessionID]);
      },
      forget(sessionID) {
        markDeleted(sessionID);
      },
      creating(sessionID) {
        return creating.has(sessionID);
      },
      remember(info) {
        batch(() => {
          clearDeleted(info.id);
          setStore("session", "info", info.id, reconcile(info));
          sync.complete(`session:${info.id}`);
          registerSession(info.id);
        });
      },
      setStatus(sessionID, status) {
        setSessionActive(sessionID, status);
      },
      root(sessionID) {
        return resolveRoot(sessionID);
      },
      family(sessionID) {
        return store.session.family[resolveRoot(sessionID)] ?? [];
      },
      /** Clear heavy cached data for the root and all known descendants. */
      evict(sessionID) {
        const root = resolveRoot(sessionID);
        batch(() => {
          for (const id of /* @__PURE__ */ new Set([root, sessionID, ...store.session.family[root] ?? []])) evictSession(id);
        });
      },
      cost(sessionID) {
        const session = store.session.info[sessionID];
        if (!session) return 0;
        if (session.parentID) return session.cost;
        return (store.session.family[sessionID] ?? [sessionID]).reduce(
          (total, id) => total + (store.session.info[id]?.cost ?? 0),
          0
        );
      },
      status(sessionID) {
        return store.session.active[sessionID] ?? "idle";
      },
      active() {
        return Object.entries(store.session.active).flatMap(
          ([sessionID, status]) => status === "running" ? [sessionID] : []
        );
      },
      // Inputs are the pending user and synthetic items; compactions are control items.
      input: {
        list(sessionID) {
          return (store.session.pending[sessionID] ?? []).flatMap(
            (item) => item.type === "compaction" ? [] : [item.id]
          );
        },
        has(sessionID, inboxID) {
          return store.session.pending[sessionID]?.some((item) => item.id === inboxID && item.type !== "compaction") ?? false;
        }
      },
      pending: {
        list(sessionID) {
          return store.session.pending[sessionID] ?? [];
        },
        // An execution's idle boundary promotes every pending steer at once, so a steer only waits behind work
        // once the current execution has delivered input.
        status(sessionID, inboxID) {
          const pending = store.session.pending[sessionID] ?? [];
          const item = pending.find((entry) => entry.id === inboxID && entry.type === "user");
          if (!item) return void 0;
          if (item.delivery === "queue") return "queued";
          const messages = store.session.message[sessionID] ?? [];
          const boundary = messages.findLastIndex((entry) => entry.type === "idle");
          if ((store.session.active[sessionID] ?? "idle") === "idle")
            return boundary >= 0 && item.time.created <= messages[boundary].time.created ? "stranded" : "starting";
          return messages.slice(boundary + 1).some((entry) => entry.type === "user" && !pending.some((other) => other.id === entry.id)) ? "steering" : "starting";
        },
        sync(sessionID) {
          return sync.run(`session.pending:${sessionID}`, async () => {
            const started = deletionEpoch;
            const updates = /* @__PURE__ */ new Map();
            pendingUpdates.set(sessionID, updates);
            try {
              const snapshot = await api().session.inbox.list({ sessionID }).catch(evictMissing);
              if ((deletedAt.get(sessionID) ?? 0) > started) return;
              const current = new Map(snapshot.map((item) => [item.id, item]));
              updates.forEach((item, id) => {
                if (item === void 0) current.delete(id);
                else if (typeof item === "string") {
                  const existing = current.get(id);
                  if (existing) current.set(id, { ...existing, delivery: item });
                } else current.set(id, item);
              });
              const pending = [...current.values()];
              pending.forEach((item) => outbox.delete(item.id));
              if (pending.some((item) => item.type === "compaction"))
                store.session.pending[sessionID]?.filter((item) => item.type === "compaction").forEach((item) => outbox.delete(item.id));
              const inflight = (store.session.pending[sessionID] ?? []).filter((item) => outbox.has(item.id));
              const merged = inflight.length === 0 ? pending : [...pending, ...inflight];
              const listed = new Set(merged.map((item) => item.id));
              const dropped = result.session.input.list(sessionID).filter((id) => !listed.has(id));
              if (dropped.length > 0) stranded.set(sessionID, /* @__PURE__ */ new Set([...stranded.get(sessionID) ?? [], ...dropped]));
              batch(() => {
                setStore("session", "pending", sessionID, reconcile(merged));
                merged.forEach(materializeInboxMessage);
              });
            } finally {
              if (pendingUpdates.get(sessionID) === updates) pendingUpdates.delete(sessionID);
            }
          });
        },
        invalidate(sessionID) {
          sync.invalidate(`session.pending:${sessionID}`);
        }
      },
      // Optimistic session creation: admit a local record under a
      // client-minted ID so a session view can mount immediately, then create
      // the session on the server. The session.created echo re-syncs the
      // record by ID, so the durable payload replaces the client's guess.
      // Returns the ID synchronously along with the in-flight request:
      // callers gate session-dependent sends on the request (prompt() gates
      // itself on any in-flight create of its session automatically).
      create(input) {
        const { projectID, ...payload } = input;
        const id = payload.id ?? SessionID.create();
        const location = payload.location ?? defaultLocation();
        const fresh = !store.session.info[id];
        clearDeleted(id);
        if (fresh) {
          const now = Date.now();
          sessionOutbox.add(id);
          result.session.remember({
            id,
            projectID: projectID ?? store.location[locationKey(location)]?.info?.project.id ?? "",
            agent: payload.agent,
            model: payload.model,
            cost: 0,
            tokens: { input: 0, output: 0, reasoning: 0, cache: { read: 0, write: 0 } },
            time: { created: now, updated: now },
            title: payload.title,
            location
          });
          sync.complete(`session.family:${id}`);
          sync.complete(`session.pending:${id}`);
          sync.complete(`session.message:${id}`);
          anchored.add(id);
        }
        const request = Promise.resolve().then(() => api().session.create({ ...payload, id, location })).then((info) => {
          sessionOutbox.delete(id);
          result.session.remember(info);
          return info;
        }).catch((error) => {
          if (fresh && sessionOutbox.delete(id)) removeSession(id);
          throw error;
        });
        if (fresh) track(creating, id, request);
        return { id, request };
      },
      compact(input) {
        const active = compacting.get(input.sessionID);
        if (active) return active.request;
        const id = ID.create();
        if (!store.session.pending[input.sessionID]?.some((item) => item.type === "compaction")) {
          outbox.add(id);
          admitLocal({
            id,
            sessionID: input.sessionID,
            time: { created: Date.now() },
            type: "compaction",
            delivery: "steer",
            payload: {}
          });
        }
        const observed = /* @__PURE__ */ new Set();
        const request = sendAdmission(input.sessionID, async () => {
          if (input.model) await api().session.switchModel({ sessionID: input.sessionID, model: input.model });
          return api().session.compact({ sessionID: input.sessionID, id });
        }).then((item) => {
          batch(() => {
            outbox.delete(id);
            if (item.id !== id) removePending(input.sessionID, id);
            if (!observed.has(item.id) && !messageIndex.get(input.sessionID)?.has(item.id)) admitLocal(item);
          });
          return item;
        }).catch((error) => {
          if (outbox.delete(id)) removePending(input.sessionID, id);
          throw error;
        }).finally(() => {
          if (compacting.get(input.sessionID)?.request === request) compacting.delete(input.sessionID);
        });
        compacting.set(input.sessionID, { id, observed, request });
        return request;
      },
      // Runs a session request this layer does not model, such as a shell or a
      // server command, in the session's send chain: `prepare` and then `send`
      // start once the prompts, compactions and sequenced requests made before
      // it have left, so the server receives them in the order they were made.
      // The chain keeps the order in which requests leave, not the work they
      // start: such a request can stay open for as long as that work runs, as a
      // shell command's does until its process exits. Its link therefore ends
      // when the request settles or has had `SEQUENCE_HANDOFF_MS` to reach the
      // server, whichever is first.
      sequence(sessionID, send, prepare) {
        const left = Promise.withResolvers();
        return sendAdmission(
          sessionID,
          async () => {
            await prepare?.();
            const request = send();
            left.resolve();
            return request;
          },
          void 0,
          (request) => Promise.race([
            request,
            left.promise.then(() => new Promise((resolve) => setTimeout(resolve, SEQUENCE_HANDOFF_MS)))
          ])
        );
      },
      // Optimistic prompt admission: render the prompt immediately under a
      // client-minted ID, send it, and let the durable inbox.enqueued echo
      // upsert that same ID with the server's payload. Server admission is
      // idempotent per ID, so retrying with the identical payload cannot
      // double-admit.
      prompt(input) {
        const { gate, prepare, ...request } = input;
        const id = request.id ?? ID.create();
        const fresh = !messageIndex.get(request.sessionID)?.has(id) && !store.session.pending[request.sessionID]?.some((item) => item.id === id);
        if (fresh) {
          const files = optimisticFiles(request.files);
          const payload = {
            text: request.text,
            agents: request.agents?.map((agent) => ({ ...agent })),
            metadata: request.metadata
          };
          if (files) payload.files = files;
          outbox.add(id);
          admitLocal({
            id,
            sessionID: request.sessionID,
            time: { created: Date.now() },
            type: "user",
            delivery: request.delivery ?? "steer",
            // File-URI attachments and skills stay off the optimistic row: their durable
            // forms are server-loaded (content, mime, resolution), so they
            // fill in when the echo upserts the row. Inline data URLs already carry
            // their mime and base64 payload, so they render immediately.
            payload
          });
        }
        return sendAdmission(
          request.sessionID,
          async () => {
            await prepare?.();
            return api().session.prompt({ ...request, id });
          },
          gate
        ).catch((error) => {
          if (fresh && outbox.delete(id)) retractLocal(request.sessionID, id);
          throw error;
        });
      },
      sync(sessionID, options) {
        return sync.run(options?.children ? `session.family:${sessionID}` : `session:${sessionID}`, async () => {
          const started = deletionEpoch;
          const [info, children] = await Promise.all([
            api().session.get({ sessionID }).catch(evictMissing),
            options?.children ? listChildren({ parentID: sessionID, order: "desc", limit: CHILD_PAGE }) : []
          ]);
          const sessions2 = [info, ...children].filter((session) => (deletedAt.get(session.id) ?? 0) <= started);
          batch(() => {
            setStore(
              "session",
              "info",
              produce((draft) => {
                for (const session of sessions2) draft[session.id] = session;
              })
            );
            for (const session of sessions2) {
              clearDeleted(session.id);
              sync.complete(`session:${session.id}`);
              registerSession(session.id);
            }
          });
        });
      },
      invalidate(sessionID) {
        sync.invalidate(`session:${sessionID}`);
      },
      message: {
        list(sessionID) {
          return store.session.message[sessionID] ?? [];
        },
        get(sessionID, messageID) {
          const messages = store.session.message[sessionID];
          const position = messageIndex.get(sessionID)?.get(messageID);
          return position === void 0 ? void 0 : messages?.[position];
        },
        /** Re-reads every loaded message whose tool file data was dropped, for a client that starts showing tool files. */
        restoreFiles() {
          const sessions2 = Object.entries(store.session.message).flatMap(([sessionID, messages]) => {
            const ids = (messages ?? []).filter(hasDroppedFileData).map((item) => item.id);
            return ids.length === 0 ? [] : [{ sessionID, ids }];
          });
          return Promise.all(
            sessions2.map(
              (session) => session.ids.reduce(
                (previous, messageID) => previous.then(() => restoreMessageFiles(session.sessionID, messageID).catch(refreshFailed)),
                Promise.resolve()
              )
            )
          );
        },
        sync(sessionID) {
          return sync.run(`session.message:${sessionID}`, async () => {
            const started = deletionEpoch;
            const history = () => {
              if (!anchored.has(sessionID)) return [];
              const inputs = new Set(result.session.input.list(sessionID));
              return (store.session.message[sessionID] ?? []).filter(
                (item) => !outbox.has(item.id) && !inputs.has(item.id) && !stranded.get(sessionID)?.has(item.id)
              );
            };
            const newest = await api().message.list({
              sessionID,
              limit: config.initialMessageLimit?.() ?? messagePageLimit,
              order: "desc"
            }).catch(evictMissing);
            if ((deletedAt.get(sessionID) ?? 0) > started) return;
            const pages = [newest];
            const read = () => pages.flatMap((page) => page.data).toReversed();
            for (const limit of bridgePageLimits) {
              const next = pages.at(-1)?.cursor.next;
              if (!next || !apart(history(), read())) break;
              pages.push(await api().message.list({ sessionID, limit, cursor: next }).catch(evictMissing));
              if ((deletedAt.get(sessionID) ?? 0) > started) return;
            }
            const fetched = read().map(stored);
            const refreshed = new Map(
              (await Promise.all(
                (before(history(), fetched) ?? []).filter(unsettled).map(
                  (item) => api().session.message.get({ sessionID, messageID: item.id }).then(stored).catch((error) => isMessageNotFoundError(error) ? void 0 : evictMissing(error))
                )
              )).flatMap((item) => item ? [[item.id, item]] : [])
            );
            if ((deletedAt.get(sessionID) ?? 0) > started) return;
            const ids = new Set(fetched.map((item) => item.id));
            const admitted = new Set(
              (store.session.pending[sessionID] ?? []).flatMap(
                (item) => item.type === "user" || item.type === "synthetic" ? [item.id] : []
              )
            );
            const local = (store.session.message[sessionID] ?? []).filter(
              (item) => !ids.has(item.id) && (outbox.has(item.id) || admitted.has(item.id))
            );
            const kept = before(history(), fetched)?.map((item) => refreshed.get(item.id) ?? item);
            const messages = [...kept ?? [], ...fetched, ...local];
            const delivered = [...admitted].filter((id) => ids.has(id));
            batch(() => {
              delivered.forEach((id) => {
                outbox.delete(id);
                removePending(sessionID, id);
              });
              anchored.add(sessionID);
              stranded.delete(sessionID);
              messageIndex.set(sessionID, new Map(messages.map((message2, index2) => [message2.id, index2])));
              setStore("session", "message", sessionID, reconcile(messages));
              if (!kept) setStore("session", "messageCursor", sessionID, pages.at(-1)?.cursor.next ?? void 0);
            });
          });
        },
        more(sessionID) {
          return store.session.messageCursor[sessionID] !== void 0;
        },
        loading(sessionID) {
          return store.session.messageLoading[sessionID] ?? false;
        },
        async loadMore(sessionID, options) {
          const signal = options?.signal;
          if (signal?.aborted) return;
          while (messageLoads.has(sessionID)) {
            const published = await (() => {
              const pending = messageLoads.get(sessionID);
              if (!signal) return pending;
              const aborted = Promise.withResolvers();
              const cancel = () => aborted.resolve();
              signal.addEventListener("abort", cancel, { once: true });
              return Promise.race([pending, aborted.promise]).catch((error) => {
                if (!signal.aborted) throw error;
              }).finally(() => signal.removeEventListener("abort", cancel));
            })();
            if (!options?.all && published || signal?.aborted) return;
          }
          const cursor = store.session.messageCursor[sessionID];
          if (!cursor || signal?.aborted) return;
          setStore("session", "messageLoading", sessionID, true);
          const request = (async () => {
            const fetched = [];
            let next = cursor;
            do {
              const response = await api().message.list(
                {
                  sessionID,
                  limit: options?.all ? 200 : messagePageLimit,
                  cursor: next
                },
                { signal }
              );
              if (signal?.aborted) return;
              fetched.push(...response.data.map(stored));
              next = response.cursor.next ?? void 0;
              if (!options?.all) break;
            } while (next);
            if (store.session.messageCursor[sessionID] !== cursor) return;
            const existing = store.session.message[sessionID] ?? [];
            const ids = new Set(existing.map((item) => item.id));
            const messages = [...fetched.reverse().filter((item) => !ids.has(item.id)), ...existing];
            batch(() => {
              options?.beforePublish?.();
              messageIndex.set(sessionID, new Map(messages.map((item, position) => [item.id, position])));
              setStore("session", "message", sessionID, reconcile(messages));
              setStore("session", "messageCursor", sessionID, next);
            });
            return true;
          })().catch((error) => {
            if (!signal?.aborted) throw error;
          }).finally(() => setStore("session", "messageLoading", sessionID, false));
          track(messageLoads, sessionID, request);
          await request;
        },
        invalidate(sessionID) {
          sync.invalidate(`session.message:${sessionID}`);
        }
      },
      permission: {
        list(sessionID) {
          return store.session.permission[sessionID];
        },
        sessions() {
          return Object.entries(store.session.permission).flatMap(
            ([sessionID, requests]) => requests.length > 0 ? [sessionID] : []
          );
        },
        sync(sessionID) {
          return sync.run(`session.permission:${sessionID}`, async () => {
            const started = deletionEpoch;
            const list = await api().permission.list({ sessionID }).catch(evictMissing);
            if ((deletedAt.get(sessionID) ?? 0) > started) return;
            setStore("session", "permission", sessionID, list);
          });
        },
        invalidate(sessionID) {
          sync.invalidate(`session.permission:${sessionID}`);
        },
        async reply(input) {
          await api().permission.reply(input).catch((error) => {
            if (!isPermissionNotFoundError(error)) throw error;
          });
          removePermission(input.sessionID, input.requestID);
        }
      },
      form: {
        list(sessionID, ref) {
          const forms = store.session.form[sessionID];
          if (sessionID !== "global") return forms;
          if (!ref) return;
          const key = locationKey(ref);
          return forms?.filter((form) => form.location && locationKey(form.location) === key);
        },
        sessions() {
          return Object.entries(store.session.form).flatMap(
            ([sessionID, forms]) => sessionID !== "global" && forms.length > 0 ? [sessionID] : []
          );
        },
        sync(sessionID, ref) {
          const key = `session.form:${sessionID}:${sessionID === "global" ? locationKey(ref ?? defaultLocation()) : ""}`;
          return sync.run(key, async () => {
            if (sessionID === "global") {
              const response = await api().form.list({
                location: locationQuery(ref ?? defaultLocation())
              });
              const location = {
                directory: response.location.directory
              };
              const locationID = locationKey(location);
              setStore("session", "form", sessionID, [
                ...(store.session.form[sessionID] ?? []).filter(
                  (form) => form.location && locationKey(form.location) !== locationID
                ),
                ...response.data.filter((form) => form.sessionID === "global").map((form) => ({ ...form, location }))
              ]);
              return;
            }
            const started = deletionEpoch;
            const list = await api().session.form.list({ sessionID }).catch(evictMissing);
            if ((deletedAt.get(sessionID) ?? 0) > started) return;
            setStore("session", "form", sessionID, list);
          });
        },
        invalidate(sessionID, ref) {
          sync.invalidate(
            `session.form:${sessionID}:${sessionID === "global" ? locationKey(ref ?? defaultLocation()) : ""}`
          );
        },
        reply(input, ref) {
          return settleForm(input, ref, api().session.form.reply(input, formRequestOptions(input.sessionID, ref)));
        },
        cancel(input, ref) {
          return settleForm(input, ref, api().session.form.cancel(input, formRequestOptions(input.sessionID, ref)));
        }
      }
    },
    project: {
      list() {
        return Object.values(store.project.info).filter((project) => project.time.archived === void 0).toSorted((a, b) => b.time.active - a.time.active);
      },
      get(projectID) {
        return store.project.info[projectID];
      },
      sync() {
        return sync.run("project", async () => {
          const projects = await api().project.list();
          setStore("project", "info", reconcile(Object.fromEntries(projects.map((project) => [project.id, project]))));
        });
      },
      invalidate() {
        sync.invalidate("project");
      },
      permission: {
        list(projectID) {
          return store.project.permission[projectID];
        },
        sync(projectID) {
          return sync.run(`project.permission:${projectID}`, async () => {
            setStore("project", "permission", projectID, await api().permission.saved.list({ projectID }));
          });
        },
        invalidate(projectID) {
          sync.invalidate(`project.permission:${projectID}`);
        }
      }
    },
    shell: {
      list(location) {
        return Object.values(shells.list(location) ?? {});
      },
      listBySession(sessionID) {
        return Object.values(store.location).flatMap((data) => Object.values(data.shell ?? {})).filter((shell) => shell.metadata.sessionID === sessionID);
      },
      get(id) {
        return Object.values(store.location).map((data) => data.shell?.[id]).find((shell) => shell !== void 0);
      },
      sync: shells.sync,
      invalidate: shells.invalidate
    },
    job: {
      // Running jobs owned by the session or any session below it: a synced tree's listed members, plus jobs whose
      // owner loaded session info places below it.
      list(sessionID) {
        const members = store.jobTree[sessionID];
        return Object.values(store.job).filter((job) => members?.[job.id] || jobWithin(job, sessionID));
      },
      sync(sessionID) {
        return sync.run(`job:${sessionID}`, async () => {
          const updates = /* @__PURE__ */ new Map();
          jobUpdates.set(sessionID, updates);
          const list = await api().experimental.job.list({ sessionID, descendants: true, status: "running" }).catch((error) => {
            if (jobUpdates.get(sessionID) === updates) jobUpdates.delete(sessionID);
            return evictMissing(error);
          });
          if (jobUpdates.get(sessionID) !== updates) return;
          jobUpdates.delete(sessionID);
          const listed = new Map(list.map((job) => [job.id, job]));
          const next = new Map(listed);
          updates.forEach((info, id) => {
            if (!info) return next.delete(id);
            if (listed.has(id) || jobWithin(info, sessionID)) next.set(id, info);
          });
          const previous = store.jobTree[sessionID] ?? {};
          setStore(
            produce((draft) => {
              Object.values(draft.job).forEach((job) => {
                if (next.has(job.id)) return;
                if (previous[job.id] || jobWithin(job, sessionID)) delete draft.job[job.id];
              });
              next.forEach((job, id) => draft.job[id] = job);
              draft.jobTree[sessionID] = Object.fromEntries([...next.keys()].map((id) => [id, true]));
            })
          );
        });
      },
      invalidate(sessionID) {
        sync.invalidate(`job:${sessionID}`);
      }
    },
    location: {
      info(ref) {
        return store.location[locationKey(ref ?? defaultLocation())]?.info;
      },
      default() {
        return defaultLocation();
      },
      syncInfo(ref) {
        const current = ref ?? defaultLocation();
        return sync.run(`location:${locationKey(current)}`, async () => {
          const location = await api().location.get({ location: locationQuery(current) });
          const key = locationKey(location);
          if (!store.location[key]) setStore("location", key, {});
          setStore("location", key, "info", location);
          if (location.directory !== current.directory) setCanonicalDirectory(current.directory, location.directory);
          if (!ref) {
            setDefaultLocation({ directory: location.directory });
          }
        });
      },
      async sync(ref) {
        await result.location.syncInfo(ref);
        const location = ref ?? defaultLocation();
        await Promise.all([
          flags.sync(location),
          result.location.vcs.sync(location),
          result.location.agent.sync(location),
          result.location.command.sync(location),
          result.location.integration.sync(location),
          result.location.mcp.server.sync(location),
          result.location.mcp.resource.sync(location),
          result.location.model.sync(location),
          result.location.provider.sync(location),
          result.location.reference.sync(location),
          result.location.skill.sync(location),
          result.shell.sync(location),
          result.session.form.sync("global", location)
        ]);
      },
      invalidate(ref) {
        const location = ref ?? defaultLocation();
        sync.invalidate(`location:${locationKey(location)}`);
        result.location.vcs.invalidate(location);
        result.location.agent.invalidate(location);
        result.location.command.invalidate(location);
        result.location.config.invalidate(location);
        result.location.integration.invalidate(location);
        result.location.mcp.server.invalidate(location);
        result.location.mcp.resource.invalidate(location);
        result.location.model.invalidate(location);
        result.location.provider.invalidate(location);
        result.location.reference.invalidate(location);
        result.location.skill.invalidate(location);
        flags.invalidate(location);
        result.shell.invalidate(location);
        result.session.form.invalidate("global", location);
      },
      vcs: { info: vcs.list, sync: vcs.sync, invalidate: vcs.invalidate },
      flag(key, ref) {
        return flags.list(ref)?.[key] === true;
      },
      flags: { list: flags.list, sync: flags.sync, invalidate: flags.invalidate },
      usage: { limits: usageLimits.list, sync: usageLimits.sync, invalidate: usageLimits.invalidate },
      agent: locationResource("agent", (location) => api().agent.list({ location })),
      command: locationResource("command", (location) => api().command.list({ location })),
      config: locationResource("config", async (location) => ({
        location: { directory: location.directory },
        data: await api().config.get({ location })
      })),
      integration: locationResource("integration", (location) => api().integration.list({ location })),
      mcp: {
        server: locationResource("mcpServer", (location) => api().mcp.list({ location })),
        resource: locationResource("mcpResource", async (location) => {
          const response = await api().mcp.resource.catalog({ location });
          return { location: response.location, data: response.data.resources };
        })
      },
      model: locationResource("model", (location) => api().model.list({ location }), { alias: true }),
      provider: locationResource("provider", (location) => api().provider.list({ location }), { alias: true }),
      reference: locationResource("reference", (location) => api().reference.list({ location })),
      websearch: {
        list(location) {
          return store.location[locationKey(location ?? defaultLocation())]?.websearch;
        },
        async refresh(ref) {
          const input = { location: locationQuery(ref ?? defaultLocation()) };
          const providers = await api().websearch.providers(input);
          const key = locationKey(providers.location);
          setStore("location", key, { websearch: providers.data });
        }
      },
      skill: locationResource("skill", (location) => api().skill.list({ location }))
    }
  };
  createEffect(() => {
    if (config.connection?.status() === "connected") return;
    sync.invalidate();
  });
  onCleanup(
    config.event.listen(({ details }) => {
      handleEvent(details);
    })
  );
  return result;
}
function missingEndpoint(error) {
  if (!(error instanceof ClientError)) return false;
  if (error.reason === "UnexpectedStatus") return error.cause?.status === 404;
  return error.reason === "UnsupportedContentType";
}

export { createData, locationKey, settleMs };
