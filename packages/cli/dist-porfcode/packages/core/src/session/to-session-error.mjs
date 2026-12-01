import '../../../ai/src/decision.mjs';
import '../../../ai/src/embedding.mjs';
import '../../../ai/src/image.mjs';
import '../../../ai/src/route/media.mjs';
import '../../../ai/src/schema/ids.mjs';
import '../../../ai/src/schema/options.mjs';
import '../../../ai/src/schema/messages.mjs';
import '../../../ai/src/schema/events.mjs';
import { AIError, ToolFailure } from '../../../ai/src/schema/errors.mjs';
import '../../../ai/src/route/client.mjs';
import '../../../ai/src/utils/json.mjs';
import '../../../ai/src/protocols/shared.mjs';
import '../../../ai/src/speech.mjs';
import '../../../ai/src/transcription.mjs';
import '../../../ai/src/video.mjs';
import '../../../ai/src/ai.mjs';
import '../../../ai/src/route/executor.mjs';
import '../../../ai/src/media.mjs';
import '../../../ai/src/generation.mjs';
import '../../../ai/src/provider-error.mjs';
import { Error as Error$1 } from '../../../schema/src/tool.mjs';
import '../../../schema/src/session-error.mjs';
import { AppProcessError } from '../../../util/src/process.mjs';
import { Failed } from '../environment/files.mjs';
import '../environment/environment.mjs';
import { NotAbsolute } from '../environment/path.mjs';
import { NotSent, Unknown, ProcessLost } from '../machine/driver.mjs';
import '../machine/wire.mjs';
import { NotFound } from '../machine/machines.mjs';
import { BlockedError, CorrectedError } from '../permission.mjs';
import { AuthorizationError } from '../integration.mjs';
import { StepFailedError, AgentNotFoundError } from './error.mjs';
import { UnsupportedCompactionError, VariantUnavailableError, UnsupportedPackageError, ModelConfigurationError, ModelInitializationError, UnresolvedProviderVariablesError } from '../model-resolver.mjs';
import { isUnreachable } from '../model-retry.mjs';
import { NotFound as NotFound$1 } from '../workspace.mjs';
import { ModelNotSelectedError, ModelUnavailableError } from './runner/model.mjs';
import { PlatformError } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/PlatformError.mjs';

