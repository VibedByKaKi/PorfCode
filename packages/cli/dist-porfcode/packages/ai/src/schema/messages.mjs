import { withStatics } from '../../../schema/src/schema.mjs';
import { Content, Freeform as Freeform$1 } from '../../../schema/src/tool.mjs';
import { ProviderMetadata, CacheHint, JsonSchema, ReasoningEffort } from './options.mjs';
import { ProviderID } from './ids.mjs';
import { make as make$1, AssetSchema } from '../media.mjs';
import { Json } from '../utils/json.mjs';
import { toEntry } from '../tool.mjs';
import { Class, optional, Boolean, String as String$1, Literals, decodeUnknownSync, Struct, Literal, Union, toTaggedUnion, annotate, Record, Unknown, Array as ArraySchema, suspend, UndefinedOr, is, NullOr, refine, encodeUnknownOption } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { getOrElse } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

Literals(["system", "user", "assistant", "tool"]);
const systemPartSchema = Struct({
  type: Literal("text"),
  text: String$1,
  cache: optional(CacheHint),
  metadata: optional(Record(String$1, Unknown))
}).annotate({ identifier: "LLM.SystemPart" });
const SystemPart = withStatics(systemPartSchema, {
  make: (text) => ({ type: "text", text })
});
const textPartSchema = Struct({
  type: Literal("text"),
  text: String$1,
  cache: optional(CacheHint),
  providerMetadata: optional(ProviderMetadata)
}).annotate({ identifier: "LLM.Content.Text" });
const TextPart = withStatics(textPartSchema, {
  make: (text) => ({ type: "text", text })
});
const mediaPartSchema = Struct({
  type: Literal("media"),
  media: AssetSchema,
  filename: optional(String$1),
  cache: optional(CacheHint),
  providerMetadata: optional(ProviderMetadata)
}).annotate({ identifier: "LLM.Content.Media" });
const mediaPart = (input) => {
  const { mediaType, ...part } = input;
  return { ...part, media: make$1(input.media, mediaType) };
};
const MediaPart = withStatics(mediaPartSchema, {
  // Typed through `MediaPartInput` so packages that infer types from `MediaPart` can still emit declarations.
  make: (media, options) => mediaPart({ type: "media", media, ...options })
});
const toolResultValueSchema = Union([
  Struct({
    type: Literal("json"),
    value: Unknown
  }),
  Struct({
    type: Literal("text"),
    value: Unknown
  }),
  Struct({
    type: Literal("error"),
    value: Unknown
  }),
  Struct({
    type: Literal("content"),
    value: ArraySchema(Content)
  })
]).annotate({ identifier: "LLM.ToolResult" });
const isToolResultValue = is(toolResultValueSchema);
const ToolResultValue = withStatics(toolResultValueSchema, {
  is: isToolResultValue,
  make: (value, type = "json") => {
    if (isToolResultValue(value)) return value;
    if (type === "content") return { type, value: Array.isArray(value) ? value : [] };
    return { type, value };
  }
});
const ToolOutput = withStatics(
  Struct({
    structured: Unknown,
    content: ArraySchema(Content)
  }).annotate({ identifier: "LLM.ToolOutput" }),
  {
    make: (structured, content2 = []) => ({ structured, content: content2 }),
    fromResultValue: (result) => {
      switch (result.type) {
        case "json":
          return { structured: result.value, content: [] };
        case "text":
          return { structured: {}, content: [{ type: "text", text: toolResultText(result.value) }] };
        case "content":
          return { structured: {}, content: result.value };
        case "error":
          return void 0;
      }
    },
    toResultValue: (output) => {
      if (output.content.length === 0) return { type: "json", value: output.structured };
      if (output.content.length === 1 && output.content[0]?.type === "text")
        return { type: "text", value: output.content[0].text };
      return { type: "content", value: output.content };
    }
  }
);
const encodeJsonOption = encodeUnknownOption(Json);
const toolResultText = (value) => {
  if (typeof value === "string") return value;
  return getOrElse(encodeJsonOption(value), () => String(value));
};
const ToolCallPart = withStatics(
  Struct({
    type: Literal("tool-call"),
    id: String$1,
    name: String$1,
    namespace: optional(String$1),
    input: Unknown,
    providerExecuted: optional(Boolean),
    cache: optional(CacheHint),
    providerMetadata: optional(ProviderMetadata)
  }).annotate({ identifier: "LLM.Content.ToolCall" }),
  {
    make: (input) => ({ type: "tool-call", ...input })
  }
);
const ToolResultPart = withStatics(
  Struct({
    type: Literal("tool-result"),
    id: String$1,
    name: String$1,
    namespace: optional(String$1),
    result: ToolResultValue,
    providerExecuted: optional(Boolean),
    cache: optional(CacheHint),
    providerMetadata: optional(ProviderMetadata)
  }).annotate({ identifier: "LLM.Content.ToolResult" }),
  {
    make: (input) => ({
      type: "tool-result",
      id: input.id,
      name: input.name,
      namespace: input.namespace,
      result: ToolResultValue.make(input.result, input.resultType),
      providerExecuted: input.providerExecuted,
      cache: input.cache,
      providerMetadata: input.providerMetadata
    })
  }
);
const ReasoningPart = Struct({
  type: Literal("reasoning"),
  text: String$1,
  encrypted: optional(String$1),
  cache: optional(CacheHint),
  providerMetadata: optional(ProviderMetadata)
}).annotate({ identifier: "LLM.Content.Reasoning" });
const compactionPartSchema = Struct({
  type: Literal("compaction"),
  provider: ProviderID,
  id: optional(String$1),
  encrypted: optional(String$1),
  /** Null means the provider failed to produce a summary; prior history must be retained. */
  text: optional(NullOr(String$1))
}).pipe(
  refine(
    (part) => part.encrypted !== void 0 !== (part.text !== void 0),
    { message: "Compaction requires either encrypted content or a summary" }
  )
).annotate({ identifier: "LLM.Content.Compaction" });
const CompactionPart = withStatics(compactionPartSchema, {
  make: (input) => decodeUnknownSync(compactionPartSchema)({ type: "compaction", ...input })
});
const EffortPart = Struct({
  type: Literal("effort"),
  effort: optional(ReasoningEffort),
  previous: optional(ReasoningEffort)
}).annotate({ identifier: "LLM.Content.Effort" });
Union([
  TextPart,
  MediaPart,
  ToolCallPart,
  ToolResultPart,
  ReasoningPart,
  CompactionPart,
  EffortPart
]).pipe(toTaggedUnion("type"));
const ToolChanges = Struct({
  add: ArraySchema(suspend(() => ToolEntry)),
  remove: ArraySchema(String$1)
}).annotate({ identifier: "LLM.ToolChanges" });
class SystemMessage extends Class("LLM.SystemMessage")({
  id: optional(String$1),
  role: Literal("system"),
  content: ArraySchema(Union([TextPart, EffortPart]).pipe(toTaggedUnion("type"))),
  tools: optional(ToolChanges)
}) {
}
class UserMessage extends Class("LLM.UserMessage")({
  id: optional(String$1),
  role: Literal("user"),
  content: ArraySchema(Union([TextPart, MediaPart]).pipe(toTaggedUnion("type"))),
  providerMetadata: optional(ProviderMetadata)
}) {
}
class AssistantMessage extends Class("LLM.AssistantMessage")({
  id: optional(String$1),
  role: Literal("assistant"),
  content: ArraySchema(
    Union([TextPart, ReasoningPart, ToolCallPart, ToolResultPart, MediaPart, CompactionPart]).pipe(
      toTaggedUnion("type")
    )
  ),
  providerMetadata: optional(ProviderMetadata)
}) {
}
class ToolMessage extends Class("LLM.ToolMessage")({
  id: optional(String$1),
  role: Literal("tool"),
  content: ArraySchema(ToolResultPart)
}) {
}
const messageSchema = Union([SystemMessage, UserMessage, AssistantMessage, ToolMessage]).pipe(
  toTaggedUnion("role"),
  annotate({ identifier: "LLM.Message" })
);
const isParts = (input) => Array.isArray(input);
const content = (input) => typeof input === "string" ? [TextPart.make(input)] : isParts(input) ? [...input] : [input];
function contentWithMedia(input) {
  return content(input).map((part) => part.type === "media" ? mediaPart(part) : part);
}
function make(input) {
  switch (input.role) {
    case "system": {
      if (input instanceof SystemMessage) return input;
      const { tools, ...rest } = input;
      return new SystemMessage({
        ...rest,
        content: content(input.content),
        ...tools === void 0 ? {} : { tools: toolChanges(tools) }
      });
    }
    case "user":
      return input instanceof UserMessage ? input : new UserMessage({ ...input, content: contentWithMedia(input.content) });
    case "assistant":
      return input instanceof AssistantMessage ? input : new AssistantMessage({ ...input, content: contentWithMedia(input.content) });
    case "tool":
      return input instanceof ToolMessage ? input : new ToolMessage({ ...input, content: isParts(input.content) ? [...input.content] : [input.content] });
  }
  return decodeUnknownSync(messageSchema)(input);
}
const contentOf = (message) => message.content;
const Message = withStatics(messageSchema, {
  /** Concatenated text of a message's text parts. */
  text: (message) => contentOf(message).flatMap((part) => part.type === "text" ? [part.text] : []).join(""),
  /** Concatenated text of an assistant message's reasoning parts. */
  reasoning: (message) => message.content.flatMap((part) => part.type === "reasoning" ? [part.text] : []).join(""),
  /** The tool calls in an assistant message, provider-executed ones included. */
  toolCalls: (message) => message.content.filter((part) => part.type === "tool-call"),
  make,
  user: (input) => make({ role: "user", content: input }),
  assistant: (input) => make({ role: "assistant", content: input }),
  /**
   * Add an operator-authored instruction at this chronological point in the
   * conversation. This is distinct from the initial `LLMRequest.system`
   * prompt. Keep raw retrieved, tool, and web content out of privileged system
   * updates; pass that untrusted content through ordinary user/tool channels.
   */
  system: (input) => make({ role: "system", content: input }),
  effort: (input) => make({ role: "system", content: [{ type: "effort", effort: input.effort, previous: input.previous }] }),
  /**
   * Change the available tools at this point. A route sends the change in place when the model's `tools.updates`
   * allows it, and otherwise folds it into the top-level `tools`. Returns message input that keeps the tool objects,
   * so `ai.loop` can run an executable tool added here.
   */
  tools: (input) => ({ role: "system", content: [], tools: input }),
  tool: (result) => make({ role: "tool", content: ["type" in result ? result : ToolResultPart.make(result)] })
});
const toolChanges = (input) => ({
  add: (input.add ?? []).map(toEntry),
  remove: (input.remove ?? []).map((item) => typeof item === "string" ? item : item.name)
});
const Freeform = Freeform$1;
const toolDefinitionFields = {
  name: String$1,
  description: String$1,
  inputSchema: JsonSchema,
  outputSchema: optional(JsonSchema),
  freeform: optional(Freeform),
  cache: optional(CacheHint),
  native: optional(Record(String$1, Unknown))
};
class ToolDefinition extends Class("LLM.ToolDefinition")({
  type: Literal("tool"),
  ...toolDefinitionFields
}) {
  constructor(input) {
    super({ ...input, type: "tool" });
  }
}
((ToolDefinition2) => {
  ToolDefinition2.make = (input) => input instanceof ToolDefinition2 ? input : new ToolDefinition2(input);
  ToolDefinition2.freeformField = (schema, freeform) => {
    const properties = Object.entries(is(JsonSchema)(schema.properties) ? schema.properties : {});
    if (freeform?.field === void 0 && properties.length !== 1) return void 0;
    const [name, property] = properties.find(([name2]) => (freeform?.field ?? name2) === name2) ?? [];
    if (name === void 0 || !is(JsonSchema)(property) || property.type !== "string") return void 0;
    return Array.isArray(schema.required) && schema.required.includes(name) ? name : void 0;
  };
})(ToolDefinition || (ToolDefinition = {}));
const ToolNamespace = withStatics(
  Struct({
    type: Literal("namespace"),
    name: String$1,
    description: optional(UndefinedOr(String$1)),
    tools: ArraySchema(suspend(() => ToolEntry))
  }).annotate({ identifier: "LLM.ToolNamespace" }),
  {
    make: (input) => ({
      ...input,
      type: "namespace",
      tools: input.tools.map(ToolEntry.make)
    })
  }
);
const ToolEntry = withStatics(
  Union([ToolDefinition, ToolNamespace]).pipe(
    toTaggedUnion("type"),
    annotate({ identifier: "LLM.ToolEntry" })
  ),
  {
    make: (input) => "type" in input && input.type === "namespace" ? ToolNamespace.make(input) : ToolDefinition.make(input)
  }
);
class ToolChoice extends Class("LLM.ToolChoice")({
  type: Literals(["auto", "none", "required", "tool"]),
  name: optional(String$1),
  disableParallelToolUse: optional(Boolean)
}) {
}
((ToolChoice2) => {
  const isMode = (value) => value === "auto" || value === "none" || value === "required";
  ToolChoice2.named = (value) => new ToolChoice2({ type: "tool", name: value });
  ToolChoice2.make = (input) => {
    if (input instanceof ToolChoice2) return input;
    if (input instanceof ToolDefinition) return (0, ToolChoice2.named)(input.name);
    if (typeof input === "string") return isMode(input) ? new ToolChoice2({ type: input }) : (0, ToolChoice2.named)(input);
    return new ToolChoice2(input);
  };
})(ToolChoice || (ToolChoice = {}));

export { AssistantMessage, CompactionPart, EffortPart, Freeform, MediaPart, Message, ReasoningPart, SystemMessage, SystemPart, TextPart, ToolCallPart, ToolChanges, ToolChoice, ToolDefinition, ToolEntry, ToolMessage, ToolNamespace, ToolOutput, ToolResultPart, ToolResultValue, UserMessage };
