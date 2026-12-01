import '../../../schema/src/agent.mjs';
import '../../../schema/src/artifact.mjs';
import '../../../schema/src/command.mjs';
import '../../../schema/src/config.mjs';
import '../../../schema/src/connection.mjs';
import '../../../schema/src/credential.mjs';
import '../../../schema/src/event.mjs';
import '../../../schema/src/filesystem.mjs';
import '../../../schema/src/form.mjs';
import '../../../schema/src/integration.mjs';
import '../../../schema/src/llm.mjs';
import '../../../schema/src/location.mjs';
import '../../../schema/src/mcp.mjs';
import '../../../schema/src/model.mjs';
import '../../../schema/src/money.mjs';
import '../../../schema/src/permission.mjs';
import '../../../schema/src/permission-saved.mjs';
import '../../../schema/src/project.mjs';
import '../../../schema/src/worktree.mjs';
import '../../../schema/src/provider.mjs';
import '../../../schema/src/reference.mjs';
import '../../../schema/src/websearch.mjs';
import '../../../schema/src/session.mjs';
import '../../../schema/src/vcs.mjs';
import '../../../schema/src/session-inbox.mjs';
import '../../../schema/src/session-error.mjs';
import '../../../schema/src/session-message.mjs';
import '../../../schema/src/session-stats.mjs';
import '../../../schema/src/session-transfer.mjs';
import '../../../schema/src/snapshot.mjs';
import '../../../schema/src/shell.mjs';
import '../../../schema/src/skill.mjs';
import '../../../schema/src/token-usage.mjs';
import '../../../schema/src/pty.mjs';
import '../../../schema/src/persistent-pty.mjs';
import '../../../schema/src/pty-ticket.mjs';
import '../../../schema/src/question.mjs';
import '../../../schema/src/workspace.mjs';
import '../../../schema/src/prompt.mjs';
import '../../../schema/src/prompt-input.mjs';
import { NonNegativeInt } from '../../../schema/src/schema.mjs';
import { Error } from '../../../schema/src/tool.mjs';
import { RouteID, ProviderID } from './ids.mjs';
import { providerCodes, awsErrorType } from '../utils/provider-codes.mjs';
import { TaggedError, Union, toTaggedUnion, String, optional, Literals, Defect, Class, Record, Int, isBetween } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const ProviderFailureClassification = Literals(["context-overflow", "payload-too-large"]);
class HttpContext extends Class("AI.HttpContext")({
  url: String,
  status: Int.check(isBetween({ minimum: 100, maximum: 599 })),
  headers: Record(String, String)
}) {
}
class HttpRateLimitDetails extends Class("AI.HttpRateLimitDetails")({
  retryAfterMs: optional(NonNegativeInt),
  limit: optional(Record(String, String)),
  remaining: optional(Record(String, String)),
  reset: optional(Record(String, String))
}) {
}
const ReasonFields = {
  message: String,
  // Preserve the complete original response or triggering event before decoding narrows it.
  body: optional(String),
  http: optional(HttpContext),
  cause: optional(Defect({ includeStack: true }))
};
class InvalidRequestError extends TaggedError("AI.Error.InvalidRequest")(
  "InvalidRequest",
  {
    ...ReasonFields,
    parameter: optional(String),
    classification: optional(ProviderFailureClassification)
  }
) {
}
class UnsupportedOperationError extends TaggedError(
  "AI.Error.UnsupportedOperation"
)("UnsupportedOperation", {
  ...ReasonFields,
  operation: String,
  provider: optional(ProviderID),
  route: optional(RouteID)
}) {
}
class ProviderConfigurationError extends TaggedError(
  "AI.Error.ProviderConfiguration"
)("ProviderConfiguration", {
  provider: ProviderID,
  message: String
}) {
}
class AuthenticationError extends TaggedError("AI.Error.Authentication")(
  "Authentication",
  ReasonFields
) {
}
class RateLimitError extends TaggedError("AI.Error.RateLimit")("RateLimit", {
  ...ReasonFields,
  retryAfterMs: optional(NonNegativeInt),
  rateLimit: optional(HttpRateLimitDetails)
}) {
}
class QuotaExceededError extends TaggedError("AI.Error.QuotaExceeded")(
  "QuotaExceeded",
  {
    ...ReasonFields,
    retryAfterMs: optional(NonNegativeInt)
  }
) {
}
class ContentPolicyError extends TaggedError("AI.Error.ContentPolicy")(
  "ContentPolicy",
  ReasonFields
) {
}
class ProviderInternalError extends TaggedError("AI.Error.ProviderInternal")(
  "ProviderInternal",
  {
    ...ReasonFields,
    retryAfterMs: optional(NonNegativeInt)
  }
) {
}
const TransportType = Literals(["http", "websocket"]);
const TransportOperation = Literals(["request", "read", "write"]);
class TransportError extends TaggedError("AI.Error.Transport")("Transport", {
  ...ReasonFields,
  transport: TransportType,
  operation: TransportOperation,
  code: optional(String),
  url: optional(String),
  phase: optional(
    Literals(["prepare", "queue", "connect", "send", "receive", "decode", "complete", "fallback", "close"])
  ),
  delivery: optional(Literals(["not-sent", "rejected", "ambiguous", "accepted"])),
  recovery: optional(
    Literals(["retry-connect", "retry-full", "rotate-and-retry-full", "fallback-http", "fail"])
  )
}) {
}
class InvalidProviderOutputError extends TaggedError(
  "AI.Error.InvalidProviderOutput"
)("InvalidProviderOutput", {
  ...ReasonFields,
  classification: optional(Literals(["incomplete-stream"])),
  route: optional(String)
}) {
}
class UnknownProviderError extends TaggedError("AI.Error.UnknownProvider")(
  "UnknownProvider",
  ReasonFields
) {
}
class TimeoutError extends TaggedError("AI.Error.Timeout")("Timeout", {
  ...ReasonFields,
  timeoutMs: optional(NonNegativeInt)
}) {
}
const AIErrorReason = Union([
  InvalidRequestError,
  UnsupportedOperationError,
  AuthenticationError,
  RateLimitError,
  QuotaExceededError,
  ContentPolicyError,
  ProviderInternalError,
  TransportError,
  InvalidProviderOutputError,
  UnknownProviderError,
  TimeoutError
]).pipe(toTaggedUnion("_tag"));
class AIError extends TaggedError()("AI.Error", {
  reason: AIErrorReason
}) {
  cause = this.reason;
  /**
   * The response that arrived before `generate` (including its `schema` decode) or a `loop` step failed; an
   * unfinished one reports `finish.reason: "error"`. Not in the schema, so encoding omits it.
   */
  partial;
  constructor(props) {
    super({ reason: props.reason });
    this.partial = props.partial;
  }
  get message() {
    return this.reason.message;
  }
  /** HTTP status of the failed response, when the failure came from one. */
  get status() {
    return this.reason.http?.status;
  }
  /** The provider's error code from the response body or `x-amzn-errortype`, or the transport's system error code. */
  get code() {
    if (this.reason._tag === "Transport" && this.reason.code !== void 0) return this.reason.code;
    return [
      ...this.reason.body === void 0 ? [] : providerCodes(this.reason.body),
      ...awsErrorType(this.reason.http?.headers["x-amzn-errortype"])
    ][0];
  }
  /** Delay the provider asked for before retrying, from `retry-after` style headers. */
  get retryAfterMs() {
    if (this.reason._tag === "RateLimit") return this.reason.retryAfterMs ?? this.reason.rateLimit?.retryAfterMs;
    if (this.reason._tag === "QuotaExceeded" || this.reason._tag === "ProviderInternal") return this.reason.retryAfterMs;
    return void 0;
  }
  /**
   * The provider's `x-should-retry` answer for a failed response. A successful response's header was sent before the
   * failure happened, such as a connection dropped while the body streams, so it says nothing about it.
   */
  get retryHint() {
    const http = this.reason.http;
    if (http === void 0 || http.status < 400) return void 0;
    const header = http.headers["x-should-retry"];
    if (header === "true") return true;
    if (header === "false") return false;
    return void 0;
  }
  /**
   * Whether a failed call may succeed when sent again: rate limits, provider-side failures, transport failures that did
   * not deliver an accepted write, and unrecognized failures. Callers decide which calls are safe to repeat.
   */
  get isRetryable() {
    if (this.retryHint !== void 0) return this.retryHint;
    switch (this.reason._tag) {
      case "RateLimit":
      case "ProviderInternal":
        return true;
      // A WebSocket acknowledgment marks delivery accepted before model output may exist.
      // Read failures can still recover; the caller chooses retry versus continuation from durable output.
      case "Transport":
        return this.reason.delivery !== "rejected" && (this.reason.delivery !== "accepted" || this.reason.operation === "read");
      case "InvalidProviderOutput":
        return this.reason.classification === "incomplete-stream";
      // Unrecognized failures retry: classification records affirmative
      // deterministic evidence, and transient failures are exactly the ones
      // that arrive in shapes no classifier anticipates.
      case "UnknownProvider":
        return true;
      case "Authentication":
      case "QuotaExceeded":
      case "ContentPolicy":
      case "InvalidRequest":
      case "UnsupportedOperation":
      case "Timeout":
        return false;
      default: {
        const exhaustive = this.reason;
        return exhaustive;
      }
    }
  }
}
const withPartial = (error, partial) => partial === void 0 ? error : new AIError({ reason: error.reason, partial });
class ToolFailure extends Error {
}

export { AIError, AIErrorReason, AuthenticationError, ContentPolicyError, HttpContext, HttpRateLimitDetails, InvalidProviderOutputError, InvalidRequestError, ProviderConfigurationError, ProviderFailureClassification, ProviderInternalError, QuotaExceededError, RateLimitError, TimeoutError, ToolFailure, TransportError, TransportOperation, TransportType, UnknownProviderError, UnsupportedOperationError, withPartial };
