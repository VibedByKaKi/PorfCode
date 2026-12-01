import { optional } from './schema.mjs';
import { Union, String, Literals, Struct, Boolean } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { omit } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Struct.mjs';

const ReasoningField = Union([
  Literals(["reasoning", "reasoning_content", "reasoning_text"]),
  String
]).annotate({ identifier: "Model.ReasoningField" });
const MaxTokensField = Literals(["max_completion_tokens", "max_tokens"]).annotate({
  identifier: "Model.MaxTokensField"
});
const MediaInput = Literals(["assets", "state", "root"]).annotate({
  identifier: "Model.MediaInput"
});
const CacheFormat = Literals(["anthropic", "alibaba"]).annotate({ identifier: "Model.CacheFormat" });
const Compatibility = Struct({
  /** OpenAI Chat: assistant-message field that carries reasoning. Unset uses the streamed field, else `reasoning_content`. */
  reasoningField: ReasoningField.pipe(optional),
  /** OpenAI Chat: send the reasoning field on every prior assistant message, even when empty. */
  requireReasoning: Boolean.pipe(optional),
  /** OpenAI Chat: body field for the output token limit. Unset detects it from the provider. */
  maxTokensField: MaxTokensField.pipe(optional),
  /** OpenAI Chat: fail a stream that ends without `finish_reason`. Defaults to true. */
  requireFinishReason: Boolean.pipe(optional),
  /** OpenAI Chat: insert an assistant message between a tool result and the next user message. */
  requireAssistantAfterTool: Boolean.pipe(optional),
  /** OpenAI Chat, OpenAI Responses and Mistral: whether the endpoint accepts `prompt_cache_key`. */
  supportsPromptCacheKey: Boolean.pipe(optional),
  /** OpenAI Chat: request usage in the stream with `stream_options.include_usage`. Defaults to true. */
  streamUsage: Boolean.pipe(optional),
  /** Prompt-cache marker syntax the endpoint accepts. Overrides the route default; both send `cache_control`, and `alibaba` skips tool definitions. */
  cacheFormat: CacheFormat.pipe(optional),
  /** Anthropic Messages and Bedrock Converse: supports Anthropic's thinking-prefix mismatch controls. Overrides model-ID detection. */
  supportsThinkingBlockBinding: Boolean.pipe(optional),
  /** Anthropic Messages and OpenAI Responses: supports per-message effort updates. Overrides model-ID detection. */
  supportsEffortUpdates: Boolean.pipe(optional),
  /** Anthropic Messages: accepts system messages mid-conversation. Overrides model-ID detection. */
  supportsSystemUpdates: Boolean.pipe(optional),
  /** System One: where the decision host reads media. Unset keeps the route default. */
  mediaInput: MediaInput.pipe(optional)
}).annotate({ identifier: "Model.Compatibility" });
const ProviderCompatibility = Struct(
  omit(Compatibility.fields, ["supportsThinkingBlockBinding", "supportsEffortUpdates", "supportsSystemUpdates"])
).annotate({ identifier: "Provider.Compatibility" });

export { CacheFormat, Compatibility, MaxTokensField, MediaInput, ProviderCompatibility, ReasoningField };