const tokenSharingMessages = {
  subscription_sharing_user_not_eligible: "ChatGPT token sharing isn't available for this account. Connect with an API key or choose another provider.",
  subscription_sharing_usage_limit_exceeded: "ChatGPT usage limit reached. Check ChatGPT Settings → Usage for details.",
  subscription_sharing_workplace_individual_usage_limit_exceeded: "You've reached the usage limit your ChatGPT workspace admin set for you. Ask them to raise it in the OpenAI Admin Console.",
  subscription_sharing_usage_unavailable: "ChatGPT usage can't be checked right now. Try again later.",
  subscription_sharing_unsupported_capability: "This request uses a feature ChatGPT token sharing doesn't support. Remove the unsupported feature and try again.",
  subscription_sharing_route_not_supported: "ChatGPT token sharing doesn't support this API route. Check the configured endpoint and HTTP method.",
  subscription_sharing_invalid_user: "This ChatGPT connection is no longer valid. Reconnect to ChatGPT.",
  subscription_sharing_user_unavailable: "Your ChatGPT account is temporarily unavailable. Try again later.",
  chatpass_v2_scope_not_authorized: "This ChatGPT connection isn't authorized for this request. Reconnect to ChatGPT or choose another connection.",
  chatpass_v2_invalid_authorization_context: "This ChatGPT connection isn't authorized for this request. Reconnect to ChatGPT or choose another connection."
};
const FREE_USAGE_LIMIT_MESSAGE = "Free usage limit reached. Connect a provider or subscribe to OpenCode Go to keep going, or switch models.";
const BUDGET_LIMIT_MESSAGE = "Workspace usage limit reached. Model use is paused until the limit resets.";
const MODEL_BUDGET_LIMIT_MESSAGE = "You've reached the spend limit for this model. Switch models to keep going.";
function toSessionError(cause) {
  if (cause instanceof AIError) {
    if (cause.reason.body?.includes("subscription_sharing_usage_limit_exceeded"))
      return providerError("provider.chatgpt-limit", cause.reason);
    if (cause.reason.body?.includes("subscription_sharing_workplace_individual_usage_limit_exceeded"))
      return providerError("provider.chatgpt-workspace-limit", cause.reason);
    switch (cause.reason._tag) {
      case "RateLimit":
        return providerError("provider.rate-limit", cause.reason);
      case "Authentication":
        return providerError("provider.auth", cause.reason);
      case "QuotaExceeded":
        if (cause.reason.body?.includes("FreeUsageLimitError"))
          return { ...providerError("provider.free-limit", cause.reason), message: FREE_USAGE_LIMIT_MESSAGE };
        if (cause.reason.body?.includes("BudgetLimitError")) return budgetLimit(cause.reason);
        if (cause.reason.body?.includes("GoUsageLimitError")) return goLimit(cause.reason);
        return providerError("provider.quota", cause.reason);
      case "ContentPolicy":
        return providerError("provider.content-filter", cause.reason);
      case "Transport":
        if (isUnreachable(cause)) return unreachable(cause.reason);
        return providerError("provider.transport", cause.reason);
      case "ProviderInternal":
        return providerError("provider.internal", cause.reason);
      case "InvalidProviderOutput":
        return providerError("provider.invalid-output", cause.reason);
      case "InvalidRequest":
        return providerError("provider.invalid-request", cause.reason);
      case "UnsupportedOperation":
        return providerError("provider.unsupported-operation", cause.reason);
      case "UnknownProvider":
        return providerError("provider.unknown", cause.reason);
      case "Timeout":
        return providerError("provider.timeout", cause.reason);
      default: {
        const exhaustive = cause.reason;
        return exhaustive;
      }
    }
  }
  if (cause instanceof BlockedError) return { type: "permission.rejected", message: cause.message };
  if (cause instanceof CorrectedError) return { type: "permission.rejected", message: cause.feedback };
  if (cause instanceof ToolFailure || cause instanceof Error$1) {
    if (cause.error === void 0) return { type: "tool.execution", message: cause.message };
    const machine = machineMessage(cause.error);
    if (machine !== void 0) return { type: "tool.execution", message: machine };
    const unwrapped = toSessionError(cause.error);
    return unwrapped.message === "" ? { ...unwrapped, type: "tool.execution", message: cause.message } : unwrapped;
  }
  if (cause instanceof StepFailedError) return cause.error;
  if (cause instanceof UnsupportedCompactionError)
    return { type: "provider.unsupported-operation", message: cause.message };
  if (cause instanceof AgentNotFoundError) return { type: "unknown", message: cause.message };
  if (cause instanceof ModelNotSelectedError || cause instanceof ModelUnavailableError || cause instanceof VariantUnavailableError || cause instanceof UnsupportedPackageError || cause instanceof ModelConfigurationError || cause instanceof ModelInitializationError || cause instanceof UnresolvedProviderVariablesError)
    return { type: "provider.no-route", message: cause.message };
  if (cause instanceof AuthorizationError) return { type: "provider.auth", message: cause.message };
  return { type: "unknown", message: cause instanceof Error ? cause.message : String(cause) };
}
function contentFilterError(summary, detail) {
  return { type: "provider.content-filter", message: detail ? `${summary}: ${detail}` : summary };
}
function budgetLimit(reason) {
  if (/"coverage"\s*:\s*"models"/.test(reason.body ?? ""))
    return { ...providerError("provider.model-budget-limit", reason), message: MODEL_BUDGET_LIMIT_MESSAGE };
  return { ...providerError("provider.budget-limit", reason), message: BUDGET_LIMIT_MESSAGE };
}
function goLimit(reason) {
  const name = /"limitName"\s*:\s*"([^"]+)"/.exec(reason.body ?? "")?.[1];
  return {
    ...providerError("provider.go-limit", reason),
    message: `OpenCode Go ${name ? `${name} ` : ""}usage limit reached. Switch to a free model, or turn on Extra Usage on the Go page in OpenCode Console to keep going.`
  };
}
function unreachable(reason) {
  const host = "url" in reason && reason.url !== void 0 ? URL.parse(reason.url)?.hostname : void 0;
  return {
    ...providerError("provider.transport", reason),
    message: `Can't reach ${host || "the provider"}. Check the network connection. (${reason.message})`
  };
}
function providerError(type, reason) {
  const status = reason.http?.status;
  const retryAfterMs = "retryAfterMs" in reason ? reason.retryAfterMs : void 0;
  return {
    type,
    message: Object.entries(tokenSharingMessages).find(([code]) => reason.body?.includes(code))?.[1] ?? reason.message,
    ...status === void 0 ? {} : { status },
    ...reason.body === void 0 ? {} : { response: { body: reason.body } },
    ...retryAfterMs === void 0 ? {} : { retryAfterMs }
  };
}
const machineMessage = (error) => {
  if (error instanceof NotSent || error instanceof Unknown || error instanceof ProcessLost)
    return error.message;
  if (error instanceof NotFound || error instanceof NotFound$1 || error instanceof NotAbsolute)
    return error.message;
  if (error instanceof Failed || error instanceof AppProcessError || error instanceof PlatformError)
    return machineMessage(error.cause);
};

export { contentFilterError, toSessionError };
