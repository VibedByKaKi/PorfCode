import * as OpenAIResponses from "./openai-responses.mjs";
import { Route } from '../route/client.mjs';
import { none } from '../route/auth.mjs';
import { path } from '../route/endpoint.mjs';
import { make as make$2 } from '../route/protocol.mjs';
import '../schema/ids.mjs';
import { ReasoningEffort } from '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import '../schema/errors.mjs';
import { validateWith, lenient, matchToolChoice, optionalArray, flattenTools, JsonObject, optionalNull, knownString, invalidRequest, eventError } from './shared.mjs';
import '../route/executor.mjs';
import '../route/transport/websocket.mjs';
import { requestTTL } from '../cache-policy.mjs';
import { resolveEffortUpdates } from '../effort-updates.mjs';
import { addsTools, toolUpdateKinds } from '../tool-updates.mjs';
import { PATH as PATH$1, lowerGeneration, lowerConversation, allowedToolChoice, coreFields, namedTool, lowerTool as lowerTool$1, ToolChoice, Tool, CustomTool, lowerCustomTool, InputItem, onReasoningDelta } from './open-responses.mjs';
import { resolve } from './utils/open-responses-options.mjs';
import { stream, common } from './utils/responses-hosted-tools.mjs';
import { OpenResponsesChannel } from './open-responses-channel.mjs';
import { make as make$1 } from './utils/responses-compaction.mjs';
import { make } from './utils/responses-checkpoint.mjs';
import { openAIRequestTTL } from './utils/cache.mjs';
import { tools } from './openai-freeform.mjs';
import { set } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/Headers.mjs';
import { is, Struct, Literal, decodeUnknownEffect, UndefinedOr, decodeUnknownSync, Array as ArraySchema, optional, Int, isGreaterThan, Literals, String, Union, StructWithRest, tag, makeFilter, isGreaterThanOrEqualTo, isBetween } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, fnUntraced, forEach, fromResult, mapError, succeed } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { isRecord } from '../utils/record.mjs';
import { decode } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/encoding/Base64.mjs';

