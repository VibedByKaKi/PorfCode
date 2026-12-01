import * as LLM from "./llm.mjs";
import { tryRequest } from './media-model.mjs';
import { compactRequest, LLMClient } from './route/client.mjs';
export { canCompact } from './route/client.mjs';
import './schema/ids.mjs';
import { mergeGeneration } from './schema/options.mjs';
import { ToolChoice, Message, SystemPart, AssistantMessage, TextPart } from './schema/messages.mjs';
import { ResponseFold, LLMEvent } from './schema/events.mjs';
import { AIError, InvalidRequestError, withPartial, InvalidProviderOutputError } from './schema/errors.mjs';
import { encodeJson } from './utils/json.mjs';
import { toEntry, tool, isTool, compiled } from './tool.mjs';
import { runTools } from './tool-runtime.mjs';
import { addUsage, pendingCalls, nextRequest } from './loop.mjs';
export { collect } from './loop.mjs';
import { foldTools } from './tool-updates.mjs';
import { flatMap, map, succeed, sync, fail, mapError as mapError$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { unwrap, suspend, tap, filter, mapArray, mapError, concat, empty, fromIterable, fromEffect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';

function generate(input, options) {
  return prepare(input).pipe(
    flatMap(
      ({ request: request2, output }) => LLMClient.generate(request2, options).pipe(
        flatMap(
          (response) => output === void 0 ? succeed(response) : decodeObject(output, response).pipe(
            map((object2) => ({ ...response, message: answerAsText(response.message), object: object2 }))
          )
        )
      )
    )
  );
}
const text = (input, options) => generate(input, options).pipe(map((response) => Message.text(response.message)));
const object = (input, options) => generate(input, options).pipe(map((response) => response.object));
function stream(input, options) {
  return unwrap(
    prepare(input).pipe(
      map(
        ({ request: request2, output }) => stepStream(
          request2,
          void 0,
          options,
          (step) => fromEffect(finishStep(step, step.response.usage, output))
        )
      )
    )
  );
}
function loop(input, options) {
  const { tools, until, ...rest } = input;
  return unwrap(
    prepare({ ...rest, tools }).pipe(
      // Untyped callers may omit `tools`.
      map(
        ({ request: request2, output }) => driveLoop(
          { tools: runnableTools(tools ?? [], input.messages ?? []), until, output, options },
          request2,
          [],
          void 0
        )
      )
    )
  );
}
const runnableTools = (tools, messages) => messages.reduce(
  (current, message) => message.role === "system" && message.tools !== void 0 ? foldTools(
    current,
    message.tools.add ?? [],
    (message.tools.remove ?? []).map((item) => typeof item === "string" ? item : item.name)
  ) : current,
  tools
).filter(isTool);
const stepStream = (request2, index, options, after) => suspend(() => {
  let state = ResponseFold.empty();
  let finish;
  let started = false;
  return LLMClient.stream(request2, options).pipe(
    tap(
      (event) => sync(() => {
        state = ResponseFold.reduce(state, event);
        if (event.type === "finish") finish = event;
      })
    ),
    filter((event) => event.type !== "finish"),
    mapArray((events) => {
      if (index === void 0 || started) return events;
      started = true;
      return [LLMEvent.stepStart({ index }), ...events];
    }),
    mapError((error) => withPartial(error, ResponseFold.partial(state))),
    concat(
      suspend(() => {
        const response = ResponseFold.complete(state);
        if (!response || !finish) return empty;
        const next = after({ response, finish });
        if (index === void 0) return next;
        const stepFinish = LLMEvent.stepFinish({
          ...ResponseFold.finish(finish),
          index,
          usage: finish.usage,
          providerMetadata: finish.providerMetadata
        });
        return concat(
          fromIterable(started ? [stepFinish] : [LLMEvent.stepStart({ index }), stepFinish]),
          next
        );
      })
    )
  );
});
const finishStep = (step, usage, output) => {
  const event = { ...step.finish, usage, message: step.response.message };
  if (output === void 0) return succeed(event);
  return decodeObject(output, stepResult(step.response)).pipe(
    map((object2) => ({ ...event, message: answerAsText(step.response.message), object: object2 }))
  );
};
const driveLoop = (context, request2, steps, usage) => stepStream(request2, steps.length, context.options, (step) => {
  const total = addUsage(usage, step.response.usage);
  const calls = pendingCalls(step.response, context.output && OBJECT_TOOL);
  const done = [...steps, stepResult(step.response)];
  if (calls.length === 0 || context.until?.({ steps: done }))
    return fromEffect(finishStep(step, total, calls.length === 0 ? context.output : void 0));
  return unwrap(
    runTools(context.tools, calls).pipe(
      map(
        (results) => fromIterable(results.flatMap((result) => result.events)).pipe(
          concat(
            driveLoop(
              context,
              nextRequest(request2, step.response, calls, results, context.output !== void 0),
              done,
              total
            )
          )
        )
      )
    )
  );
});
const OBJECT_TOOL = "generate_object";
const prepare = (input) => {
  const { schema, ...rest } = input;
  return tryRequest(() => {
    const description = "Return the structured result by calling this tool.";
    const output = schema === void 0 ? void 0 : tool({ name: OBJECT_TOOL, description, input: schema });
    const tools = rest.tools ?? [];
    const built = request(
      output === void 0 ? rest : {
        ...rest,
        tools: [...tools, output],
        toolChoice: tools.length === 0 ? ToolChoice.named(OBJECT_TOOL) : new ToolChoice({ type: "required" })
      }
    );
    const duplicate = built.tools.find(
      (entry, index) => built.tools.findIndex((other) => other.name === entry.name) !== index
    );
    if (duplicate) throw new Error(`Duplicate tool name: ${duplicate.name}`);
    return { request: built, output };
  });
};
const stepResult = (response) => ResponseFold.result(response.message, response.usage, response.finish);
const answerAsText = (message) => new AssistantMessage({
  ...message,
  content: message.content.map(
    (part) => part.type === "tool-call" && part.name === OBJECT_TOOL ? TextPart.make(encodeJson(part.input)) : part
  )
});
const decodeObject = (output, response) => {
  const call = Message.toolCalls(response.message).find((part) => part.name === OBJECT_TOOL);
  const invalid = (message, cause) => new AIError({ reason: new InvalidProviderOutputError({ message, cause }), partial: response });
  if (response.finish.reason === "length")
    return fail(invalid("output hit the token limit before the forced tool call completed"));
  if (call)
    return compiled(output).decode(call.input).pipe(mapError$1((error) => invalid(`schema decode failed: ${error.message}`, error)));
  return fail(invalid(`model did not call the forced \`${OBJECT_TOOL}\` tool`));
};
const request = (input) => {
  if (input.prompt === void 0 === (input.messages === void 0))
    throw new AIError({
      reason: new InvalidRequestError({ message: "Pass exactly one of `prompt` or `messages`, not both or neither" })
    });
  return {
    model: input.model,
    system: systemParts(input.system),
    messages: input.prompt === void 0 ? (input.messages ?? []).map(Message.make) : [Message.user(input.prompt)],
    tools: input.tools?.map(toEntry) ?? [],
    toolChoice: input.toolChoice ? ToolChoice.make(input.toolChoice) : void 0,
    ...mergeGeneration(input),
    providerOptions: input.providerOptions,
    http: input.http,
    cache: input.cache,
    affinity: input.affinity,
    includeRaw: input.includeRaw
  };
};
const systemParts = (input) => {
  if (input === void 0) return [];
  if (typeof input === "string") return [SystemPart.make(input)];
  return "type" in input ? [input] : [...input];
};
function compact(input, options) {
  return tryRequest(() => request(input)).pipe(
    flatMap((normalized) => compactRequest(normalized, options))
  );
}

export { compact, generate, loop, object, request, stream, text };
