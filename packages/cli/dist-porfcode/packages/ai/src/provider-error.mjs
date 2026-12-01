import './schema/ids.mjs';
import './schema/options.mjs';
import './schema/messages.mjs';
import './schema/events.mjs';
import { AIError, InvalidRequestError, ContentPolicyError, QuotaExceededError, AuthenticationError, RateLimitError, ProviderInternalError, UnknownProviderError } from './schema/errors.mjs';
import { providerCodes, awsErrorType } from './utils/provider-codes.mjs';
import { getOrUndefined } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { decodeUnknownOption, fromJsonString, Union, Struct, NonEmptyArray, decodeTo, String, isPattern } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { forbidden, transform } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/SchemaGetter.mjs';

const patterns = [
  /prompt is too long/i,
  /input is too long for (?:the )?(?:requested|selected) model/i,
  // OpenCode Go
  /too large for the model'?s configured input limit/i,
  // Tencent TokenHub code 400003, which OpenCode Go passes through for Hy models.
  /input tokens exceeds? the model'?s? context limit/i,
  // Cloudflare Workers AI reports this as HTTP 413.
  /exceeded this model context window limit/i,
  /exceeds the context window/i,
  /exceeds (?:the )?(?:model'?s )?maximum context length(?: of [\d,]+ tokens?|\s*\([\d,]+\))/i,
  /input token count.*exceeds the maximum/i,
  // Amazon Nova on Bedrock reports this as a mid-stream validationException.
  /number of input tokens exceeds maximum length/i,
  /tokens in request more than max tokens allowed/i,
  /maximum prompt length is \d+/i,
  /reduce the length of the messages/i,
  // DeepInfra
  /requested input length \d+ exceeds maximum input length/i,
  /maximum context length is \d+ tokens/i,
  /exceeds (?:the )?maximum allowed input length of [\d,]+ tokens?/i,
  // Novita omits the token counts.
  /input(?: \(\d+ tokens\))? is longer than the model'?s context length/i,
  /exceeds the limit of \d+/i,
  /exceeds the available context size/i,
  /greater than the context length/i,
  // Hugging Face Text Generation Inference, e.g. Together
  /`inputs` tokens \+ `max_new_tokens` must be <= \d+/i,
  /context window exceeds limit/i,
  // LiteLLM's ContextWindowExceededError
  /context window exceeded/i,
  /exceeded model token limit/i,
  /context[_ ]length[_ ]exceeded/i,
  /context length is only \d+ tokens/i,
  /input length.*exceeds.*context length/i,
  // Z.ai code 1261 arrives as `Prompt too long`, `Prompt exceeds max length` or `Prompt 超长`.
  /prompt (?:too long|exceeds max length|超长)/i,
  /too large for model with \d+ maximum context length/i,
  /prompt has [\d,]+ tokens?, but the configured context size is [\d,]+ tokens?/i,
  /model_context_window_exceeded/i,
  /range of input length should be/i,
  /too many tokens/i,
  /token limit exceeded/i,
  /request_too_large/i
];
const payloadPatterns = [/request entity too large/i, /payload too large/i, /request too large/i];
const exclusions = [
  /^(throttling error|service unavailable):/i,
  /rate limit/i,
  /too many requests/i,
  // Cohere reports an output limit above the model maximum as "too many tokens"; compaction cannot fix it.
  /max[_ ]tokens must be less than/i,
  // Bedrock phrases throttling as "Too many tokens[, per day], please wait..."; it is a 429 to retry, not overflow.
  /too many tokens(?: per day)?, please wait/i
];
const isContextOverflow = (message) => !exclusions.some((pattern) => pattern.test(message)) && (patterns.some((pattern) => pattern.test(message)) || /^4(?:00|13)\s*(status code)?\s*\(no body\)/i.test(message));
const isPayloadTooLarge = (message) => payloadPatterns.some((pattern) => pattern.test(message));
const isContextOverflowFailure = (failure) => failure instanceof AIError && failure.reason._tag === "InvalidRequest" && failure.reason.classification === "context-overflow";
const isRetryable = (error) => error.isRetryable;
const QUOTA_CODES = /* @__PURE__ */ new Set([
  "insufficient_quota",
  "usage_not_included",
  "billing_error",
  "gousagelimiterror",
  "budgetlimiterror",
  "freeusagelimiterror",
  "creditlimitexceeded"
]);
const AUTH_CODES = /* @__PURE__ */ new Set(["authentication_error", "permission_error", "permission_denied", "api_key_invalid"]);
const SERVER_CODES = /* @__PURE__ */ new Set([
  "api_error",
  "internal_error",
  "internalserverexception",
  "modelstreamerrorexception",
  "overloaded_error",
  "server_error",
  "server_is_overloaded",
  "slow_down",
  "serviceunavailableexception"
]);
const INVALID_REQUEST_CODES = /* @__PURE__ */ new Set([
  "model_not_found",
  "invalid_prompt",
  "invalid_request",
  "invalid_request_error",
  "validationexception"
]);
const CONTENT_POLICY_CODES = /* @__PURE__ */ new Set([
  "content_filter",
  "content_moderation",
  "responsibleaipolicyviolation",
  "content_policy_violation",
  "image_content_policy_violation",
  // OpenAI's cybersecurity safeguard, as an HTTP 400 or a mid-stream error frame.
  "cyber_policy",
  "refusal",
  "datainspectionfailed",
  "moderation_blocked",
  // Gemini Decisions rejects blocked input with these `error.code` strings on a 400.
  "safety",
  "prohibited_content",
  "blocklist",
  "image_safety",
  "content_blocked"
]);
const GATEWAY_CODE_LABEL = /^[^:\n]+: \[([A-Za-z0-9_.-]+)\]/;
const AUTH_TEXT = /incorrect api key provided/i;
const RATE_LIMIT_TEXT = /rate increased too quickly|rate[-_\s]?limit|too[_\s]?many[_\s]?requests/i;
const QUOTA_TEXT = /insufficient[-_\s]?(?:quota|balance)|(?<!token_)quota[-_\s]?exceeded|budget exceeded|usage limit|(?<!rate[-_\s]?)limit exhausted|package has expired|plan does not yet include/i;
const CONTENT_POLICY_TEXT = /violating our usage policy|blocked by content filtering policy|content[-_\s]?policy|rejected (?:as a result of our|by the) safety system|detected potentially unsafe or sensitive content|rejected in accordance with our terms of use/i;
const SERVER_ERROR_TEXT = /\b(?:try again|(?:please |you can )?retry (?:the |this |your )?request|try (?:the |this |your )?request again|(?:currently |temporarily )?at capacity|overloaded|temporarily unavailable|service[-_\s]?unavailable|(?:server|internal)[-_\s]?error|server (?:is )?busy|provider returned (?:an )?error|resource[-_\s]?exhausted|upstream (?:connect|connection|request)|request buffer limit while retrying upstream)\b/i;
const Message = String.check(isPattern(/\S/));
const messageAt = (fields, message) => Struct(fields).pipe(
  decodeTo(String, {
    decode: transform(message),
    encode: forbidden(() => "Provider error messages are decode-only")
  })
);
const decodeMessage = decodeUnknownOption(
  fromJsonString(
    Union([
      messageAt({ error: Struct({ message: Message }) }, (body) => body.error.message),
      messageAt({ error: Message }, (body) => body.error),
      messageAt({ message: Message }, (body) => body.message),
      // AWS services
      messageAt({ Message }, (body) => body.Message),
      // RFC 9457 problem details
      messageAt({ detail: Message }, (body) => body.detail),
      messageAt(
        { errors: NonEmptyArray(Struct({ message: Message })) },
        (body) => body.errors[0].message
      )
    ])
  )
);
const providerErrorMessage = (body) => getOrUndefined(decodeMessage(body));
function classifyProviderFailure(input) {
  const details = { message: input.message, body: input.rawBody, http: input.http, cause: input.cause };
  const body = input.rawBody ?? "";
  const codes = [
    ...providerCodes(input.data),
    ...providerCodes(body),
    ...providerCodes(input.message),
    ...GATEWAY_CODE_LABEL.exec(input.message)?.slice(1) ?? [],
    ...awsErrorType(input.http?.headers["x-amzn-errortype"])
  ].map((code) => code.toLowerCase());
  const text = [input.message, body].filter((value) => value.length > 0).join("\n");
  const clientScoped = input.status === void 0 || input.status >= 400 && input.status < 500;
  if (clientScoped && (codes.includes("context_length_exceeded") || codes.includes("model_context_window_exceeded") || codes.includes("request_too_large") || // 429 bodies are throttles even when their wording matches an overflow phrase, e.g. Cerebras's
  // "too many tokens processed". Text matching stays on for 4xx and mid-stream errors without a status.
  input.status !== 429 && !codes.includes("throttlingexception") && isContextOverflow(text)))
    return new InvalidRequestError({ ...details, classification: "context-overflow" });
  if (input.status === 413 || isPayloadTooLarge(text))
    return new InvalidRequestError({ ...details, classification: "payload-too-large" });
  if (codes.some((code) => CONTENT_POLICY_CODES.has(code)) || clientScoped && CONTENT_POLICY_TEXT.test(input.message))
    return new ContentPolicyError(details);
  if (input.status === 402 || codes.some((code) => QUOTA_CODES.has(code)) || input.status === 429 && QUOTA_TEXT.test(text))
    return new QuotaExceededError({ ...details, retryAfterMs: input.retryAfterMs });
  if (input.status === 401 || input.status === 403 || codes.some((code) => AUTH_CODES.has(code)) || input.status === 400 && AUTH_TEXT.test(text))
    return new AuthenticationError(details);
  if (input.status === 429 || codes.some(
    (code) => code.includes("rate_limit") || code === "too_many_requests" || code === "throttlingexception"
  ) || RATE_LIMIT_TEXT.test(text))
    return new RateLimitError({
      ...details,
      retryAfterMs: input.retryAfterMs,
      rateLimit: input.rateLimit
    });
  if (input.status === 408 || input.status === 409 || input.status !== void 0 && input.status >= 500 || // Server codes and phrasing only decide when no HTTP status contradicts them:
  // gateways such as OpenCode Zen substitute `server_error` for codes they do
  // not forward, so a 4xx with a server code is still a rejected request.
  (input.status === void 0 || input.status < 400) && (!codes.some((code) => INVALID_REQUEST_CODES.has(code)) && SERVER_ERROR_TEXT.test(text) || codes.some((code) => SERVER_CODES.has(code) || code.includes("exhausted") || code.includes("unavailable"))))
    return new ProviderInternalError({
      ...details,
      retryAfterMs: input.retryAfterMs
    });
  if (codes.some((code) => INVALID_REQUEST_CODES.has(code))) return new InvalidRequestError(details);
  if (input.status !== void 0 && input.status >= 400 && input.status < 500) return new InvalidRequestError(details);
  return new UnknownProviderError(details);
}

export { classifyProviderFailure, isContextOverflow, isContextOverflowFailure, isRetryable, providerErrorMessage };
