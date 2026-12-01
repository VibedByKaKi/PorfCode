import { stream, identity, json } from '../route/media-protocol.mjs';
import '../route/media.mjs';
import '../schema/ids.mjs';
import { mergeJsonRecords } from '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import '../schema/errors.mjs';
import { TranscriptionModel, TranscriptionTextDeltaEvent, TranscriptionSegmentEvent, TranscriptionFinishEvent } from '../transcription.mjs';
import { path, chunk, mediaPart, blocked, withheld, track, frames, providerMetadata, usage } from './utils/gemini-generate-content.mjs';
import { String, isPattern, decodeTo, Number as Number$1, Struct, optional, Array as ArraySchema } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { transform } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/SchemaGetter.mjs';
import { fn, fnUntraced, fail, succeed } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const route = identity({ id: "google-transcription", name: "Google Transcription", provider: "google" });
const DEFAULT_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";
const Seconds = String.check(isPattern(/^\d+(\.\d+)?s$/)).pipe(
  decodeTo(Number$1, {
    decode: transform((value) => Number.parseFloat(value)),
    encode: transform((value) => `${value}s`)
  })
);
const AudioTranscription = Struct({
  text: String,
  speakerLabel: optional(String),
  words: optional(
    ArraySchema(
      Struct({
        word: String,
        startOffset: Seconds,
        endOffset: Seconds,
        speakerLabel: optional(String)
      })
    )
  )
});
const decodeChunk = route.decodeFrame(
  chunk(Struct({ audioTranscription: optional(AudioTranscription) }))
);
const fromRequest = fn("GoogleTranscription.fromRequest")(function* (request) {
  if (!request.model.id.includes("transcribe"))
    return yield* route.unsupported(
      "transcription.model",
      `${request.model.id} is not a transcription model; use a transcribe model such as gemini-3.5-transcribe`
    );
  return json(
    mergeJsonRecords(
      {
        contents: [{ role: "user", parts: [yield* mediaPart(route.id, request.audio)] }],
        generationConfig: mergeJsonRecords(
          {
            audioTranscriptionConfig: {
              languageCodes: request.language === void 0 ? void 0 : [request.language],
              // Parts carry no offsets of their own, so segment times come from word offsets.
              wordTimestamp: request.diarize === true || request.timestamps === "word" || request.timestamps === "segment" ? true : void 0,
              diarization: request.diarize === true ? true : void 0
            }
          },
          request.providerOptions
        )
      },
      request.http?.body
    ) ?? {}
  );
});
const turn = (part) => {
  const words = (part.words ?? []).map((word) => ({
    text: word.word,
    startSeconds: word.startOffset,
    endSeconds: word.endOffset,
    speaker: word.speakerLabel ?? part.speakerLabel
  }));
  const first = words[0];
  const last = words.at(-1);
  return {
    text: part.text,
    words,
    segment: first === void 0 || last === void 0 ? void 0 : {
      text: part.text,
      startSeconds: first.startSeconds,
      endSeconds: last.endSeconds,
      speaker: part.speakerLabel
    }
  };
};
const step = fnUntraced(function* (state, frame) {
  const chunk = yield* decodeChunk(frame);
  const blocked$1 = blocked(route.name, chunk, frame);
  if (blocked$1 !== void 0) return yield* blocked$1;
  const turns = (chunk.candidates?.[0]?.content?.parts ?? []).flatMap(
    (part) => part.audioTranscription === void 0 ? [] : [turn(part.audioTranscription)]
  );
  const segments = turns.flatMap((item) => item.segment === void 0 ? [] : [item.segment]);
  state.words.push(...turns.flatMap((item) => item.words));
  state.segments.push(...segments);
  const text = turns.map((item) => item.text).filter((item) => item.length > 0).join(" ");
  const delta = text.length === 0 || state.text.length === 0 ? text : ` ${text}`;
  const withheld$1 = state.text.length + delta.length === 0 ? withheld(route.name, chunk, frame) : void 0;
  if (withheld$1 !== void 0) return yield* withheld$1;
  const events = [
    ...delta.length === 0 ? [] : [TranscriptionTextDeltaEvent.make({ delta })],
    ...segments.map((segment) => TranscriptionSegmentEvent.make({ segment }))
  ];
  return [{ ...track(state, chunk), text: state.text + delta }, events];
});
const finish = (state) => {
  if (state.finishReason === void 0) return fail(route.incomplete());
  return succeed([
    TranscriptionFinishEvent.make({
      text: state.text,
      segments: state.segments.length === 0 ? void 0 : state.segments,
      words: state.words.length === 0 ? void 0 : state.words,
      usage: usage(state.usage),
      providerMetadata: providerMetadata(state)
    })
  ]);
};
const protocol = stream(route, {
  unsupported: ["prompt", "speakers"],
  body: { from: fromRequest },
  frames: (bytes, context) => frames(bytes, context.request.mode),
  initial: () => ({ text: "", segments: [], words: [] }),
  step,
  finish
});
const model = (input) => TranscriptionModel.fromRoute(
  {
    protocol,
    baseURL: DEFAULT_BASE_URL,
    path: ({ request }) => path(request.model.id, request.mode)
  },
  input
);
const GoogleTranscription = {
  protocol,
  model
};

export { DEFAULT_BASE_URL, GoogleTranscription, model, protocol };