const ADAPTER = "openai-responses";
const NAME = "OpenAI Responses";
const WEBSOCKET_PROTOCOL_HEADER = "responses_websockets=2026-02-06";
const WEBSOCKET_ROTATE_AFTER_MS = 55 * 60 * 1e3;
const DEFAULT_BASE_URL = "https://api.openai.com/v1";
const PATH = PATH$1;
const ContextManagement = ArraySchema(
  Struct({
    type: Literal("compaction"),
    compactThreshold: optional(Int.check(isGreaterThan(0)))
  })
);
const ReasoningMode = knownString();
const ReasoningContext = knownString();
const ReasoningOptions = Struct({
  reasoningMode: lenient(ReasoningMode),
  reasoningContext: lenient(ReasoningContext)
});
const OpenAIResponsesImageGenerationTool = Struct({
  type: tag("image_generation"),
  action: optional(Literals(["auto", "generate", "edit"])),
  background: optional(Literals(["auto", "opaque", "transparent"])),
  input_fidelity: optional(Literals(["low", "high"])),
  output_compression: optional(Int.check(isBetween({ minimum: 0, maximum: 100 }))),
  output_format: optional(Literals(["png", "jpeg", "webp"])),
  partial_images: optional(Int.check(isGreaterThanOrEqualTo(0))),
  quality: optional(Literals(["auto", "low", "medium", "high"])),
  size: optional(
    String.check(
      makeFilter((value) => {
        if (value === "auto") return void 0;
        const match = /^(\d+)x(\d+)$/.exec(value);
        if (!match) return "image size must be `auto` or `{width}x{height}`";
        return Number(match[1]) > 0 && Number(match[2]) > 0 ? void 0 : "image dimensions must be positive integers";
      })
    )
  )
});
const OpenAIResponsesHostedToolItem = Union([
  StructWithRest(
    Struct({
      type: tag("computer_call"),
      id: String,
      status: optional(String),
      call_id: optional(String),
      action: optionalNull(JsonObject),
      pending_safety_checks: optional(ArraySchema(JsonObject))
    }),
    [JsonObject]
  ),
  StructWithRest(
    Struct({
      type: tag("web_search_preview_call"),
      id: String,
      status: optional(String),
      action: optionalNull(JsonObject)
    }),
    [JsonObject]
  ),
  StructWithRest(
    Struct({
      type: tag("image_generation_call"),
      id: String,
      status: optional(String),
      result: optionalNull(String),
      output_format: optional(Literals(["png", "jpeg", "webp"])),
      revised_prompt: optionalNull(String)
    }),
    [JsonObject]
  )
]);
const OpenAIResponsesNamespace = Struct({
  type: tag("namespace"),
  name: String,
  description: String,
  tools: ArraySchema(Tool)
});
const OpenAIResponsesTools = Union([
  Tool,
  CustomTool,
  OpenAIResponsesNamespace,
  OpenAIResponsesImageGenerationTool
]);
const OpenAIResponsesToolChoice = Union([
  ToolChoice,
  Struct({ type: tag("image_generation") })
]);
const OpenAIResponsesCoreFields = {
  ...coreFields,
  prompt_cache_retention: optional(String),
  prompt_cache_options: optional(Struct({ ttl: optional(String) })),
  tools: optionalArray(OpenAIResponsesTools),
  tool_choice: optional(OpenAIResponsesToolChoice),
  reasoning: optional(
    Struct({
      effort: optional(ReasoningEffort),
      summary: optional(Literals(["auto", "concise", "detailed"])),
      mode: optional(ReasoningMode),
      context: optional(ReasoningContext)
    })
  ),
  context_management: optional(
    ArraySchema(
      Struct({
        type: Literal("compaction"),
        compact_threshold: optional(Int.check(isGreaterThan(0)))
      })
    )
  )
};
const OpenAIResponsesBody = Struct({
  ...OpenAIResponsesCoreFields,
  stream: Literal(true)
});
const CompactionTrigger = Struct({ type: Literal("compaction_trigger") });
const CheckpointBody = Struct({
  ...OpenAIResponsesBody.fields,
  input: ArraySchema(Union([InputItem, CompactionTrigger]))
});
const adapter = {
  id: ADAPTER,
  name: NAME,
  restoreHostedToolItem: (item) => is(OpenAIResponsesHostedToolItem)(item) ? item : void 0
};
const supportsEffortUpdates = (request) => {
  if (request.providerOptions?.contextManagement !== void 0) return false;
  if (request.providerOptions?.reasoningMode === "pro") return false;
  if (is(Struct({ mode: Literal("pro") }))(request.http?.body?.reasoning)) return false;
  const override = request.model.capabilities?.reasoning?.updates;
  if (override !== void 0) return override;
  const match = /(?:^|\/)gpt-(\d+)(?:\.\d+)?(?:-|$)/i.exec(request.model.id);
  return match !== null && Number(match[1]) >= 6;
};
const toolUpdates = {
  kinds: ["add", "remove", "replace"],
  placeable: (request) => declaresInPlace(request),
  declarable: (tool) => !isHostedTool(tool)
};
const isHostedTool = (tool) => tool.type === "tool" && tool.native !== void 0;
const declaresInPlace = (request) => request.providerOptions?.contextManagement === void 0 && toolUpdateKinds(request).includes("add");
const nativeImageToolInput = (tool) => {
  const native = tool.native?.openai;
  return isRecord(native) && native.type === "image_generation" ? native : void 0;
};
const nativeImageTool = (tool) => {
  const native = nativeImageToolInput(tool);
  return is(OpenAIResponsesImageGenerationTool)(native) ? native : void 0;
};
const lowerTool = fnUntraced(function* (tool, custom) {
  const native = nativeImageToolInput(tool);
  if (native !== void 0) {
    if (is(OpenAIResponsesImageGenerationTool)(native)) return native;
    return yield* invalidRequest("OpenAI Responses image generation tool options are invalid");
  }
  const definition = custom.get(tool.name);
  if (definition) return lowerCustomTool(tool, definition);
  return yield* lowerTool$1(NAME, tool);
});
const lowerToolEntry = fnUntraced(function* (tool, custom) {
  if (tool.type === "tool") return yield* lowerTool(tool, custom);
  return {
    type: "namespace",
    name: tool.name,
    description: tool.description ?? `Tools in the ${tool.name} namespace.`,
    tools: yield* forEach(
      flattenTools(tool.tools),
      (leaf) => lowerTool$1(NAME, leaf)
    )
  };
});
const toolChangeLowering = (declaredInPlace, custom) => {
  let declared = declaredInPlace;
  const unavailable = /* @__PURE__ */ new Set();
  return fnUntraced(function* (changes) {
    changes.add.forEach((tool) => unavailable.delete(tool.name));
    const hint = declared && changes.add.length > 0 ? [developer(incrementalNotice([...unavailable]))] : [];
    const additions = changes.add.length === 0 ? [] : [
      {
        type: "additional_tools",
        role: "developer",
        tools: yield* forEach(changes.add, (tool) => lowerToolEntry(tool, custom))
      }
    ];
    declared = declared || changes.add.length > 0;
    changes.remove.forEach((name) => unavailable.add(name));
    return [...hint, ...additions, ...changes.remove.length === 0 ? [] : [developer(removalNotice(changes.remove))]];
  });
};
const developer = (content) => ({ type: "message", role: "developer", content });
const incrementalNotice = (unavailable) => [
  "Tool update: the tools below are added to the ones you already have. Earlier tools stay available unless marked unavailable, and a tool declared again replaces its earlier definition.",
  ...unavailable.length === 0 ? [] : [`Still unavailable: ${unavailable.join(", ")}.`]
].join("\n");
const removalNotice = (names) => `These tools are no longer available. Do not call them: ${names.join(", ")}.`;
const lowerToolLayout = fnUntraced(function* (request, custom) {
  const lower = (tools) => forEach(tools, (tool) => lowerToolEntry(tool, custom));
  const declared = declaresInPlace(request) ? request.tools.filter((tool) => !isHostedTool(tool)) : [];
  const top = declared.length === 0 ? request.tools : request.tools.filter(isHostedTool);
  return {
    head: declared.length === 0 ? [] : [{ type: "additional_tools", role: "developer", tools: yield* lower(declared) }],
    tools: top.length === 0 ? void 0 : yield* lower(top)
  };
});
const lowerToolChoice = (toolChoice, tools, custom) => matchToolChoice(NAME, toolChoice, {
  auto: () => "auto",
  none: () => "none",
  required: () => "required",
  tool: (name) => tools.some((tool) => tool.type === "tool" && tool.name === name && nativeImageTool(tool) !== void 0) ? { type: "image_generation" } : namedTool(name, custom)
});
const fromRequest = fn("OpenAIResponses.fromRequest")(function* (request) {
  const management = yield* validateWith(
    decodeUnknownEffect(UndefinedOr(ContextManagement))
  )(request.providerOptions?.contextManagement);
  const options = resolve(request);
  const reasoning = decodeUnknownSync(ReasoningOptions)(request.providerOptions ?? {});
  const updates = resolveEffortUpdates(request, options.reasoningEffort);
  const generation = lowerGeneration(request, { ...options, reasoningEffort: updates.effort });
  const custom = tools(request);
  const layout = yield* lowerToolLayout(request, custom);
  const conversation = yield* lowerConversation(updates.request, {
    ...adapter,
    lowerToolChanges: toolChangeLowering(layout.head.length > 0, custom)
  });
  return {
    model: conversation.model,
    input: [...layout.head, ...conversation.input],
    ...generation,
    ...openAIRequestTTL(requestTTL(request)),
    ...generation.reasoning || reasoning.reasoningMode || reasoning.reasoningContext ? {
      reasoning: {
        ...generation.reasoning,
        mode: reasoning.reasoningMode,
        context: reasoning.reasoningContext
      }
    } : {},
    context_management: management?.map((edit) => ({ type: edit.type, compact_threshold: edit.compactThreshold })),
    tools: layout.tools,
    tool_choice: request.tools.length === 0 && !addsTools(request) ? void 0 : allowedToolChoice(options, custom) ?? (request.toolChoice ? yield* lowerToolChoice(request.toolChoice, request.tools, custom) : void 0)
  };
});
const checkpointBody = {
  schema: CheckpointBody,
  from: fn("OpenAIResponses.checkpointBody")(function* (request) {
    const overlay = request.http?.body;
    if (overlay?.input !== void 0 || overlay?.previous_response_id !== void 0 || overlay?.conversation !== void 0)
      return yield* invalidRequest(
        "Trigger compaction requires complete canonical history, not an input or continuation override"
      );
    if (overlay?.stream !== void 0 && overlay.stream !== true)
      return yield* invalidRequest("Trigger compaction requires a streamed response");
    const native = yield* fromRequest(request);
    return {
      ...native,
      input: [...native.input, { type: "compaction_trigger" }]
    };
  })
};
const hostedToolResult = fnUntraced(function* (item) {
  const isError = item.error !== void 0 && item.error !== null;
  if (item.type === "image_generation_call" && item.result) {
    yield* fromResult(decode(item.result)).pipe(
      mapError(
        (cause) => eventError(ADAPTER, "OpenAI Responses returned invalid image base64", void 0, cause)
      )
    );
    const format = item.output_format ?? "png";
    return {
      type: "content",
      value: [
        {
          type: "file",
          uri: `data:image/${format};base64,${item.result}`,
          mime: `image/${format}`
        }
      ]
    };
  }
  return isError ? { type: "error", value: item.error } : { type: "json", value: item };
});
const HOSTED_TOOLS = {
  ...common,
  web_search_preview_call: { name: "web_search_preview", input: (item) => item.action ?? {} },
  computer_call: { name: "computer_use", input: (item) => item.action ?? {} },
  image_generation_call: { name: "image_generation", input: () => ({}), result: hostedToolResult }
};
const protocol = make$2({
  id: ADAPTER,
  body: {
    schema: OpenAIResponsesBody,
    from: fromRequest
  },
  stream: stream(adapter, HOSTED_TOOLS, (state, event) => {
    if (event.type !== "response.reasoning_text.delta") return void 0;
    return event.item_id !== void 0 ? succeed(onReasoningDelta(state, event, event.item_id)) : eventError(ADAPTER, `${event.type} is missing item_id`);
  }),
  supportsEffortUpdates,
  toolUpdates,
  namespaces: true
});
const endpoint = path(PATH, { baseURL: DEFAULT_BASE_URL });
const auth = none;
const channelTransport = OpenResponsesChannel.transport;
const transport = channelTransport({
  id: ADAPTER,
  name: NAME,
  rotateAfterMs: WEBSOCKET_ROTATE_AFTER_MS,
  headers: (headers) => set(headers, "openai-beta", headers["openai-beta"] ?? WEBSOCKET_PROTOCOL_HEADER)
});
const route = Route.make({
  compact: {
    endpoint: make$1(adapter, (request) => {
      const custom = tools(request);
      return forEach(request.tools, (tool) => lowerToolEntry(tool, custom));
    }),
    trigger: make(checkpointBody)
  },
  id: ADAPTER,
  provider: "openai",
  providerMetadataKey: "openai",
  protocol,
  endpoint,
  auth,
  transport,
  options: { providerOptions: { store: false, include: ["reasoning.encrypted_content"] } }
});

export { CompactionTrigger, ContextManagement, DEFAULT_BASE_URL, PATH, ReasoningContext, ReasoningMode, channelTransport, protocol, route, transport };
