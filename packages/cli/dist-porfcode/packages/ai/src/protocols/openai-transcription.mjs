import { classifyProviderFailure } from '../provider-error.mjs';
import { sse, document } from '../route/framing.mjs';
import { stream, multipart, identity } from '../route/media-protocol.mjs';
import '../route/media.mjs';
import '../schema/ids.mjs';
import { mergeJsonRecords } from '../schema/options.mjs';
import '../schema/messages.mjs';
import { tokenUsage } from '../schema/events.mjs';
import { AIError } from '../schema/errors.mjs';
import { TranscriptionModel, TranscriptionFinishEvent, TranscriptionTextDeltaEvent, TranscriptionSegmentEvent } from '../transcription.mjs';
import { mediaTypeExtension } from '../utils/media-type.mjs';
import { invalidRequest } from './shared.mjs';
import { inlineBytes, blob, appendFields } from './utils/media-input.mjs';
import { map } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { fail, succeed, map as map$1, fn, fnUntraced, void as void_ } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Struct, String, Union, Literal, optional, Array as ArraySchema, Number, makeFilter, decodeTo } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { forbidden, transform } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/SchemaGetter.mjs';

const route = identity({ id: "openai-transcription", name: "OpenAI Transcription", provider: "openai" });
const DEFAULT_BASE_URL = "https://api.openai.com/v1";
const PATH = "/audio/transcriptions";
const Segment = Struct({
  text: String,
  start: Number,
  end: Number,
  speaker: optional(String)
});
const Usage = Union([
  Struct({
    type: Literal("tokens"),
    input_tokens: optional(Number),
    output_tokens: optional(Number),
    total_tokens: optional(Number),
    input_token_details: optional(
      Struct({ audio_tokens: optional(Number), text_tokens: optional(Number) })
    )
  }),
  Struct({ type: Literal("duration"), seconds: Number })
]);
const transcriptFields = {
  text: String,
  language: optional(String),
  languages: optional(ArraySchema(Struct({ code: String }))),
  duration: optional(Number),
  segments: optional(ArraySchema(Segment)),
  words: optional(
    ArraySchema(Struct({ word: String, start: Number, end: Number }))
  ),
  usage: optional(Usage)
};
const EVENT_TYPES = /* @__PURE__ */ new Set(["transcript.text.delta", "transcript.text.segment", "transcript.text.done", "error"]);
const UnknownEvent = Struct({
  type: String.check(makeFilter((type) => !EVENT_TYPES.has(type)))
}).pipe(
  decodeTo(Struct({ type: Literal("unknown"), rawType: String }), {
    decode: transform((event) => ({ type: "unknown", rawType: event.type })),
    encode: forbidden(() => "Unknown OpenAI Transcription stream events are decode-only")
  })
);
const Event = Union([
  Struct({ type: Literal("transcript.text.delta"), delta: String }),
  Struct({ type: Literal("transcript.text.segment"), ...Segment.fields }),
  Struct({ type: Literal("transcript.text.done"), ...transcriptFields }),
  Struct({
    type: Literal("error"),
    message: optional(String),
    error: optional(Struct({ message: optional(String) }))
  }),
  UnknownEvent
]);
const Transcript = Struct(transcriptFields);
const decodeEvent = route.decodeFrame(Event);
const decodeTranscript = route.decodeFrame(Transcript);
const TRANSCRIBE = { stream: true, timestamps: [], diarize: false, languageField: "language" };
const capabilities = (model2) => {
  if (model2.startsWith("whisper")) return { ...TRANSCRIBE, stream: false, timestamps: ["segment", "word"] };
  if (model2.includes("diarize")) return { ...TRANSCRIBE, timestamps: ["segment"], diarize: true };
  if (model2.startsWith("gpt-transcribe")) return { ...TRANSCRIBE, languageField: "languages" };
  return TRANSCRIBE;
};
const streamsEvents = (request) => request.mode === "stream" && capabilities(request.model.id).stream;
const validate = (request, model2) => {
  const id = request.model.id;
  if (request.diarize === true && !model2.diarize)
    return fail(route.unsupported("media.diarize", `${id} does not diarize; use gpt-4o-transcribe-diarize`));
  if (request.prompt !== void 0 && model2.diarize)
    return fail(route.unsupported("media.prompt", `${id} does not accept a prompt`));
  if (request.timestamps === void 0 || request.timestamps === "none" || model2.timestamps.includes(request.timestamps))
    return void_;
  return fail(route.unsupported("media.timestamps", `${id} does not return ${request.timestamps} timestamps`));
};
const RESERVED_FORM_FIELDS = /* @__PURE__ */ new Set([
  "file",
  "model",
  "prompt",
  "language",
  "response_format",
  "timestamp_granularities",
  "stream"
]);
const fromRequest = fn("OpenAITranscription.fromRequest")(function* (request) {
  const model2 = capabilities(request.model.id);
  yield* validate(request, model2);
  const extension = mediaTypeExtension(request.audio.mediaType);
  if (extension === void 0)
    return yield* invalidRequest(
      `${route.name} cannot name a ${request.audio.mediaType} upload; send mp3, mp4, m4a, wav, webm, ogg, or flac audio`
    );
  const audio = yield* inlineBytes(route.id, request.audio);
  const responseFormat = model2.diarize ? "diarized_json" : request.timestamps === void 0 || request.timestamps === "none" ? void 0 : "verbose_json";
  const form = new FormData();
  form.append("file", blob(audio, request.audio.mediaType), `audio.${extension}`);
  appendFields(
    form,
    {
      model: request.model.id,
      language: model2.languageField === "language" ? request.language : void 0,
      languages: model2.languageField === "languages" && request.language !== void 0 ? [request.language] : void 0,
      prompt: request.prompt,
      response_format: responseFormat,
      timestamp_granularities: responseFormat === "verbose_json" ? [request.timestamps] : void 0,
      // Diarizing audio longer than 30 seconds requires a chunking strategy.
      chunking_strategy: model2.diarize ? "auto" : void 0,
      stream: streamsEvents(request) ? true : void 0
    },
    {
      overlay: mergeJsonRecords(request.providerOptions, request.http?.body),
      reserved: RESERVED_FORM_FIELDS,
      repeatArrays: "key[]"
    }
  );
  return multipart(form);
});
const segment = (value) => ({
  text: value.text.trim(),
  startSeconds: value.start,
  endSeconds: value.end,
  speaker: value.speaker
});
const onEvent = fnUntraced(function* (state, frame) {
  const event = yield* decodeEvent(frame);
  if (event.type === "unknown") return [state, []];
  if (event.type === "error")
    return yield* new AIError({
      reason: classifyProviderFailure({
        message: `${route.name} stream failed: ${event.message ?? event.error?.message ?? "unknown error"}`,
        rawBody: frame
      })
    });
  if (event.type === "transcript.text.done") return [{ ...state, transcript: event }, []];
  if (event.type === "transcript.text.delta")
    return [state, event.delta.length === 0 ? [] : [TranscriptionTextDeltaEvent.make({ delta: event.delta })]];
  const next = segment(event);
  state.segments.push(next);
  return [state, [TranscriptionSegmentEvent.make({ segment: next })]];
});
const step = (state, frame) => typeof frame === "string" ? onEvent(state, frame) : decodeTranscript(frame.document).pipe(map$1((transcript) => [{ ...state, transcript }, []]));
const usage = (value) => {
  if (value === void 0) return void 0;
  if (value.type === "duration") return { type: "seconds", seconds: value.seconds };
  return tokenUsage({
    input: value.input_tokens,
    output: value.output_tokens,
    total: value.total_tokens,
    details: { openai: value }
  });
};
const finish = (state) => {
  const transcript = state.transcript;
  if (transcript === void 0) return fail(route.incomplete());
  const segments = transcript.segments?.map(segment) ?? state.segments;
  return succeed([
    TranscriptionFinishEvent.make({
      text: transcript.text,
      segments: segments.length === 0 ? void 0 : segments,
      words: transcript.words?.map((word) => ({ text: word.word, startSeconds: word.start, endSeconds: word.end })),
      language: (transcript.language ?? transcript.languages?.[0]?.code)?.toLowerCase(),
      durationSeconds: transcript.duration,
      usage: usage(transcript.usage)
    })
  ]);
};
const protocol = stream(route, {
  unsupported: ["speakers"],
  body: { from: fromRequest },
  frames: (bytes, context) => streamsEvents(context.request) ? sse.frame(bytes) : document.frame(bytes).pipe(map((document) => ({ document }))),
  initial: () => ({ segments: [] }),
  step,
  finish
});
const model = (input) => TranscriptionModel.fromRoute(
  { protocol, baseURL: DEFAULT_BASE_URL, path: PATH },
  input
);
const OpenAITranscription = {
  protocol,
  model
};

export { DEFAULT_BASE_URL, OpenAITranscription, PATH, model, protocol };
