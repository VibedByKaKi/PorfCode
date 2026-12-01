import * as ACPError from "./error.mjs";
import '../../../../node_modules/.bun/@agentclientprotocol_sdk@1.6.0_969a6d035afea0f4/node_modules/@agentclientprotocol/sdk/dist/acp.mjs';
import { RequestError } from '../../../../node_modules/.bun/@agentclientprotocol_sdk@1.6.0_969a6d035afea0f4/node_modules/@agentclientprotocol/sdk/dist/jsonrpc.mjs';
import { TaggedError, String, optional, Number, Defect, Literals } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

class SessionNotFoundError extends TaggedError()("ACPSessionNotFoundError", {
  sessionId: String
}) {
}
class SessionDirectoryMismatchError extends TaggedError()(
  "ACPSessionDirectoryMismatchError",
  { sessionId: String, cwd: String, directory: String }
) {
}
class InvalidConfigOptionError extends TaggedError()(
  "ACPInvalidConfigOptionError",
  { configId: String }
) {
}
class InvalidModelError extends TaggedError()("ACPInvalidModelError", {
  modelId: String,
  providerId: optional(String)
}) {
}
class InvalidEffortError extends TaggedError()("ACPInvalidEffortError", {
  effort: String
}) {
}
class InvalidModeError extends TaggedError()("ACPInvalidModeError", {
  mode: String
}) {
}
class InvalidAdditionalDirectoryError extends TaggedError()(
  "ACPInvalidAdditionalDirectoryError",
  { directory: String }
) {
}
class AuthRequiredError extends TaggedError()("ACPAuthRequiredError", {}) {
}
class UnknownAuthMethodError extends TaggedError()("ACPUnknownAuthMethodError", {
  methodId: String
}) {
}
class InvalidRequestError extends TaggedError()("ACPInvalidRequestError", {
  message: String,
  field: optional(String)
}) {
}
class ServiceFailureError extends TaggedError()("ACPServiceFailureError", {
  safeMessage: String,
  service: optional(String),
  errorName: optional(String),
  status: optional(Number),
  retryAfterMs: optional(Number)
}) {
}
class ServerUnavailableError extends TaggedError()(
  "ACPServerUnavailableError",
  {}
) {
}
class CatalogNotReadyError extends TaggedError()("ACPCatalogNotReadyError", {
  reason: Literals(["models", "agents"])
}) {
  get message() {
    return this.reason === "models" ? "No models are available" : "No primary agents are available";
  }
}
class CatalogLoadError extends TaggedError()("ACPCatalogLoadError", {
  cause: Defect()
}) {
}
function toRequestError(error) {
  switch (error._tag) {
    case "ACPSessionNotFoundError":
      return RequestError.invalidParams({ sessionId: error.sessionId }, `session not found: ${error.sessionId}`);
    case "ACPSessionDirectoryMismatchError":
      return RequestError.invalidParams(
        { sessionId: error.sessionId, cwd: error.cwd, directory: error.directory },
        `session ${error.sessionId} does not belong to cwd: ${error.cwd}`
      );
    case "ACPInvalidConfigOptionError":
      return RequestError.invalidParams({ configId: error.configId }, `unknown config option: ${error.configId}`);
    case "ACPInvalidModelError":
      return RequestError.invalidParams(
        { providerId: error.providerId, modelId: error.modelId },
        `model not found: ${error.modelId}`
      );
    case "ACPInvalidEffortError":
      return RequestError.invalidParams({ effort: error.effort }, `effort not found: ${error.effort}`);
    case "ACPInvalidModeError":
      return RequestError.invalidParams({ mode: error.mode }, `mode not found: ${error.mode}`);
    case "ACPInvalidAdditionalDirectoryError":
      return RequestError.invalidParams(
        { additionalDirectory: error.directory },
        `additional directory must be an absolute path without glob characters: ${error.directory}`
      );
    case "ACPAuthRequiredError":
      return RequestError.authRequired({}, "provider authentication required");
    case "ACPUnknownAuthMethodError":
      return RequestError.invalidParams({ methodId: error.methodId }, `unknown auth method: ${error.methodId}`);
    case "ACPInvalidRequestError":
      return RequestError.invalidParams(error.field ? { field: error.field } : {}, error.message);
    case "ACPServiceFailureError":
      return RequestError.internalError(
        {
          ...error.service ? { service: error.service } : {},
          ...error.errorName ? { errorName: error.errorName } : {},
          ...error.status !== void 0 ? { status: error.status } : {},
          ...error.retryAfterMs !== void 0 ? { retryAfterMs: error.retryAfterMs } : {}
        },
        error.safeMessage
      );
    case "ACPServerUnavailableError":
      return RequestError.internalError({ errorName: "ServerUnavailable" }, "OpenCode server is unavailable");
  }
  const exhaustive = error;
  return exhaustive;
}
function fromUnknown(error) {
  const errorName = error instanceof Error ? error.name : void 0;
  return new ServiceFailureError({ safeMessage: "Internal service failure", errorName });
}

export { AuthRequiredError, CatalogLoadError, CatalogNotReadyError, InvalidAdditionalDirectoryError, InvalidConfigOptionError, InvalidEffortError, InvalidModeError, InvalidModelError, InvalidRequestError, ServerUnavailableError, ServiceFailureError, SessionDirectoryMismatchError, SessionNotFoundError, UnknownAuthMethodError, fromUnknown, toRequestError };
