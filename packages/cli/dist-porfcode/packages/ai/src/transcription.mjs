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
import { flatMap, die, succeed } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { unwrap } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { Struct, String, tag, optional, Number, Array as ArraySchema, declare, Literals, Int, Boolean, Class, Union, toTaggedUnion, decodeUnknownSync } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

class TranscriptionModel extends MediaModel {
  static fromRoute(route, input) {
    return new TranscriptionModel({
      id: input.id,
      provider: route.protocol.provider,
      transport: input.transport,
      providerOptions: input.providerOptions,
      route: composeRoute(route, input, collectResponse)
    });
  }
}
const TranscriptionModelSchema = declare(
  (value) => value instanceof TranscriptionModel,
  { expected: "Transcription.Model" }
);
const TranscriptionTimestamps = Literals(["none", "segment", "word"]);
const TranscriptionRequestSchema = Struct({
  model: TranscriptionModelSchema,
  audio: AssetSchema,
  language: optional(String),
  prompt: optional(String),
  /** Routes that cannot produce the requested granularity fail typed; routes may return more than asked. */
  timestamps: optional(TranscriptionTimestamps),
  diarize: optional(Boolean),
  speakers: optional(Int),
  providerOptions: optional(ProviderOptions)
});
const TranscriptionSegment = Struct({
  text: String,
  startSeconds: Number,
  endSeconds: Number,
  speaker: optional(String)
}).annotate({ identifier: "Transcription.Segment" });
const TranscriptionWord = Struct({
  text: String,
  startSeconds: Number,
  endSeconds: Number,
  speaker: optional(String),
  confidence: optional(Number)
}).annotate({ identifier: "Transcription.Word" });
const transcriptFields = {
  text: String,
  segments: optional(ArraySchema(TranscriptionSegment)),
  words: optional(ArraySchema(TranscriptionWord)),
  /** Provider-native language as detected or echoed (`en`, `english`, `en_us`), lowercased but not normalized. */
  language: optional(String),
  durationSeconds: optional(Number),
  usage: optional(MediaUsage),
  providerMetadata: optional(ProviderMetadata)
};
class TranscriptionResponse extends Class("Transcription.Response")(
  transcriptFields
) {
}
const TranscriptionTextDeltaEvent = Struct({
  type: tag("text-delta"),
  delta: String
}).annotate({ identifier: "Transcription.Event.TextDelta" });
const TranscriptionSegmentEvent = Struct({
  type: tag("segment"),
  segment: TranscriptionSegment
}).annotate({ identifier: "Transcription.Event.Segment" });
const TranscriptionFinishEvent = Struct({
  type: tag("finish"),
  ...transcriptFields
}).annotate({ identifier: "Transcription.Event.Finish" });
const transcriptionEventTagged = Union([
  ProgressEvent,
  TranscriptionTextDeltaEvent,
  TranscriptionSegmentEvent,
  TranscriptionFinishEvent
]).pipe(toTaggedUnion("type"));
const TranscriptionEvent = Object.assign(transcriptionEventTagged, {
  is: {
    generationProgress: transcriptionEventTagged.guards["generation-progress"],
    textDelta: transcriptionEventTagged.guards["text-delta"],
    segment: transcriptionEventTagged.guards.segment,
    finish: transcriptionEventTagged.guards.finish
  }
});
const collectResponse = (events) => {
  const finish = events.find(TranscriptionEvent.is.finish);
  if (finish === void 0) return die(new Error("The transcription stream completed without a finish event"));
  const { type: _type, ...transcript } = finish;
  return succeed(new TranscriptionResponse(transcript));
};
const request = (input) => ({
  ...input
});
const validate = decodeUnknownSync(TranscriptionRequestSchema);
const requestEffect = (input) => tryRequest(() => {
  const normalized = request(input);
  validate(normalized);
  return normalized;
});
function generate(input, options) {
  return requestEffect(input).pipe(
    flatMap((request2) => Service.use((ai) => ai.transcription.generate(request2, options)))
  );
}
function stream(input, options) {
  return unwrap(
    requestEffect(input).pipe(
      flatMap((request2) => Service.useSync((ai) => ai.transcription.stream(request2, options)))
    )
  );
}
function start(input) {
  return requestEffect(input).pipe(flatMap((request2) => Service.use((ai) => ai.transcription.start(request2))));
}
const resume = (model, token) => Service.use((ai) => ai.transcription.resume(model, token));
const Transcription = {
  request,
  generate,
  stream,
  start,
  resume
};

export { Transcription, TranscriptionEvent, TranscriptionFinishEvent, TranscriptionModel, TranscriptionModelSchema, TranscriptionResponse, TranscriptionSegment, TranscriptionSegmentEvent, TranscriptionTextDeltaEvent, TranscriptionTimestamps, TranscriptionWord, generate, request, resume, start, stream };
