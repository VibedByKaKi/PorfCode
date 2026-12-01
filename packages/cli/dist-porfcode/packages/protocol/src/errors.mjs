import { ID } from '../../schema/src/skill.mjs';
import { PublicRef } from '../../schema/src/location.mjs';
import { TaggedError, String, optional, Unknown, Literals, Int } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

class LocationNotFoundError extends TaggedError()(
  "LocationNotFoundError",
  { location: PublicRef, message: String },
  { httpApiStatus: 404 }
) {
}
class InvalidRequestError extends TaggedError()(
  "InvalidRequestError",
  {
    message: String,
    kind: optional(String),
    field: optional(String)
  },
  { httpApiStatus: 400 }
) {
}
class RpcError extends TaggedError()(
  "RpcError",
  {
    type: String,
    message: String,
    data: optional(Unknown)
  },
  { httpApiStatus: 400 }
) {
}
class RpcInternalError extends TaggedError()(
  "RpcInternalError",
  {
    type: Literals(["rpc.internal", "rpc.invalid_output"]),
    message: String,
    data: optional(Unknown)
  },
  { httpApiStatus: 500 }
) {
}
class UnauthorizedError extends TaggedError()(
  "UnauthorizedError",
  { message: String },
  { httpApiStatus: 401 }
) {
}
class ConflictError extends TaggedError()(
  "ConflictError",
  {
    message: String,
    resource: optional(String)
  },
  { httpApiStatus: 409 }
) {
}
class SessionBusyError extends TaggedError()(
  "SessionBusyError",
  {
    sessionID: String,
    message: String
  },
  { httpApiStatus: 409 }
) {
}
class ServiceUnavailableError extends TaggedError()(
  "ServiceUnavailableError",
  {
    message: String,
    service: optional(String)
  },
  { httpApiStatus: 503 }
) {
}
class UnknownError extends TaggedError()(
  "UnknownError",
  {
    message: String,
    ref: optional(String)
  },
  { httpApiStatus: 500 }
) {
}
class ProviderNotFoundError extends TaggedError()(
  "ProviderNotFoundError",
  {
    providerID: String,
    message: String
  },
  { httpApiStatus: 404 }
) {
}
class IntegrationNotFoundError extends TaggedError()(
  "IntegrationNotFoundError",
  {
    integrationID: String,
    message: String
  },
  { httpApiStatus: 404 }
) {
}
class IntegrationAttemptNotFoundError extends TaggedError()(
  "IntegrationAttemptNotFoundError",
  {
    integrationID: String,
    attemptID: String,
    message: String
  },
  { httpApiStatus: 404 }
) {
}
class IntegrationMethodNotFoundError extends TaggedError()(
  "IntegrationMethodNotFoundError",
  {
    integrationID: String,
    methodID: String,
    message: String
  },
  { httpApiStatus: 404 }
) {
}
class ProjectNotFoundError extends TaggedError()(
  "ProjectNotFoundError",
  {
    projectID: String,
    message: String
  },
  { httpApiStatus: 404 }
) {
}
class FileNotFoundError extends TaggedError()(
  "FileNotFoundError",
  {
    path: String,
    message: String
  },
  { httpApiStatus: 404 }
) {
}
class PluginNotFoundError extends TaggedError()(
  "PluginNotFoundError",
  {
    pluginID: String,
    message: String
  },
  { httpApiStatus: 404 }
) {
}
class AgentNotFoundError extends TaggedError()(
  "AgentNotFoundError",
  {
    agentID: String,
    message: String
  },
  { httpApiStatus: 404 }
) {
}
class SessionNotFoundError extends TaggedError()(
  "SessionNotFoundError",
  {
    sessionID: String,
    message: String
  },
  { httpApiStatus: 404 }
) {
}
class MessageNotFoundError extends TaggedError()(
  "MessageNotFoundError",
  {
    sessionID: String,
    messageID: String,
    message: String
  },
  { httpApiStatus: 404 }
) {
}
class SkillNotFoundError extends TaggedError()(
  "SkillNotFoundError",
  {
    skill: ID,
    message: String
  },
  { httpApiStatus: 404 }
) {
}
class SkillLoadError extends TaggedError()(
  "SkillLoadError",
  {
    skill: ID,
    message: String
  },
  { httpApiStatus: 502 }
) {
}
class McpServerNotFoundError extends TaggedError()(
  "McpServerNotFoundError",
  {
    server: String,
    message: String
  },
  { httpApiStatus: 404 }
) {
}
class CommandNotFoundError extends TaggedError()(
  "CommandNotFoundError",
  {
    command: String,
    message: String
  },
  { httpApiStatus: 404 }
) {
}
class CommandExecutionError extends TaggedError()(
  "CommandExecutionError",
  {
    command: String,
    message: String
  },
  { httpApiStatus: 500 }
) {
}
class InvalidCursorError extends TaggedError()(
  "InvalidCursorError",
  { message: String },
  { httpApiStatus: 400 }
) {
}
class PermissionNotFoundError extends TaggedError()(
  "PermissionNotFoundError",
  {
    requestID: String,
    message: String
  },
  { httpApiStatus: 404 }
) {
}
class PermissionSavedNotFoundError extends TaggedError()(
  "PermissionSavedNotFoundError",
  {
    id: String,
    message: String
  },
  { httpApiStatus: 404 }
) {
}
class FormNotFoundError extends TaggedError()(
  "FormNotFoundError",
  {
    id: String,
    message: String
  },
  { httpApiStatus: 404 }
) {
}
class FormAlreadySettledError extends TaggedError()(
  "FormAlreadySettledError",
  {
    id: String,
    message: String
  },
  { httpApiStatus: 409 }
) {
}
class FormInvalidAnswerError extends TaggedError()(
  "FormInvalidAnswerError",
  {
    id: String,
    message: String
  },
  { httpApiStatus: 400 }
) {
}
class ForbiddenError extends TaggedError()(
  "ForbiddenError",
  { message: String },
  { httpApiStatus: 403 }
) {
}
class PtyNotFoundError extends TaggedError()(
  "PtyNotFoundError",
  {
    ptyID: String,
    message: String
  },
  { httpApiStatus: 404 }
) {
}
class PtyFeatureUnsupportedError extends TaggedError()(
  "PtyFeatureUnsupportedError",
  {
    feature: String,
    message: String
  },
  { httpApiStatus: 501 }
) {
}
class ShellNotFoundError extends TaggedError()(
  "ShellNotFoundError",
  {
    id: String,
    message: String
  },
  { httpApiStatus: 404 }
) {
}
class ModelNotFoundError extends TaggedError()(
  "ModelNotFoundError",
  {
    providerID: String,
    modelID: String,
    message: String
  },
  { httpApiStatus: 404 }
) {
}
class UnsupportedModelError extends TaggedError()(
  "UnsupportedModelError",
  {
    providerID: String,
    modelID: String,
    capability: String,
    message: String
  },
  { httpApiStatus: 422 }
) {
}
class ProviderRequestError extends TaggedError()(
  "ProviderRequestError",
  {
    providerID: String,
    reason: Literals([
      "authentication",
      "rate_limit",
      "content_filter",
      "invalid_request",
      "overloaded",
      "provider"
    ]),
    message: String,
    status: optional(Int),
    retryAfterMs: optional(Int)
  },
  { httpApiStatus: 502 }
) {
}
class AutomationNotFoundError extends TaggedError()(
  "AutomationNotFoundError",
  {
    automationID: String,
    message: String
  },
  { httpApiStatus: 404 }
) {
}
class VideoNotFoundError extends TaggedError()(
  "VideoNotFoundError",
  {
    videoID: String,
    message: String
  },
  { httpApiStatus: 404 }
) {
}
class BlobNotFoundError extends TaggedError()(
  "BlobNotFoundError",
  {
    blobID: String,
    message: String
  },
  { httpApiStatus: 404 }
) {
}
class ArtifactNotFoundError extends TaggedError()(
  "ArtifactNotFoundError",
  {
    artifactID: String,
    message: String
  },
  { httpApiStatus: 404 }
) {
}
class MachineNotFoundError extends TaggedError()(
  "MachineNotFoundError",
  {
    machine: String,
    message: String
  },
  { httpApiStatus: 404 }
) {
}
class PushDeviceNotFoundError extends TaggedError()(
  "PushDeviceNotFoundError",
  {
    deviceID: String,
    message: String
  },
  { httpApiStatus: 404 }
) {
}

export { AgentNotFoundError, ArtifactNotFoundError, AutomationNotFoundError, BlobNotFoundError, CommandExecutionError, CommandNotFoundError, ConflictError, FileNotFoundError, ForbiddenError, FormAlreadySettledError, FormInvalidAnswerError, FormNotFoundError, IntegrationAttemptNotFoundError, IntegrationMethodNotFoundError, IntegrationNotFoundError, InvalidCursorError, InvalidRequestError, LocationNotFoundError, MachineNotFoundError, McpServerNotFoundError, MessageNotFoundError, ModelNotFoundError, PermissionNotFoundError, PermissionSavedNotFoundError, PluginNotFoundError, ProjectNotFoundError, ProviderNotFoundError, ProviderRequestError, PtyFeatureUnsupportedError, PtyNotFoundError, PushDeviceNotFoundError, RpcError, RpcInternalError, ServiceUnavailableError, SessionBusyError, SessionNotFoundError, ShellNotFoundError, SkillLoadError, SkillNotFoundError, UnauthorizedError, UnknownError, UnsupportedModelError, VideoNotFoundError };
