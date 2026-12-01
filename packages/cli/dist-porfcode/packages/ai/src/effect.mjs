import { Decision } from './decision.mjs';
export { ChoiceAnswer, ChoiceQuestion, ChoiceValue, DecisionAnswer, DecisionJsonPart, DecisionMediaPart, DecisionModel, DecisionModelCompatibility, DecisionModelSchema, DecisionPart, DecisionQuestion, DecisionResponse, DecisionTextPart, DecisionUsage, ErrorAnswer, ErrorReason, PredicateAnswer, PredicateQuestion, ScoreAnswer, ScoreQuestion } from './decision.mjs';
import { Embedding } from './embedding.mjs';
export { EmbeddingModel, EmbeddingModelSchema, EmbeddingResponse, EmbeddingUsage, EmbeddingValue } from './embedding.mjs';
import { Image } from './image.mjs';
export { ImageAspectRatio, ImageEvent, ImageModel, ImageModelSchema, ImageResponse } from './image.mjs';
import { request, compact, loop, stream, object, text, generate } from './llm.mjs';
import { Speech } from './speech.mjs';
import { Transcription } from './transcription.mjs';
import { Video } from './video.mjs';
export { VideoAspectRatio, VideoDuration, VideoModel, VideoModelSchema, VideoResponse } from './video.mjs';
import './ai.mjs';
import { canCompact } from './route/client.mjs';
export { LLMClient } from './route/client.mjs';
export { ContentBlockID, ModelID, ProviderID, RouteID, ToolCallID } from './schema/ids.mjs';
export { CacheHint, CachePolicyObject, CacheTTL, GENERATION_KEYS, HttpTimeout, JsonSchema, LanguageModel, LanguageModelCompatibility, ProviderMetadata, ProviderOptions, ReasoningEffort, ReasoningEfforts } from './schema/options.mjs';
export { AssistantMessage, CompactionPart, EffortPart, Freeform, MediaPart, Message, ReasoningPart, SystemMessage, SystemPart, TextPart, ToolCallPart, ToolChanges, ToolChoice, ToolDefinition, ToolEntry, ToolMessage, ToolNamespace, ToolOutput, ToolResultPart, ToolResultValue, UserMessage } from './schema/messages.mjs';
export { CompactionCheckpointResponse, CompactionResponse, Finish, FinishDetails, FinishReason, LLMEvent, MediaEvent, MediaUsage, RawEvent, ReasoningDelta, ReasoningEnd, ReasoningStart, StepFinish, StepStart, TextDelta, TextEnd, TextStart, ToolCall, ToolInputDelta, ToolInputEnd, ToolInputError, ToolInputStart, ToolResult, Usage } from './schema/events.mjs';
export { AIError, AIErrorReason, AuthenticationError, ContentPolicyError, HttpContext, HttpRateLimitDetails, InvalidProviderOutputError, InvalidRequestError, ProviderConfigurationError, ProviderInternalError, QuotaExceededError, RateLimitError, TimeoutError, ToolFailure, TransportError, TransportOperation, TransportType, UnknownProviderError, UnsupportedOperationError } from './schema/errors.mjs';
import './route/executor.mjs';
import './media.mjs';
import './route/media.mjs';
export { Generation } from './generation.mjs';
export { isContextOverflow, isContextOverflowFailure, isRetryable } from './provider-error.mjs';
import { collect } from './loop.mjs';

const ai = {
  request: request,
  generate: generate,
  text: text,
  object: object,
  stream: stream,
  loop: loop,
  collect: collect,
  compact: compact,
  canCompact: canCompact,
  image: Image,
  decision: Decision,
  embedding: Embedding,
  video: Video,
  /** Experimental: may change without compatibility guarantees. */
  experimental: {
    speech: Speech,
    transcription: Transcription
  }
};

export { ai };
