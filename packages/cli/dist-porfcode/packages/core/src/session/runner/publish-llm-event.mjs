import '../../../../ai/src/decision.mjs';
import '../../../../ai/src/embedding.mjs';
import '../../../../ai/src/image.mjs';
import '../../../../ai/src/route/media.mjs';
import '../../../../ai/src/schema/ids.mjs';
import '../../../../ai/src/schema/options.mjs';
import '../../../../ai/src/schema/messages.mjs';
import '../../../../ai/src/schema/events.mjs';
import '../../../../ai/src/schema/errors.mjs';
import '../../../../ai/src/route/client.mjs';
import '../../../../ai/src/utils/json.mjs';
import '../../../../ai/src/protocols/shared.mjs';
import '../../../../ai/src/speech.mjs';
import '../../../../ai/src/transcription.mjs';
import '../../../../ai/src/video.mjs';
import '../../../../ai/src/ai.mjs';
import '../../../../ai/src/route/executor.mjs';
import '../../../../ai/src/media.mjs';
import '../../../../ai/src/generation.mjs';
import '../../../../ai/src/provider-error.mjs';
import { isRecord } from '../../../../util/src/record.mjs';
import { isReadonlyArrayNonEmpty } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Array.mjs';
import '../../bus.mjs';
import { Step, Tool, Reasoning, Text } from '../../../../schema/src/session-event.mjs';
import '../../../../schema/src/session-message.mjs';
import '../../../../schema/src/session.mjs';
import '../../../../schema/src/session-error.mjs';
import '../../../../schema/src/money.mjs';
import { contentFilterError } from '../to-session-error.mjs';
import { clear, set } from './live-tool-metadata.mjs';
import { stringify } from '../../tool/runtime.mjs';
import { fnUntraced, die, fn, uninterruptible, gen, sleep, ensuring, sync, forkChild, suspend, succeed } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { some } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Iterable.mjs';
import { interrupt } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Fiber.mjs';

