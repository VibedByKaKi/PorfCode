import { createEffect, on, onCleanup } from '../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { createStore, produce, reconcile } from '../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/store/dist/store.mjs';
import { useConfig } from '../../config/index.mjs';
import { useData } from '../../context/data.mjs';
import { useClient } from '../../context/client.mjs';
import { defaultVerbosity, completePrevious, hasPart, append, groupRefs, partitionPending, messagePath, partPath, projectEntries } from './grouping/session.mjs';
import { groupID } from './anchors.mjs';

async function completeGroupBoundary(input) {
  while (input.active() && input.rows[0]?.type === "group" && input.more()) {
    const before = input.messages();
    await input.loadMore();
    if (input.messages() === before) return;
  }
}
function createSessionRows(sessionID, onSynced, beforePublish) {
  const data = useData();
  const client = useClient();
  const config = useConfig();
  const [rows, setRows] = createStore([]);
  const revertBoundary = () => data.session.get(sessionID())?.revert?.messageID;
  const turnTokens = () => Boolean(config.data.debug?.turn_tokens);
  const verbosity = () => config.data.session?.verbosity ?? defaultVerbosity;
  function reduce() {
    const messages = data.session.message.list(sessionID());
    const inputs = new Set(data.session.input.list(sessionID()));
    const pending = data.session.pending.list(sessionID());
    const queued = new Set(
      pending.flatMap((item) => item.type === "user" && item.delivery === "queue" ? [item.id] : [])
    );
    const visible = queued.size === 0 ? messages : messages.filter((message2) => !queued.has(message2.id));
    const boundary = revertBoundary();
    const rows2 = reduceSessionRows(
      boundary ? visible.filter((message2) => message2.id < boundary) : visible,
      inputs,
      turnTokens(),
      verbosity()
    );
    partitionPending(rows2, pendingPermissions());
    const position = rows2.findIndex((row) => row.type === "message" && inputs.has(row.messageID));
    rows2.splice(
      position === -1 ? rows2.length : position,
      0,
      ...pending.filter((item) => item.type === "compaction").map((item) => ({ type: "compaction-queued", inboxID: item.id }))
    );
    return rows2;
  }
  function rebuild() {
    setRows(
      produce((draft) => {
        draft.forEach((row) => {
          row.key = rowKey(row);
        });
      })
    );
    setRows(
      reconcile(
        reduce().map((row) => ({ ...row, key: rowKey(row) })),
        { key: "key" }
      )
    );
  }
  function pendingPermissions() {
    return new Set(
      (data.session.permission.list(sessionID()) ?? []).flatMap(
        (request) => request.source?.type === "tool" ? [request.source.id] : []
      )
    );
  }
  createEffect(() => {
    const pending = pendingPermissions();
    setRows(
      produce((draft) => {
        partitionPending(draft, pending);
      })
    );
  });
  createEffect(
    on([sessionID, () => client.connection.status()], ([id, status]) => {
      if (status !== "connected") return;
      rebuild();
      void data.session.pending.sync(id).catch(() => void 0);
      void data.session.message.sync(id).then(async () => {
        if (sessionID() !== id) return;
        rebuild();
        await completeGroupBoundary({
          rows,
          messages: () => data.session.message.list(id).length,
          more: () => data.session.message.more(id),
          loadMore: () => data.session.message.loadMore(id, { beforePublish }),
          active: () => sessionID() === id
        }).catch(() => void 0);
        if (sessionID() === id) onSynced?.(id);
      }).catch(() => void 0);
    })
  );
  createEffect(on(revertBoundary, rebuild, { defer: true }));
  createEffect(
    on(
      () => data.session.pending.list(sessionID()).flatMap((item) => {
        if (item.type === "compaction") return [`${item.id}:compaction`];
        if (item.type === "user" && item.delivery === "queue") return [`${item.id}:queue`];
        return [];
      }),
      rebuild,
      { defer: true }
    )
  );
  createEffect(
    on(
      () => data.session.message.list(sessionID()).flatMap(
        (message2) => message2.type === "user" || message2.type === "synthetic" ? [
          {
            id: message2.id,
            created: message2.time.created,
            input: data.session.input.has(sessionID(), message2.id)
          }
        ] : message2.type === "compaction" || message2.type === "idle" ? [
          {
            id: message2.id,
            created: message2.time.created
          }
        ] : []
      ),
      rebuild,
      { defer: true }
    )
  );
  createEffect(on([turnTokens, verbosity], rebuild, { defer: true }));
  const appendMessage = (messageID) => setRows(
    produce((draft) => {
      if (draft.some((row) => row.type === "message" && row.messageID === messageID)) return;
      const pending = isPending(messageID);
      const message2 = data.session.message.get(sessionID(), messageID);
      const index = message2?.type === "compaction" && pending ? queuedStart(draft) : pending ? draft.length : queuedStart(draft);
      if (!pending) completePrevious(draft, index);
      draft.splice(index, 0, { type: "message", messageID });
    })
  );
  const appendPart = (ref, part) => setRows(
    produce((draft) => {
      if (!hasPart(draft, ref)) {
        append(draft, ref, part, queuedStart(draft), verbosity());
        return;
      }
      if (part.type !== "reasoning" || part.time?.completed === void 0) return;
      const row = draft.find(
        (row2) => row2.type === "group" && row2.kind === "reasoning" && groupRefs(row2).some((item) => item.messageID === ref.messageID && item.partID === ref.partID)
      );
      if (row?.type === "group" && row.kind === "reasoning") row.completed = true;
    })
  );
  const appendFooter = (messageID) => setRows(
    produce((draft) => {
      if (draft.some((row) => row.type === "assistant-footer" && row.messageID === messageID)) return;
      const index = queuedStart(draft);
      completePrevious(draft, index);
      draft.splice(index, 0, { type: "assistant-footer", messageID });
    })
  );
  const removeFooter = (messageID) => setRows(
    produce((draft) => {
      const index = draft.findIndex((row) => row.type === "assistant-footer" && row.messageID === messageID);
      if (index !== -1) draft.splice(index, 1);
    })
  );
  const isPending = (messageID) => {
    const message2 = data.session.message.get(sessionID(), messageID);
    if (message2?.type === "user" || message2?.type === "synthetic") return data.session.input.has(sessionID(), messageID);
    return message2?.type === "compaction" && message2.status === "running";
  };
  const queuedStart = (rows2) => {
    const index = rows2.findIndex(
      (row) => row.type === "compaction-queued" || row.type === "message" && isPending(row.messageID)
    );
    return index === -1 ? rows2.length : index;
  };
  const message = (event) => {
    if (event.data.sessionID === sessionID()) appendMessage(event.id.replace(/^evt_/, "msg_"));
  };
  const input = (event) => {
    if (event.data.sessionID === sessionID() && (event.data.item.type === "user" || event.data.item.type === "synthetic" && event.data.item.payload.description?.trim()))
      appendMessage(event.data.inboxID);
  };
  const subscriptions = [
    data.on("session.inbox.enqueued", input),
    data.on("session.compaction.started", (event) => {
      if (event.data.sessionID === sessionID()) appendMessage(event.data.inputID ?? event.id.replace(/^evt_/, "msg_"));
    }),
    data.on("session.instructions.updated", message),
    data.on("session.synthetic", (event) => {
      if (event.data.sessionID === sessionID() && event.data.description?.trim())
        appendMessage(event.id.replace(/^evt_/, "msg_"));
    }),
    data.on("session.shell.started", message),
    data.on("session.agent.selected", message),
    data.on("session.model.selected", message),
    data.on("session.text.delta", (event) => {
      if (event.data.sessionID === sessionID() && event.data.delta.trim())
        appendPart({ messageID: event.data.assistantMessageID, partID: `text:${event.data.ordinal}` }, { type: "text" });
    }),
    data.on("session.text.ended", (event) => {
      if (event.data.sessionID === sessionID() && event.data.text.trim())
        appendPart({ messageID: event.data.assistantMessageID, partID: `text:${event.data.ordinal}` }, { type: "text" });
    }),
    data.on("session.reasoning.delta", (event) => {
      if (event.data.sessionID === sessionID() && event.data.delta.trim())
        appendPart(
          { messageID: event.data.assistantMessageID, partID: `reasoning:${event.data.ordinal}` },
          { type: "reasoning" }
        );
    }),
    data.on("session.reasoning.ended", (event) => {
      if (event.data.sessionID === sessionID() && event.data.text.trim())
        appendPart(
          { messageID: event.data.assistantMessageID, partID: `reasoning:${event.data.ordinal}` },
          { type: "reasoning", time: { completed: event.created } }
        );
    }),
    data.on("session.tool.input.started", (event) => {
      if (event.data.sessionID === sessionID())
        appendPart(
          { messageID: event.data.assistantMessageID, partID: event.data.id },
          { type: "tool", name: event.data.name }
        );
    }),
    data.on("session.retry.scheduled", (event) => {
      if (event.data.sessionID === sessionID()) appendFooter(event.data.assistantMessageID);
    }),
    data.on("session.step.started", (event) => {
      if (event.data.sessionID === sessionID()) removeFooter(event.data.assistantMessageID);
    }),
    data.on("session.step.ended", (event) => {
      if (event.data.sessionID !== sessionID() || ["tool-calls", "unknown"].includes(event.data.finish)) return;
      appendFooter(event.data.assistantMessageID);
      if (turnTokens()) rebuild();
    }),
    data.on("session.step.failed", (event) => {
      if (event.data.sessionID !== sessionID()) return;
      appendFooter(event.data.assistantMessageID);
      if (turnTokens()) rebuild();
    })
  ];
  onCleanup(() => subscriptions.forEach((unsubscribe) => unsubscribe()));
  return rows;
}
function rowKey(row) {
  switch (row.type) {
    case "group":
      return groupID(row, 0);
    case "part":
      return JSON.stringify([row.type, row.ref.messageID, row.ref.partID]);
    case "message":
    case "assistant-footer":
      return JSON.stringify([row.type, row.messageID]);
    case "compaction-queued":
      return JSON.stringify([row.type, row.inboxID]);
    case "turn-usage":
      return JSON.stringify([row.type, row.messageIDs[0]]);
    default:
      return row;
  }
}
function reduceSessionRows(messages, inputs = /* @__PURE__ */ new Set(), turnTokens = false, verbosity = defaultVerbosity) {
  const isInput = (message) => inputs.has(message.id);
  const pendingCompactions = messages.filter((message) => message.type === "compaction" && message.status === "running");
  const pending = /* @__PURE__ */ new Set([...pendingCompactions.map((message) => message.id), ...inputs]);
  const usage = turnTokens ? { steps: [], previousTurnCache: void 0 } : void 0;
  const legacy = !messages.some((message) => message.type === "idle");
  const flushTurn = (rows) => {
    if (!usage) return;
    const steps = usage.steps.filter(hasTokenUsage);
    const last = steps.at(-1);
    usage.steps.length = 0;
    if (!last) return;
    rows.push({
      entry: {
        type: "turn-usage",
        messageIDs: steps.map((step) => step.id),
        ...usage.previousTurnCache === void 0 ? {} : { previousCache: usage.previousTurnCache }
      }
    });
    usage.previousTurnCache = { read: last.tokens.cache.read, model: last.model };
  };
  let shownError;
  const entries = [
    ...messages.filter((message) => !pending.has(message.id)),
    ...pendingCompactions,
    ...messages.filter(isInput)
  ].reduce((rows, message) => {
    if (message.type !== "assistant") {
      if (message.type === "idle") {
        if (message.error && (message.error.type !== shownError?.type || message.error.message !== shownError.message))
          rows.push({ entry: { type: "message", messageID: message.id }, path: [], closesPrevious: true });
        shownError = void 0;
        flushTurn(rows);
        return rows;
      }
      if (message.type === "synthetic" && !message.description?.trim()) return rows;
      if (message.type === "compaction" && message.status !== "running")
        shownError = message.status === "failed" ? message.error : void 0;
      if (message.type === "compaction" && message.status === "completed" && usage) usage.previousTurnCache = void 0;
      rows.push({
        entry: { type: "message", messageID: message.id },
        path: messagePath(message, verbosity),
        closesPrevious: !pending.has(message.id)
      });
      return rows;
    }
    usage?.steps.push(message);
    shownError = message.error;
    const ordinals = { text: 0, reasoning: 0 };
    message.content.forEach((part) => {
      const partID = part.type === "tool" ? part.id : `${part.type}:${ordinals[part.type]++}`;
      if ((part.type === "text" || part.type === "reasoning") && !part.text.trim()) return;
      rows.push({
        entry: { type: "part", ref: { messageID: message.id, partID } },
        part,
        path: partPath(part, verbosity)
      });
    });
    const terminal = message.finish && !["tool-calls", "unknown"].includes(message.finish) || message.error;
    if (terminal || message.retry) {
      rows.push({ entry: { type: "assistant-footer", messageID: message.id } });
    }
    if (terminal && legacy) flushTurn(rows);
    return rows;
  }, []);
  return projectEntries(entries);
}
function cacheReuseDrop(previous, current) {
  if (previous === void 0) return;
  if (previous.model.providerID !== current.model.providerID || previous.model.id !== current.model.id || previous.model.variant !== current.model.variant)
    return;
  const drop = previous.read - current.read;
  if (current.model.providerID === "openai" && drop >= 1024 && drop <= 2048) return;
  return drop > 0 ? drop : void 0;
}
function hasTokenUsage(message) {
  return message.tokens !== void 0 && tokenTotal(message.tokens) > 0;
}
function tokenTotal(tokens) {
  return tokens.input + tokens.output + tokens.reasoning + tokens.cache.read + tokens.cache.write;
}
function messageBoundaryIDs(rows, messages) {
  const byID = new Map(messages.map((message) => [message.id, message]));
  const seen = /* @__PURE__ */ new Set();
  return rows.map((row) => {
    const id = rowBoundaryMessageID(row, byID);
    if (!id || seen.has(id)) return void 0;
    seen.add(id);
    return id;
  });
}
function sessionRowID(row, boundaryID) {
  if (boundaryID) return boundaryID;
  if (row.type === "part") return `session-part:${row.ref.messageID}:${row.ref.partID}`;
}
function rowBoundaryMessageID(row, messages) {
  if (row.type === "message") {
    const message2 = messages.get(row.messageID);
    if (message2?.type === "user" && message2.text.trim()) return message2.id;
    return void 0;
  }
  const messageID = row.type === "part" ? row.ref.messageID : row.type === "group" ? groupRefs(row)[0]?.messageID : row.type === "assistant-footer" ? row.messageID : row.type === "turn-usage" ? row.messageIDs[0] : void 0;
  if (!messageID) return void 0;
  const message = messages.get(messageID);
  if (message?.type === "assistant") return message.id;
}
function resolvePart(message, partID) {
  const tool = message.content.find((part) => part.type === "tool" && part.id === partID);
  if (tool) return tool;
  const match = /^(text|reasoning):(\d+)$/.exec(partID);
  if (!match) return;
  const ordinal = Number(match[2]);
  return message.content.filter((part) => part.type === match[1])[ordinal];
}

export { cacheReuseDrop, completeGroupBoundary, createSessionRows, messageBoundaryIDs, reduceSessionRows, resolvePart, sessionRowID };
