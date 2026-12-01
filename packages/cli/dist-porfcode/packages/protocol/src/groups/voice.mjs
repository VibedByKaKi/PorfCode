import { ServiceUnavailableError, LocationNotFoundError, InvalidRequestError } from '../errors.mjs';
import { make } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiGroup.mjs';
import { get, post } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiEndpoint.mjs';
import { Struct, optional, String, Array as ArraySchema, Record, Unknown, Boolean, Union, Literals, Literal, Number } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { annotations } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/OpenApi.mjs';

const VoiceTransportType = Literals(["webrtc", "websocket"]).annotate({
  identifier: "VoiceTransportType"
});
const VoiceModel = Struct({
  model: String,
  name: String,
  engine: String,
  provider: String,
  transports: ArraySchema(VoiceTransportType),
  available: Boolean
}).annotate({ identifier: "VoiceModel" });
const VoiceWebRTCTransportInput = Struct({
  type: Literal("webrtc"),
  sdp: String,
  dcid: optional(Number)
}).annotate({ identifier: "VoiceWebRTCTransportInput" });
const VoiceWebSocketTransportInput = Struct({
  type: Literal("websocket")
}).annotate({ identifier: "VoiceWebSocketTransportInput" });
const VoiceTransportInput = Union([
  VoiceWebRTCTransportInput,
  VoiceWebSocketTransportInput
]).annotate({ identifier: "VoiceTransportInput" });
const VoiceWebRTCTransport = Struct({
  type: Literal("webrtc"),
  sdp: String
}).annotate({ identifier: "VoiceWebRTCTransport" });
const VoiceWebSocketTransport = Struct({
  type: Literal("websocket"),
  url: String,
  token: String,
  expiresAt: Number
}).annotate({ identifier: "VoiceWebSocketTransport" });
const VoiceTransport = Union([
  VoiceWebRTCTransport,
  VoiceWebSocketTransport
]).annotate({ identifier: "VoiceTransport" });
const VoiceGroup = make("server.voice").add(
  get("voice.models", "/api/experimental/voice/models", {
    success: Struct({
      data: Struct({
        models: ArraySchema(VoiceModel),
        default: optional(String)
      })
    }).annotate({ identifier: "VoiceModelsResponse" }),
    error: [ServiceUnavailableError, LocationNotFoundError]
  }).annotateMerge(
    annotations({
      identifier: "experimental.voice.models",
      summary: "List voice models",
      description: "List supported voice models, their transports, and whether the server has a usable API key for each provider."
    })
  )
).add(
  post("voice.session", "/api/experimental/voice/session", {
    payload: Struct({
      model: String,
      session: optional(Record(String, Unknown)),
      transport: VoiceTransportInput
    }),
    success: Struct({
      data: Struct({
        transport: VoiceTransport
      })
    }).annotate({ identifier: "VoiceSessionResponse" }),
    error: [InvalidRequestError, ServiceUnavailableError, LocationNotFoundError]
  }).annotateMerge(
    annotations({
      identifier: "experimental.voice.session",
      summary: "Create voice session",
      description: "Create a server-brokered voice session using the server's configured provider credentials and return the WebRTC SDP answer or WebSocket ephemeral token."
    })
  )
).annotateMerge(
  annotations({
    title: "voice",
    description: "Experimental server-brokered voice session routes."
  })
);

export { VoiceGroup, VoiceModel, VoiceTransport, VoiceTransportInput, VoiceTransportType, VoiceWebRTCTransport, VoiceWebRTCTransportInput, VoiceWebSocketTransport, VoiceWebSocketTransportInput };
