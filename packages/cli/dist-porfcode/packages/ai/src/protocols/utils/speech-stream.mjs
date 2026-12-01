import * as SpeechStream from "./speech-stream.mjs";
import { bytes } from '../../media.mjs';
import { SpeechFinishEvent, SpeechAudioDeltaEvent } from '../../speech.mjs';
import { concatBytes } from '../../utils/bytes.mjs';
import { succeed, fail } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const delta = (state, chunk) => {
  if (chunk.length === 0) return [state, []];
  state.chunks.push(chunk);
  return [state, [SpeechAudioDeltaEvent.make({ chunk })]];
};
const step = (onRecord) => (state, frame) => typeof frame === "string" ? onRecord(state, frame) : succeed(delta(state, frame));
const voiceID = (voice) => typeof voice === "object" ? voice.id : voice;
const CONTAINER_MEDIA_TYPES = {
  mp3: "audio/mpeg",
  wav: "audio/wav",
  opus: "audio/ogg",
  aac: "audio/aac",
  flac: "audio/flac"
};
const container = (format, sampleRate2) => ({
  mediaType: CONTAINER_MEDIA_TYPES[format],
  info: { format, sampleRate: sampleRate2 }
});
const PCM_MEDIA_TYPES = {
  pcm_s16le: "audio/pcm",
  pcm_f32le: "audio/pcm",
  pcm_mulaw: "audio/mulaw",
  pcm_alaw: "audio/alaw"
};
const pcm = (encoding, sampleRate2, mediaType) => ({
  mediaType: mediaType ?? PCM_MEDIA_TYPES[encoding],
  info: { format: "pcm", encoding, sampleRate: sampleRate2, channels: 1 }
});
const sampleRate = (mediaType) => {
  const rate = /rate=(\d+)/i.exec(mediaType ?? "")?.[1];
  return rate === void 0 ? void 0 : Number(rate);
};
const finish = (route, state, output) => {
  if (state.chunks.length === 0)
    return fail(
      route.frameError(`The provider returned no audio${output.detail === void 0 ? "" : ` (${output.detail})`}`)
    );
  return succeed([
    SpeechFinishEvent.make({
      audio: bytes(concatBytes(state.chunks), output.mediaType, { info: output.info }),
      usage: output.usage,
      providerMetadata: output.providerMetadata
    })
  ]);
};

export { container, delta, finish, pcm, sampleRate, step, voiceID };
