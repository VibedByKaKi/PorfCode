import * as ACPTranslate from "./translate.mjs";
import { total } from '../../../schema/src/token-usage.mjs';
import { project, update } from './child.mjs';
import { abandon as abandon$1, usesStandardUpdates, chunk, apply } from './compaction.mjs';
import { AuthRequiredError, ServiceFailureError } from './error.mjs';
import { errorToolUpdate, completedToolUpdate, runningToolUpdate, pendingToolCall } from './tool.mjs';

const RetryMeta = "opencode/retry";
const initial = {
  started: false,
  tools: /* @__PURE__ */ new Map(),
  retries: /* @__PURE__ */ new Map(),
  compactions: /* @__PURE__ */ new Map(),
  children: /* @__PURE__ */ new Map(),
  openChildren: /* @__PURE__ */ new Set(),
  shells: /* @__PURE__ */ new Map(),
  asks: /* @__PURE__ */ new Set()
};
function fold(state, event, ctx) {
  if (event.type === "session.created") return childCreated(state, event, ctx);
  const sessionID = sessionIDFromEvent(event);
  const child = sessionID ? state.children.get(sessionID) : void 0;
  const openChild = child && state.openChildren.has(child.id) ? child : void 0;
  if (event.type === "permission.asked" && (event.data.sessionID === ctx.sessionID || openChild)) {
    const tool = event.data.source?.id ? state.tools.get(toolKey(event.data.sessionID, event.data.source.id)) : void 0;
    return {
      state: { ...state, asks: new Set(state.asks).add(event.data.id) },
      outputs: [{ _tag: "PermissionAsk", event, tool, child: openChild }]
    };
  }
  if (event.type === "form.created" && (event.data.form.sessionID === ctx.sessionID || openChild)) {
    return {
      state: { ...state, asks: new Set(state.asks).add(event.data.form.id) },
      outputs: [{ _tag: "FormAsk", form: event.data.form, child: openChild }]
    };
  }
  const settledID = event.type === "permission.replied" ? event.data.requestID : event.type === "form.replied" || event.type === "form.cancelled" ? event.data.id : void 0;
  if (settledID && state.asks.has(settledID)) {
    const asks = new Set(state.asks);
    asks.delete(settledID);
    return { state: { ...state, asks }, outputs: [{ _tag: "AskSettled", id: settledID }] };
  }
  if (!sessionID || sessionID !== ctx.sessionID && !child) return { state, outputs: [] };
  if (event.type === "session.inbox.enqueued") return { state: shellNoticed(state, event), outputs: [] };
  if (event.type === "session.inbox.delivered" || event.type === "session.inbox.cancelled") {
    const settled = noticeSettled(state, event.data.inboxID);
    const started = sessionID === ctx.sessionID && event.type === "session.inbox.delivered" && (!ctx.start || event.data.inboxID === ctx.start.id);
    return { state: started ? { ...settled, started: true } : settled, outputs: [] };
  }
  if (!child && !state.started) return { state, outputs: [] };
  return child ? childEvent(state, event, ctx, child) : rootEvent(state, event, ctx);
}
function pending(state) {
  return state.openChildren.size > 0 || state.shells.size > 0;
}
function projectChild(ctx, child) {
  return !ctx.childUpdates && ctx.start !== void 0 && child.turnID === ctx.start.id;
}
function failure(state) {
  const error = state.stepError ?? state.executionError;
  if (error?.type === "provider.auth") return new AuthRequiredError();
  if (error && error.type !== "aborted" && error.type !== "provider.content-filter") {
    return new ServiceFailureError({
      safeMessage: error.message || "OpenCode prompt failed",
      service: "session",
      errorName: error.type,
      status: error.status,
      retryAfterMs: error.retryAfterMs
    });
  }
  return void 0;
}
function response(state, sessionID, terminal) {
  const tokens = state.usage?.turn;
  const usage = tokens ? {
    inputTokens: tokens.input,
    outputTokens: tokens.output,
    totalTokens: total(tokens),
    ...tokens.reasoning > 0 ? { thoughtTokens: tokens.reasoning } : {},
    ...tokens.cache.read > 0 ? { cachedReadTokens: tokens.cache.read } : {},
    ...tokens.cache.write > 0 ? { cachedWriteTokens: tokens.cache.write } : {}
  } : void 0;
  const error = (state.stepError ?? state.executionError)?.type;
  const stopReason = resolveStopReason({ terminal, finish: state.finish, error });
  const retry = state.retries.get(sessionID);
  return { stopReason, ...usage ? { usage } : {}, _meta: retry ? { [RetryMeta]: retry } : {} };
}
function abandon(state, ctx) {
  const compaction = state.compactions.get(ctx.sessionID);
  return {
    state: { ...state, tools: /* @__PURE__ */ new Map(), compactions: without(state.compactions, ctx.sessionID) },
    outputs: [
      ...[...state.tools.values()].flatMap(
        (tool) => route(ctx, state.children.get(tool.sessionID), {
          sessionUpdate: "tool_call_update",
          ...errorToolUpdate({
            toolCallId: tool.id,
            toolName: tool.name,
            input: tool.input,
            metadata: tool.metadata,
            content: [],
            error: "Cancelled",
            cwd: ctx.cwd
          })
        })
      ),
      ...compaction ? route(ctx, void 0, abandon$1(compaction, usesStandardUpdates(ctx, false))) : []
    ]
  };
}
function reasoningMessageID(messageID, ordinal) {
  return `${messageID}:reasoning:${ordinal}`;
}
function childCreated(state, event, ctx) {
  const parentID = event.data.parentID;
  if (!parentID) return { state, outputs: [] };
  const parent = parentID === ctx.sessionID ? void 0 : state.children.get(parentID);
  if (!parent && parentID !== ctx.sessionID) return { state, outputs: [] };
  const child = {
    id: event.data.sessionID,
    parentID,
    depth: parent ? parent.depth + 1 : 1,
    title: event.data.title,
    turnID: parent ? parent.turnID : ctx.start?.id
  };
  return {
    state: {
      ...state,
      children: new Map(state.children).set(child.id, child),
      openChildren: new Set(state.openChildren).add(child.id)
    },
    outputs: childStatus(ctx, child, { type: "status", status: "created" })
  };
}
function rootEvent(state, event, ctx) {
  switch (event.type) {
    case "session.step.started":
      return sessionEvent({ ...state, stepError: void 0 }, event, ctx, void 0);
    case "session.step.ended":
      return { state: { ...recordStep(state, event.data.tokens), finish: event.data.finish }, outputs: [] };
    case "session.step.failed": {
      const recorded = event.data.tokens ? recordStep(state, event.data.tokens) : state;
      return { state: { ...recorded, stepError: event.data.error }, outputs: [] };
    }
    case "session.execution.succeeded":
      return { state: { ...state, started: Boolean(ctx.start) }, outputs: [], terminal: "succeeded" };
    case "session.execution.interrupted":
      return { state: { ...state, started: Boolean(ctx.start) }, outputs: [], terminal: "interrupted" };
    case "session.execution.failed":
      return {
        state: { ...state, started: Boolean(ctx.start), executionError: event.data.error },
        outputs: [],
        terminal: "failed"
      };
    default:
      return sessionEvent(state, event, ctx, void 0);
  }
}
function childEvent(state, event, ctx, child) {
  switch (event.type) {
    case "session.execution.started":
      return {
        state: { ...state, openChildren: new Set(state.openChildren).add(child.id) },
        outputs: childStatus(ctx, child, { type: "status", status: "running" })
      };
    case "session.execution.succeeded":
      return childEnded(state, ctx, child, { type: "status", status: "completed" });
    case "session.execution.interrupted":
      return childEnded(state, ctx, child, { type: "status", status: "interrupted" });
    case "session.execution.failed":
      return childEnded(state, ctx, child, { type: "status", status: "failed", error: event.data.error });
    default:
      return sessionEvent(state, event, ctx, child);
  }
}
function sessionEvent(state, event, ctx, child) {
  const sessionID = child?.id ?? ctx.sessionID;
  const send = (update) => route(ctx, child, update);
  switch (event.type) {
    case "session.step.started":
      if (!state.retries.has(sessionID)) return { state, outputs: [] };
      return {
        state: { ...state, retries: without(state.retries, sessionID) },
        outputs: send({ sessionUpdate: "session_info_update", _meta: { [RetryMeta]: null } })
      };
    case "session.retry.scheduled": {
      const retry = {
        attempt: event.data.attempt,
        nextRetryAt: new Date(event.data.at).toISOString(),
        error: event.data.error
      };
      return {
        state: { ...state, retries: new Map(state.retries).set(sessionID, retry) },
        outputs: send({ sessionUpdate: "session_info_update", _meta: { [RetryMeta]: retry } })
      };
    }
    case "session.compaction.started":
    case "session.compaction.ended":
    case "session.compaction.failed": {
      const applied = apply(
        event,
        state.compactions,
        usesStandardUpdates(ctx, child !== void 0)
      );
      return { state: { ...state, compactions: applied.tracked }, outputs: applied.updates.flatMap(send) };
    }
    case "session.compaction.delta": {
      const update = chunk(
        state.compactions.get(sessionID),
        event.data.text,
        usesStandardUpdates(ctx, child !== void 0)
      );
      return { state, outputs: update ? send(update) : [] };
    }
    case "session.text.delta":
      return {
        state,
        outputs: send({
          sessionUpdate: "agent_message_chunk",
          messageId: event.data.assistantMessageID,
          content: { type: "text", text: event.data.delta }
        })
      };
    case "session.reasoning.delta":
      return {
        state,
        outputs: send({
          sessionUpdate: "agent_thought_chunk",
          messageId: reasoningMessageID(event.data.assistantMessageID, event.data.ordinal),
          content: { type: "text", text: event.data.delta }
        })
      };
    case "session.tool.input.started":
      return {
        state: {
          ...state,
          tools: new Map(state.tools).set(
            toolKey(event.data.sessionID, event.data.id),
            newTool(event.data.sessionID, event.data.id, event.data.name)
          )
        },
        outputs: send({
          sessionUpdate: "tool_call",
          ...pendingToolCall({
            toolCallId: event.data.id,
            toolName: event.data.name,
            state: { input: {} },
            cwd: ctx.cwd
          })
        })
      };
    case "session.tool.called": {
      const key = toolKey(event.data.sessionID, event.data.id);
      const tool = {
        ...state.tools.get(key) ?? newTool(event.data.sessionID, event.data.id),
        input: event.data.input
      };
      return {
        state: { ...state, tools: new Map(state.tools).set(key, tool) },
        outputs: send({
          sessionUpdate: "tool_call_update",
          ...runningToolUpdate({
            toolCallId: event.data.id,
            toolName: tool.name,
            state: { input: tool.input },
            cwd: ctx.cwd
          })
        })
      };
    }
    case "session.tool.progress": {
      const key = toolKey(event.data.sessionID, event.data.id);
      const current = state.tools.get(key);
      if (!current) return { state, outputs: [] };
      return {
        state: { ...state, tools: new Map(state.tools).set(key, { ...current, metadata: event.data.metadata }) },
        outputs: send({
          sessionUpdate: "tool_call_update",
          ...runningToolUpdate({
            toolCallId: event.data.id,
            toolName: current.name,
            state: { input: current.input },
            cwd: ctx.cwd
          })
        })
      };
    }
    case "session.tool.success": {
      const key = toolKey(event.data.sessionID, event.data.id);
      const tool = state.tools.get(key) ?? newTool(event.data.sessionID, event.data.id);
      const shellID = event.data.metadata?.status === "running" ? event.data.metadata.shellID : void 0;
      return {
        state: {
          ...state,
          tools: without(state.tools, key),
          // A command that exits at once can queue its notice first; keep the notice it already has.
          ...typeof shellID === "string" && !state.shells.has(shellID) ? { shells: new Map(state.shells).set(shellID, void 0) } : {}
        },
        outputs: send({
          sessionUpdate: "tool_call_update",
          ...completedToolUpdate({
            toolCallId: event.data.id,
            toolName: tool.name,
            input: tool.input,
            metadata: event.data.metadata,
            content: event.data.content,
            cwd: ctx.cwd
          })
        }).map((output) => ({
          ...output,
          diff: { toolName: tool.name, input: tool.input, metadata: event.data.metadata }
        }))
      };
    }
    case "session.tool.failed": {
      const key = toolKey(event.data.sessionID, event.data.id);
      const tool = state.tools.get(key) ?? newTool(event.data.sessionID, event.data.id);
      return {
        state: { ...state, tools: without(state.tools, key) },
        outputs: send({
          sessionUpdate: "tool_call_update",
          ...errorToolUpdate({
            toolCallId: event.data.id,
            toolName: tool.name,
            input: tool.input,
            metadata: event.data.metadata ?? tool.metadata,
            content: event.data.content ?? [],
            error: event.data.error.message,
            cwd: ctx.cwd
          })
        })
      };
    }
    default:
      return { state, outputs: [] };
  }
}
function newTool(sessionID, id, name = "tool") {
  return { sessionID, id, name, input: {}, metadata: {} };
}
function route(ctx, child, update) {
  if (!child) return [{ _tag: "SessionUpdate", update }];
  const projected = project(update, child);
  if (ctx.childUpdates) return childStatus(ctx, child, { type: "update", update: projected });
  return projectChild(ctx, child) ? [{ _tag: "SessionUpdate", update: projected }] : [];
}
function childStatus(ctx, child, event) {
  if (!ctx.childUpdates) return [];
  return [{ _tag: "ChildUpdate", update: update(ctx.sessionID, child, event) }];
}
function childEnded(state, ctx, child, status) {
  const openChildren = new Set(state.openChildren);
  openChildren.delete(child.id);
  return { state: { ...state, openChildren }, outputs: childStatus(ctx, child, status) };
}
function shellNoticed(state, event) {
  const metadata = event.data.item.type === "synthetic" ? event.data.item.payload.metadata : void 0;
  if (typeof metadata?.shellID !== "string" || typeof metadata.jobID !== "string") return state;
  return { ...state, shells: new Map(state.shells).set(metadata.shellID, event.data.inboxID) };
}
function noticeSettled(state, inboxID) {
  const shells = new Map([...state.shells].filter(([, notice]) => notice !== inboxID));
  return shells.size === state.shells.size ? state : { ...state, shells };
}
function recordStep(state, tokens) {
  const turn = state.usage?.turn;
  return {
    ...state,
    usage: {
      turn: turn ? {
        input: turn.input + tokens.input,
        output: turn.output + tokens.output,
        reasoning: turn.reasoning + tokens.reasoning,
        cache: { read: turn.cache.read + tokens.cache.read, write: turn.cache.write + tokens.cache.write }
      } : tokens,
      last: tokens
    }
  };
}
function without(map, key) {
  const next = new Map(map);
  next.delete(key);
  return next;
}
function sessionIDFromEvent(event) {
  if ("sessionID" in event.data && typeof event.data.sessionID === "string") return event.data.sessionID;
  if (event.type === "form.created") return event.data.form.sessionID;
  return void 0;
}
function toolKey(sessionID, id) {
  return `${sessionID}:${id}`;
}
function resolveStopReason(input) {
  if (input.terminal === "interrupted" || input.error === "aborted") return "cancelled";
  if (input.finish === "length") return "max_tokens";
  if (input.finish === "content-filter" || input.error === "provider.content-filter") return "refusal";
  return "end_turn";
}

export { abandon, failure, fold, initial, pending, projectChild, reasoningMessageID, response };