const asRecord = (value) => isRecord(value) ? value : { value };
const beginsOutput = (event) => event.type === "text-start" || event.type === "reasoning-start" || event.type === "tool-input-start" || event.type === "tool-input-error" || event.type === "tool-call";
const INPUT_EXCERPT_LIMIT = 2048;
const INPUT_FAILURES = {
  malformed: {
    type: "tool.input-json",
    message: "The tool input could not be parsed as JSON, so the call was not executed. Reissue the call with valid JSON arguments."
  },
  length: {
    type: "tool.input-incomplete",
    message: "The tool call was not executed because the output token limit (stop reason: length) was reached before you could complete the arguments. Break large payloads into smaller tool calls and reissue the call with complete arguments."
  },
  incomplete: {
    type: "tool.input-incomplete",
    message: "Tool call arguments were not completed and were not executed. Reissue the call with complete arguments."
  }
};
const hostedContent = (result) => {
  if (result.type === "content" && isReadonlyArrayNonEmpty(result.value)) return result.value;
  return [{ type: "text", text: stringify(result.value) }];
};
const createLLMEventPublisher = (bus, input) => {
  const deltaBatchInterval = 100;
  const tools = /* @__PURE__ */ new Map();
  const failureSnapshot = (tool, metadata) => {
    if (tool.progress === void 0) return metadata === void 0 ? {} : { metadata };
    if (metadata === void 0) return { metadata: tool.progress };
    return { metadata: { ...tool.progress, ...metadata } };
  };
  const assistantMessageID = input.assistantMessageID;
  let stepStarted = false;
  let providerFailed = false;
  let outputStarted = false;
  let stepFailure;
  let stepSettlement;
  const startAssistant = fnUntraced(function* () {
    if (stepStarted) return assistantMessageID;
    const snapshot = input.pendingSnapshot ? yield* input.pendingSnapshot : void 0;
    if (stepStarted) return assistantMessageID;
    stepStarted = true;
    yield* bus.publish(Step.Started, {
      sessionID: input.sessionID,
      agent: input.agent,
      model: input.model,
      assistantMessageID,
      snapshot,
      started: input.started
    });
    return assistantMessageID;
  });
  const currentAssistantMessageID = () => stepStarted ? succeed(assistantMessageID) : die(new Error("Tool event before assistant step start"));
  const streamed = fnUntraced(function* () {
    yield* bus.publish(Step.Streamed, {
      sessionID: input.sessionID,
      assistantMessageID: yield* startAssistant()
    });
  });
  let firstTokenPublished = false;
  const firstToken = fnUntraced(function* () {
    if (firstTokenPublished) return;
    firstTokenPublished = true;
    yield* bus.publish(Step.FirstToken, {
      sessionID: input.sessionID,
      assistantMessageID: yield* startAssistant()
    });
  });
  const native = (metadata) => metadata?.[input.providerMetadataKey];
  const fragments = (name, ended, delta, single = false) => {
    const chunks = /* @__PURE__ */ new Map();
    let nextOrdinal = 0;
    const start = (id, native2) => suspend(() => {
      if (chunks.has(id)) return die(new Error(`Duplicate ${name} start: ${id}`));
      if (single && chunks.size > 0) return die(new Error(`${name} start before end: ${id}`));
      const ordinal = nextOrdinal++;
      chunks.set(id, { ordinal, values: [], pending: "", native: native2 });
      return succeed(ordinal);
    });
    const publishDelta = fnUntraced(function* (id) {
      if (!delta) return void 0;
      const current = chunks.get(id);
      if (!current) return yield* die(new Error(`${name} delta before start: ${id}`));
      if (!current.pending) return void 0;
      const value = current.pending;
      current.pending = "";
      yield* delta(id, value, current.ordinal);
      return void 0;
    }, uninterruptible);
    const append = fnUntraced(function* (id, value, native2) {
      const current = chunks.get(id);
      if (!current) return yield* die(new Error(`${name} delta before start: ${id}`));
      current.values.push(value);
      if (delta) current.pending += value;
      if (native2 !== void 0) current.native = { ...current.native, ...native2 };
      if (current.pending && !current.timer) {
        current.timer = yield* gen(function* () {
          while (current.pending) {
            yield* sleep(deltaBatchInterval);
            yield* publishDelta(id);
          }
        }).pipe(
          ensuring(
            sync(() => {
              current.timer = void 0;
            })
          ),
          forkChild({ startImmediately: true })
        );
      }
      return current.ordinal;
    });
    const end = fnUntraced(function* (id, native2, value) {
      const current = chunks.get(id);
      if (!current) return yield* die(new Error(`${name} end before start: ${id}`));
      if (current.timer) yield* interrupt(current.timer);
      yield* publishDelta(id);
      yield* ended(
        id,
        value ?? current.values.join(""),
        current.ordinal,
        native2 === void 0 ? current.native : { ...current.native, ...native2 }
      );
      chunks.delete(id);
      return void 0;
    });
    const flush2 = fnUntraced(function* () {
      for (const id of Array.from(chunks.keys())) yield* end(id);
    });
    const publishPending = fnUntraced(function* () {
      for (const [id, current] of Array.from(chunks)) {
        if (current.timer) yield* interrupt(current.timer);
        yield* publishDelta(id);
      }
    });
    return { start, append, end, flush: flush2, publishPending, has: (id) => chunks.has(id) };
  };
  const contentFragments = (name, events) => fragments(
    name,
    (_id, value, ordinal, native2) => gen(function* () {
      yield* bus.publish(events.Ended, {
        sessionID: input.sessionID,
        assistantMessageID: yield* currentAssistantMessageID(),
        ordinal,
        text: value,
        native: native2
      });
    }),
    (_id, value, ordinal) => gen(function* () {
      yield* bus.publish(events.Delta, {
        sessionID: input.sessionID,
        assistantMessageID: yield* currentAssistantMessageID(),
        ordinal,
        delta: value
      });
    }),
    true
  );
  const text = contentFragments("text", Text);
  const reasoning = contentFragments("reasoning", Reasoning);
  const toolInput = fragments(
    "tool input",
    (id, value) => gen(function* () {
      const tool = tools.get(id);
      if (!tool) return yield* die(new Error(`Tool input end before start: ${id}`));
      tool.input = inputExcerpt(value);
      yield* bus.publish(Tool.Input.Ended, {
        sessionID: input.sessionID,
        assistantMessageID,
        id,
        text: value
      });
    })
  );
  const publishPendingDeltas = fnUntraced(function* () {
    yield* text.publishPending();
    yield* reasoning.publishPending();
  });
  const flushFragments = fnUntraced(function* () {
    yield* text.flush();
    yield* reasoning.flush();
    yield* toolInput.flush();
  });
  const startToolInput = fnUntraced(function* (event) {
    if (tools.has(event.id)) return yield* die(new Error(`Duplicate tool input start: ${event.id}`));
    yield* startAssistant();
    const tool = {
      name: event.name,
      called: false,
      settled: false,
      providerExecuted: event.providerExecuted === true
    };
    tools.set(event.id, tool);
    yield* toolInput.start(event.id);
    yield* publishPendingDeltas();
    yield* bus.publish(Tool.Input.Started, {
      sessionID: input.sessionID,
      assistantMessageID,
      id: event.id,
      name: event.name
    });
    return tool;
  });
  const endToolInput = fnUntraced(function* (event, value) {
    const tool = tools.get(event.id);
    if (!tool) return yield* die(new Error(`Tool input end before start: ${event.id}`));
    if (tool.name !== event.name)
      return yield* die(new Error(`Tool input name changed for ${event.id}: ${tool.name} -> ${event.name}`));
    if (!toolInput.has(event.id)) return yield* die(new Error(`Duplicate tool input end: ${event.id}`));
    yield* toolInput.end(event.id, void 0, value);
  });
  const failMalformedToolInput = fnUntraced(function* (event) {
    const tool = tools.get(event.id) ?? (yield* startToolInput(event));
    if (tool.called || tool.settled)
      return yield* die(new Error(`Malformed tool input after call settlement: ${event.id}`));
    if (tool.name !== event.name)
      return yield* die(new Error(`Tool input name changed for ${event.id}: ${tool.name} -> ${event.name}`));
    if (toolInput.has(event.id)) yield* endToolInput(event, event.raw);
    tool.input = inputExcerpt(event.raw);
    tool.malformed = true;
  });
  const failToolInput = (id, tool, reason) => failTool(id, inputFailure(tool.input, stepSettlement?.finish === "length" ? "length" : reason));
  const flush = fn("SessionRunner.flush")(function* () {
    yield* flushFragments();
    for (const [id, tool] of tools) {
      if (!tool.malformed || tool.settled) continue;
      yield* failToolInput(id, tool, "malformed");
    }
  });
  const failTool = fnUntraced(function* (id, error, metadata) {
    const tool = tools.get(id);
    if (!tool || tool.settled) return false;
    tool.settled = true;
    clear(assistantMessageID, id);
    yield* bus.publish(Tool.Failed, {
      sessionID: input.sessionID,
      assistantMessageID,
      id,
      error: tool.name === "subagent" && error.type === "aborted" && typeof tool.progress?.sessionID === "string" ? { ...error, message: `${error.message} (sessionID: ${tool.progress.sessionID})` } : error,
      ...failureSnapshot(tool, metadata),
      executed: tool.providerExecuted
    });
    return true;
  });
  const failTools = fnUntraced(function* (error, mode) {
    let failed = false;
    for (const [id, tool] of tools) {
      if (tool.settled || mode === "hosted" && !tool.providerExecuted || mode === "uncalled" && tool.called)
        continue;
      if (yield* failTool(id, error)) failed = true;
    }
    return failed;
  });
  const failIncompleteTools = fn("SessionRunner.failIncompleteTools")(function* () {
    for (const [id, tool] of tools) {
      if (tool.called || tool.settled) continue;
      yield* failToolInput(id, tool, "incomplete");
    }
  });
  const failAssistant = fnUntraced(function* (error) {
    yield* flush();
    yield* failTools(error, "uncalled");
    yield* startAssistant();
    if (stepFailure === void 0) stepFailure = error;
  });
  const publishStepFailure = fnUntraced(function* (details) {
    if (stepFailure === void 0) return;
    const assistantMessageID2 = yield* startAssistant();
    yield* bus.publish(Step.Failed, {
      sessionID: input.sessionID,
      assistantMessageID: assistantMessageID2,
      error: stepFailure,
      finish: stepSettlement?.finish === "content-filter" ? stepSettlement.finish : void 0,
      rawFinish: stepSettlement?.rawFinish,
      native: stepSettlement?.native,
      ...details
    });
  });
  const failUnsettledTools = fn("SessionRunner.failUnsettledTools")(
    (error, scope = "all") => failTools(error, scope)
  );
  const publish = fnUntraced(function* (event) {
    if (beginsOutput(event)) yield* firstToken();
    switch (event.type) {
      case "text-start":
        outputStarted = true;
        const startedTextOrdinal = yield* text.start(event.id, native(event.providerMetadata));
        yield* publishPendingDeltas();
        yield* bus.publish(Text.Started, {
          sessionID: input.sessionID,
          assistantMessageID: yield* startAssistant(),
          ordinal: startedTextOrdinal
        });
        return;
      case "text-delta":
        yield* text.append(event.id, event.text, native(event.providerMetadata));
        return;
      case "text-end":
        yield* text.end(event.id, native(event.providerMetadata), event.text);
        return;
      case "reasoning-start":
        outputStarted = true;
        const startedReasoningOrdinal = yield* reasoning.start(event.id, native(event.providerMetadata));
        yield* publishPendingDeltas();
        yield* bus.publish(Reasoning.Started, {
          sessionID: input.sessionID,
          assistantMessageID: yield* startAssistant(),
          ordinal: startedReasoningOrdinal,
          native: native(event.providerMetadata)
        });
        return;
      case "reasoning-delta":
        yield* reasoning.append(event.id, event.text, native(event.providerMetadata));
        return;
      case "reasoning-end":
        yield* reasoning.end(event.id, native(event.providerMetadata), event.text);
        return;
      case "tool-input-start":
        outputStarted = true;
        yield* startToolInput(event);
        return;
      case "tool-input-delta": {
        const tool = tools.get(event.id);
        if (!tool) return yield* die(new Error(`Tool input delta before start: ${event.id}`));
        if (tool.name !== event.name)
          return yield* die(new Error(`Tool input name changed for ${event.id}: ${tool.name} -> ${event.name}`));
        if (!toolInput.has(event.id)) return yield* die(new Error(`Tool input delta after end: ${event.id}`));
        yield* toolInput.append(event.id, event.text);
        return;
      }
      case "tool-input-end":
        yield* endToolInput(event);
        return;
      case "tool-input-error":
        outputStarted = true;
        yield* failMalformedToolInput(event);
        return;
      case "tool-call": {
        outputStarted = true;
        const tool = tools.get(event.id) ?? (yield* startToolInput(event));
        if (toolInput.has(event.id)) yield* endToolInput(event);
        if (tool.name !== event.name)
          return yield* die(new Error(`Tool call name changed for ${event.id}: ${tool.name} -> ${event.name}`));
        if (tool.called) return yield* die(new Error(`Duplicate tool call: ${event.id}`));
        tool.called = true;
        tool.providerExecuted = event.providerExecuted === true;
        yield* bus.publish(Tool.Called, {
          sessionID: input.sessionID,
          assistantMessageID,
          id: event.id,
          input: asRecord(event.input),
          executed: tool.providerExecuted,
          native: native(event.providerMetadata)
        });
        return;
      }
      case "tool-result": {
        const tool = tools.get(event.id);
        if (!tool?.called) return yield* die(new Error(`Tool result before call: ${event.id}`));
        if (tool.name !== event.name)
          return yield* die(new Error(`Tool result name changed for ${event.id}: ${tool.name} -> ${event.name}`));
        if (tool.settled) {
          if (event.result.type === "error") return;
          return yield* die(new Error(`Duplicate tool result: ${event.id}`));
        }
        tool.settled = true;
        clear(assistantMessageID, event.id);
        const executed = event.providerExecuted === true || tool.providerExecuted;
        if (event.result.type === "error") {
          yield* bus.publish(Tool.Failed, {
            sessionID: input.sessionID,
            assistantMessageID,
            id: event.id,
            error: { type: "tool.execution", message: stringify(event.result.value) },
            ...failureSnapshot(tool),
            executed,
            native: native(event.providerMetadata)
          });
          return;
        }
        yield* bus.publish(Tool.Success, {
          sessionID: input.sessionID,
          assistantMessageID,
          id: event.id,
          content: hostedContent(event.result),
          executed,
          native: native(event.providerMetadata)
        });
        return;
      }
      case "finish":
        yield* startAssistant();
        yield* flushFragments();
        if (stepSettlement) return yield* die(new Error("Duplicate step finish"));
        stepSettlement = {
          finish: event.reason,
          rawFinish: event.raw,
          native: native(event.providerMetadata),
          usage: event.usage
        };
        if (event.reason === "content-filter") {
          providerFailed = true;
          yield* failAssistant(contentFilterError("Provider blocked the response", event.detail));
          return;
        }
        return;
    }
  }, uninterruptible);
  const progress = fnUntraced(function* (id, update) {
    const tool = tools.get(id);
    if (!tool?.called || tool.settled) return yield* die(new Error(`Tool progress outside running call: ${id}`));
    tool.progress = update;
    set(assistantMessageID, id, update);
    yield* bus.publish(Tool.Progress, {
      sessionID: input.sessionID,
      assistantMessageID,
      id,
      metadata: update
    });
  });
  const toolExecution = fnUntraced(function* (id, name, result) {
    const tool = tools.get(id);
    if (!tool?.called) return yield* die(new Error(`Tool execution before call: ${id}`));
    if (tool.name !== name)
      return yield* die(new Error(`Tool execution name changed for ${id}: ${tool.name} -> ${name}`));
    if (tool.settled) return yield* die(new Error(`Duplicate tool execution: ${id}`));
    tool.settled = true;
    clear(assistantMessageID, id);
    const content = result.content;
    if (!isReadonlyArrayNonEmpty(content)) return yield* die(new Error(`Tool execution has no content: ${id}`));
    yield* bus.publish(Tool.Success, {
      sessionID: input.sessionID,
      assistantMessageID,
      id,
      content,
      ...result.metadata === void 0 ? {} : { metadata: result.metadata },
      executed: tool.providerExecuted
    });
  });
  return {
    publish: (event) => publish(event),
    progress,
    toolExecution,
    flush,
    failAssistant,
    failTool,
    publishStepFailure,
    failUnsettledTools,
    failIncompleteTools,
    hasStarted: () => stepStarted,
    /** Immutable snapshot of everything recorded for this step so far. */
    record: () => ({
      outputStarted,
      providerFailed,
      failure: stepFailure,
      finish: stepSettlement,
      needsContinuation: some(
        tools.values(),
        (tool) => !tool.providerExecuted && (tool.called || tool.settled)
      )
    }),
    startAssistant,
    streamed
  };
};
function inputExcerpt(value) {
  return { text: value.slice(0, INPUT_EXCERPT_LIMIT), length: value.length };
}
function inputFailure(input, reason) {
  const failure = INPUT_FAILURES[reason];
  if (!input?.length) return failure;
  const truncated = input.length > input.text.length ? "\n[truncated]" : "";
  return {
    ...failure,
    message: `${failure.message}

Input excerpt (first ${input.text.length} of ${input.length} characters):
${input.text}${truncated}`
  };
}

export { createLLMEventPublisher };
