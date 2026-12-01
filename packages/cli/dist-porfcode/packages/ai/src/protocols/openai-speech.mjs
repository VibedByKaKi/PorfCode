import { sse } from '../route/framing.mjs';
import { stream, json, identity } from '../route/media-protocol.mjs';
import '../route/media.mjs';
import '../schema/ids.mjs';
import { mergeJsonRecords } from '../schema/options.mjs';
import '../schema/messages.mjs';
import { tokenUsage } from '../schema/events.mjs';
import '../schema/errors.mjs';
import { SpeechModel } from '../speech.mjs';
import { step, finish as finish$1, delta, pcm, container } from './utils/speech-stream.mjs';
import { fail, fn, fnUntraced } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Struct, String, makeFilter, decodeTo, Literal, Union, Uint8ArrayFromBase64, optional, Number } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { forbidden, transform } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/SchemaGetter.mjs';

const route = identity({ id: "openai-speech", name: "OpenAI Speech", provider: "openai" });
const DEFAULT_BASE_URL = "https://api.openai.com/v1";
const PATH = "/audio/speech";
const PCM_SAMPLE_RATE = 24e3;
const EVENT_TYPES = /* @__PURE__ */ new Set(["speech.audio.delta", "speech.audio.done"]);
const UnknownEvent = Struct({
  type: String.check(makeFilter((type) => !EVENT_TYPES.has(type)))
}).pipe(
  decodeTo(Struct({ type: Literal("unknown"), rawType: String }), {
    decode: transform((event) => ({ type: "unknown", rawType: event.type })),
    encode: forbidden(() => "Unknown OpenAI Speech stream events are decode-only")
  })
);
const SpeechStreamEvent = Union([
  Struct({ type: Literal("speech.audio.delta"), audio: Uint8ArrayFromBase64 }),
  Struct({
    type: Literal("speech.audio.done"),
    usage: optional(
      Struct({
        input_tokens: optional(Number),
        output_tokens: optional(Number),
        total_tokens: optional(Number)
      })
    )
  }),
  UnknownEvent
]);
const decodeEvent = route.decodeFrame(SpeechStreamEvent);
const supportsSse = (model2) => !/^tts-1(-hd)?(-|$)/.test(model2);
const FORMATS = /* @__PURE__ */ new Set(["mp3", "opus", "aac", "flac", "wav", "pcm"]);
const fromRequest = fn("OpenAISpeech.fromRequest")(function* (request) {
  if (request.timestamps === true)
    return yield* route.unsupported("media.timestamps", `${route.name} does not return timestamps`);
  if (request.format !== void 0 && !FORMATS.has(request.format))
    return yield* route.unsupported(
      "media.format",
      `${route.name} supports the mp3, opus, aac, flac, wav, and pcm formats, not "${request.format}"`
    );
  return json(
    mergeJsonRecords(
      {
        model: request.model.id,
        input: request.text,
        voice: request.voice,
        instructions: request.instructions,
        response_format: request.format,
        speed: request.speed,
        stream_format: request.mode === "stream" && supportsSse(request.model.id) ? "sse" : void 0
      },
      request.providerOptions,
      request.http?.body
    ) ?? {}
  );
});
const isSse = (body) => body.type === "json" && body.value.stream_format === "sse";
const onEvent = fnUntraced(function* (state, frame) {
  const event = yield* decodeEvent(frame);
  if (event.type === "unknown") return [state, []];
  if (event.type === "speech.audio.delta") return delta(state, event.audio);
  const usage = event.usage;
  return [
    {
      ...state,
      done: true,
      usage: usage === void 0 ? void 0 : tokenUsage({
        input: usage.input_tokens,
        output: usage.output_tokens,
        total: usage.total_tokens,
        details: { openai: usage }
      })
    },
    []
  ];
});
const finish = (state, context) => {
  if (isSse(context.body) && !state.done) return fail(route.incomplete());
  const sent = context.body.type === "json" ? context.body.value.response_format : void 0;
  const format = typeof sent === "string" ? sent : "mp3";
  return finish$1(route, state, {
    ...format === "pcm" ? pcm("pcm_s16le", PCM_SAMPLE_RATE) : container(format),
    usage: state.usage
  });
};
const protocol = stream(route, {
  unsupported: ["language"],
  body: { from: fromRequest },
  frames: (bytes, context) => isSse(context.body) ? sse.frame(bytes) : bytes,
  initial: () => ({ chunks: [], done: false }),
  step: step(onEvent),
  finish
});
const model = (input) => SpeechModel.fromRoute(
  { protocol, baseURL: DEFAULT_BASE_URL, path: PATH },
  input
);
const OpenAISpeech = {
  protocol,
  model
};

export { DEFAULT_BASE_URL, OpenAISpeech, PATH, model, protocol };
