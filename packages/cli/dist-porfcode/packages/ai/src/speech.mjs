import { ProgressEvent } from './generation.mjs';
import { AssetSchema } from './media.mjs';
import { tryRequest, MediaModel, composeRoute } from './media-model.mjs';
import './route/media.mjs';
import './schema/ids.mjs';
import { ProviderMetadata, ProviderOptions } from './schema/options.mjs';
import './schema/messages.mjs';
import { MediaUsage } from './schema/events.mjs';
import './schema/errors.mjs';
import { Service } from './ai.mjs';
import { unwrap } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { flatMap, die, succeed } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Struct, optional, tag, Uint8Array, declare, Union, String, Number, Boolean, Class, Array as ArraySchema, toTaggedUnion, decodeUnknownSync } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

class SpeechModel extends MediaModel {
  static fromRoute(route, input) {
    return new SpeechModel({
      id: input.id,
      provider: route.protocol.provider,
      transport: input.transport,
      providerOptions: input.providerOptions,
      route: composeRoute(route, input, collectResponse)
    });
  }
}
const SpeechModelSchema = declare((value) => value instanceof SpeechModel, {
  expected: "Speech.Model"
});
const SpeechVoice = Union([String, Struct({ id: String })]).annotate({
  identifier: "Speech.Voice"
});
const SpeechTimestamp = Struct({
  text: String,
  startSeconds: Number,
  endSeconds: Number
}).annotate({ identifier: "Speech.Timestamp" });
const SpeechRequestSchema = Struct({
  model: SpeechModelSchema,
  text: String,
  voice: optional(SpeechVoice),
  format: optional(String),
  speed: optional(Number),
  language: optional(String),
  instructions: optional(String),
  timestamps: optional(Boolean),
  providerOptions: optional(ProviderOptions)
});
class SpeechResponse extends Class("Speech.Response")({
  /** The complete audio. Headerless PCM carries `info.encoding`, `info.sampleRate`, and `info.channels`. */
  audio: AssetSchema,
  timestamps: optional(ArraySchema(SpeechTimestamp)),
  usage: optional(MediaUsage),
  providerMetadata: optional(ProviderMetadata)
}) {
}
const SpeechAudioDeltaEvent = Struct({
  type: tag("audio-delta"),
  chunk: Uint8Array
}).annotate({ identifier: "Speech.Event.AudioDelta" });
const SpeechTimestampsEvent = Struct({
  type: tag("timestamps"),
  items: ArraySchema(SpeechTimestamp)
}).annotate({ identifier: "Speech.Event.Timestamps" });
const SpeechFinishEvent = Struct({
  type: tag("finish"),
  audio: AssetSchema,
  usage: optional(MediaUsage),
  providerMetadata: optional(ProviderMetadata)
}).annotate({ identifier: "Speech.Event.Finish" });
const speechEventTagged = Union([
  ProgressEvent,
  SpeechAudioDeltaEvent,
  SpeechTimestampsEvent,
  SpeechFinishEvent
]).pipe(toTaggedUnion("type"));
const SpeechEvent = Object.assign(speechEventTagged, {
  is: {
    generationProgress: speechEventTagged.guards["generation-progress"],
    audioDelta: speechEventTagged.guards["audio-delta"],
    timestamps: speechEventTagged.guards.timestamps,
    finish: speechEventTagged.guards.finish
  }
});
const collectResponse = (events) => {
  const finish = events.find(SpeechEvent.is.finish);
  if (finish === void 0) return die(new Error("The speech stream completed without a finish event"));
  const timestamps = events.filter(SpeechEvent.is.timestamps).flatMap((event) => event.items);
  return succeed(
    new SpeechResponse({
      audio: finish.audio,
      timestamps: timestamps.length === 0 ? void 0 : timestamps,
      usage: finish.usage,
      providerMetadata: finish.providerMetadata
    })
  );
};
const request = (input) => ({
  ...input
});
const validate = decodeUnknownSync(SpeechRequestSchema);
const requestEffect = (input) => tryRequest(() => {
  const normalized = request(input);
  validate(normalized);
  return normalized;
});
function generate(input) {
  return requestEffect(input).pipe(flatMap((request2) => Service.use((ai) => ai.speech.generate(request2))));
}
function stream(input) {
  return unwrap(
    requestEffect(input).pipe(flatMap((request2) => Service.useSync((ai) => ai.speech.stream(request2))))
  );
}
const Speech = {
  request,
  generate,
  stream
};

export { Speech, SpeechAudioDeltaEvent, SpeechEvent, SpeechFinishEvent, SpeechModel, SpeechModelSchema, SpeechResponse, SpeechTimestamp, SpeechTimestampsEvent, SpeechVoice, generate, request, stream };
