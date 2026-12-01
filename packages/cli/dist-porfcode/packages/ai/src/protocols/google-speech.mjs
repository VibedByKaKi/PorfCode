import { stream, identity, json } from '../route/media-protocol.mjs';
import '../route/media.mjs';
import '../schema/ids.mjs';
import { mergeJsonRecords } from '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import '../schema/errors.mjs';
import { SpeechModel } from '../speech.mjs';
import { path, chunk, blocked, track, withheld, frames, providerMetadata, usage } from './utils/gemini-generate-content.mjs';
import { voiceID, delta, sampleRate, container, pcm, finish as finish$1 } from './utils/speech-stream.mjs';
import { Struct, optional, Uint8ArrayFromBase64, String } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, fnUntraced, fail } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const route = identity({ id: "google-speech", name: "Google Speech", provider: "google" });
const DEFAULT_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";
const DEFAULT_SAMPLE_RATE = 24e3;
const GenerateContentChunk = chunk(
  Struct({
    text: optional(String),
    inlineData: optional(Struct({ mimeType: String, data: Uint8ArrayFromBase64 }))
  })
);
const decodeChunk = route.decodeFrame(GenerateContentChunk);
const fromRequest = fn("GoogleSpeech.fromRequest")(function* (request) {
  if (request.timestamps === true)
    return yield* route.unsupported("media.timestamps", `${route.name} does not return timestamps`);
  if (request.format === "pcm" && request.mode === "generate" && /^gemini-3\.8-.*-tts(?:-|$)/.test(request.model.id))
    return yield* route.unsupported(
      "media.format",
      `${route.name} returns WAV by default for Gemini 3.8 TTS unary requests; omit the format to accept it`
    );
  if (request.format !== void 0 && request.format !== "pcm")
    return yield* route.unsupported(
      "media.format",
      `${route.name} only accepts raw PCM as an explicit format; omit it to accept the provider's default output`
    );
  const voiceName = voiceID(request.voice);
  return json(
    mergeJsonRecords(
      {
        contents: [{ role: "user", parts: [{ text: request.text }] }],
        generationConfig: mergeJsonRecords(
          {
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: voiceName === void 0 ? void 0 : { prebuiltVoiceConfig: { voiceName } },
              languageCode: request.language
            }
          },
          request.providerOptions
        )
      },
      request.http?.body
    ) ?? {}
  );
});
const step = fnUntraced(function* (state, frame) {
  const chunk = yield* decodeChunk(frame);
  const blocked$1 = blocked(route.name, chunk, frame);
  if (blocked$1 !== void 0) return yield* blocked$1;
  const audio = (chunk.candidates?.[0]?.content?.parts ?? []).flatMap(
    (part) => part.inlineData === void 0 ? [] : [part.inlineData]
  );
  const next = { ...track(state, chunk), mimeType: state.mimeType ?? audio[0]?.mimeType };
  const events = audio.flatMap((part) => delta(next, part.data)[1]);
  const withheld$1 = next.chunks.length === 0 ? withheld(route.name, chunk, frame) : void 0;
  if (withheld$1 !== void 0) return yield* withheld$1;
  return [next, events];
});
const finish = (state, context) => {
  if (state.finishReason === void 0) return fail(route.incomplete());
  const sampleRate$1 = sampleRate(state.mimeType) ?? DEFAULT_SAMPLE_RATE;
  const output = state.mimeType?.split(";")[0]?.toLowerCase() === "audio/wav" ? container("wav", sampleRate$1) : pcm("pcm_s16le", sampleRate$1, state.mimeType ?? `audio/L16;codec=pcm;rate=${sampleRate$1}`);
  if (context.request.format === "pcm" && output.info.format !== "pcm")
    return fail(
      route.frameError(`Google Speech returned ${output.info.format} instead of the requested raw PCM`)
    );
  return finish$1(route, state, {
    ...output,
    usage: usage(state.usage),
    providerMetadata: providerMetadata(state),
    detail: `finish reason: ${state.finishReason}`
  });
};
const protocol = stream(route, {
  unsupported: ["instructions", "speed"],
  body: { from: fromRequest },
  frames: (bytes, context) => frames(bytes, context.request.mode),
  initial: () => ({ chunks: [] }),
  step,
  finish
});
const model = (input) => SpeechModel.fromRoute(
  {
    protocol,
    baseURL: DEFAULT_BASE_URL,
    // Only `gemini-3.1-flash-tts-preview` and later stream; earlier TTS models reject `streamGenerateContent`.
    path: ({ request }) => path(request.model.id, request.mode)
  },
  input
);
const GoogleSpeech = {
  protocol,
  model
};

export { DEFAULT_BASE_URL, GoogleSpeech, model, protocol };
