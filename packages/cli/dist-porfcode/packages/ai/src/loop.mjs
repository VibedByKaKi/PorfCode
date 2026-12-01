import './schema/ids.mjs';
import './schema/options.mjs';
import { ToolCallPart, Message, AssistantMessage, ToolChoice } from './schema/messages.mjs';
import { ResponseFold, LLMEvent, Usage } from './schema/events.mjs';
import { AIError, InvalidProviderOutputError } from './schema/errors.mjs';
import { suspend, sync, flatMap, fail, succeed } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { runForEach } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';

const pendingCalls = (response, answerTool) => {
  if (response.finish.reason === "length") return [];
  if (answerTool !== void 0 && response.toolCalls.some((call) => call.name === answerTool)) return [];
  return [
    ...response.toolCalls.filter((call) => call.providerExecuted !== true).map((call) => ({ call })),
    ...response.events.filter(LLMEvent.is.toolInputError).map((event) => ({
      call: invalidCall(event),
      error: `Invalid tool arguments: the input is not valid JSON. Received: ${event.raw}`
    }))
  ];
};
const invalidCall = (event) => ToolCallPart.make({ id: event.id, name: event.name, namespace: event.namespace, input: {} });
const withInvalidCalls = (message, calls) => calls.length === 0 ? message : new AssistantMessage({ ...message, content: [...message.content, ...calls] });
const stepMessages = (response, calls, results) => [
  withInvalidCalls(
    response.message,
    calls.flatMap((item) => item.error === void 0 ? [] : [item.call])
  ),
  ...calls.map(
    (item, i) => Message.tool({
      id: item.call.id,
      name: item.call.name,
      namespace: item.call.namespace,
      result: results[i].result,
      providerMetadata: item.call.providerMetadata
    })
  )
];
const nextRequest = (request, response, calls, results, keepForcedChoice) => ({
  ...request,
  toolChoice: !keepForcedChoice && (request.toolChoice?.type === "required" || request.toolChoice?.type === "tool") ? new ToolChoice({ type: "auto", disableParallelToolUse: request.toolChoice.disableParallelToolUse }) : request.toolChoice,
  messages: [...request.messages, ...stepMessages(response, calls, results)]
});
const addUsage = (total, step) => {
  if (total === void 0 || step === void 0) return total ?? step;
  const sum = (key) => total[key] === void 0 && step[key] === void 0 ? void 0 : (total[key] ?? 0) + (step[key] ?? 0);
  return new Usage({
    // Context size describes the latest call, not a running total.
    contextTokens: step.contextTokens ?? total.contextTokens,
    inputTokens: sum("inputTokens"),
    outputTokens: sum("outputTokens"),
    nonCachedInputTokens: sum("nonCachedInputTokens"),
    cacheReadInputTokens: sum("cacheReadInputTokens"),
    cacheWriteInputTokens: sum("cacheWriteInputTokens"),
    reasoningTokens: sum("reasoningTokens"),
    totalTokens: sum("totalTokens"),
    cost: sum("cost")
  });
};
function collect(events) {
  return suspend(() => {
    const steps = [];
    const messages = [];
    let step = ResponseFold.empty();
    let betweenSteps = false;
    let assistant = -1;
    let invalid = [];
    let finish;
    const close = (finish2, usage) => {
      steps.push(ResponseFold.result(step.message, usage ?? step.usage, finish2));
      assistant = messages.push(step.message) - 1;
      invalid = step.events.filter(LLMEvent.is.toolInputError).map(invalidCall);
      step = ResponseFold.empty();
    };
    return runForEach(
      events,
      (event) => sync(() => {
        if (event.type === "finish") {
          if (!betweenSteps) close(ResponseFold.finish(event), event.usage);
          finish = event;
          return;
        }
        if (event.type === "tool-result" && betweenSteps) {
          const call = invalid.find((item) => item.id === event.id);
          const previous = messages[assistant];
          if (call && previous.role === "assistant") messages[assistant] = withInvalidCalls(previous, [call]);
          messages.push(
            Message.tool({
              id: event.id,
              name: event.name,
              namespace: event.namespace,
              result: event.result,
              providerMetadata: event.providerMetadata
            })
          );
          return;
        }
        if (event.type === "step-start") betweenSteps = false;
        step = ResponseFold.reduce(step, event);
        if (event.type !== "step-finish") return;
        close(ResponseFold.finish(event), event.usage);
        betweenSteps = true;
      })
    ).pipe(
      flatMap(() => {
        if (finish === void 0)
          return fail(
            new AIError({
              reason: new InvalidProviderOutputError({
                message: "The stream ended without a finish event.",
                classification: "incomplete-stream"
              })
            })
          );
        const last = steps.length - 1;
        if ("object" in finish && finish.message !== void 0) {
          messages[assistant] = finish.message;
          steps[last] = { ...steps[last], message: finish.message };
        }
        const result = {
          message: steps[last].message,
          steps,
          messages,
          usage: finish.usage,
          finish: ResponseFold.finish(finish),
          ..."object" in finish ? { object: finish.object } : {}
        };
        return succeed(result);
      })
    );
  });
}

export { addUsage, collect, nextRequest, pendingCalls, stepMessages };
