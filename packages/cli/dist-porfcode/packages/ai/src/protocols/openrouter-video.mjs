import { url } from '../media.mjs';
import { queued, state, status, json, identity } from '../route/media-protocol.mjs';
import '../route/media.mjs';
import '../schema/ids.mjs';
import { mergeJsonRecords } from '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import '../schema/errors.mjs';
import { VideoModel, VideoResponse, seconds } from '../video.mjs';
import { optionalNull, mediaReference } from './shared.mjs';
import { String, Struct, Boolean, Number, Array as ArraySchema } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, forEach, map } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const route = identity({ id: "openrouter-video", name: "OpenRouter Video", provider: "openrouter" });
const DEFAULT_BASE_URL = "https://openrouter.ai/api/v1";
const PATH = "/videos";
const Token = String;
const StartResponse = Struct({ id: String, status: optionalNull(String) });
const Job = Struct({
  id: optionalNull(String),
  generation_id: optionalNull(String),
  status: String,
  unsigned_urls: optionalNull(ArraySchema(String)),
  expires_at: optionalNull(Number),
  error: optionalNull(String),
  usage: optionalNull(
    Struct({
      cost: optionalNull(Number),
      is_byok: optionalNull(Boolean)
    })
  )
});
const STATUS = {
  pending: "running",
  in_progress: "running",
  completed: "completed",
  failed: "failed",
  cancelled: "cancelled",
  expired: "expired"
};
const imagePart = (asset) => mediaReference(asset, void 0, route.name).pipe(
  map((reference) => ({ type: "image_url", image_url: { url: reference.value } }))
);
const referencePart = fn("OpenRouterVideo.referencePart")(function* (asset) {
  if ((asset.kind === "video" || asset.kind === "audio") && asset.source.type !== "url")
    return yield* route.unsupported(
      "video.references",
      `${route.name} only takes reference ${asset.kind} as http(s) URLs`
    );
  const reference = yield* mediaReference(asset, void 0, route.name);
  if (asset.kind === "video") return { type: "video_url", video_url: { url: reference.value } };
  if (asset.kind === "audio") return { type: "audio_url", audio_url: { url: reference.value } };
  return { type: "image_url", image_url: { url: reference.value } };
});
const fromRequest = fn("OpenRouterVideo.fromRequest")(function* (request) {
  const frames = [
    ...request.start === void 0 ? [] : [{ ...yield* imagePart(request.start), frame_type: "first_frame" }],
    ...request.end === void 0 ? [] : [{ ...yield* imagePart(request.end), frame_type: "last_frame" }]
  ];
  const inputReferences = yield* forEach(request.references ?? [], referencePart);
  return json(
    mergeJsonRecords(
      {
        model: request.model.id,
        prompt: request.prompt,
        frame_images: frames.length === 0 ? void 0 : frames,
        input_references: inputReferences.length === 0 ? void 0 : inputReferences,
        duration: request.duration === void 0 ? void 0 : seconds(request.duration),
        // Leaving the aspect ratio out is how OpenRouter follows the input image on models that can.
        aspect_ratio: request.aspect === "auto" ? void 0 : request.aspect,
        resolution: request.resolution === void 0 ? void 0 : resolution(request.resolution),
        generate_audio: request.sound
      },
      request.providerOptions,
      request.http?.body
    ) ?? {}
  );
});
const resolution = (value) => /^\dk$/.test(value) ? value.toUpperCase() : value;
const decodeStart = route.decodeStarted(StartResponse, (value) => ({
  token: value.id,
  snapshot: { id: value.id, ...status(STATUS, value.status ?? "pending") }
}));
const decodeJob = route.decodeJson(Job);
const decodeStatus = fn("OpenRouterVideo.decodeStatus")(function* (response, context) {
  const output = yield* decodeJob(response);
  return { id: context.token, ...status(STATUS, output.value.status) };
});
const decodeResult = fn("OpenRouterVideo.decodeResult")(function* (response, context) {
  const output = yield* decodeJob(response);
  const job = output.value;
  const status = state(STATUS, job.status);
  if (status === "running") return yield* output.pending(context.token);
  if (status === "failed") {
    const message = `${route.name} generation failed${job.error ? `: ${job.error}` : ""}`;
    if (job.error && /content policy|moderat/i.test(job.error)) return yield* output.contentPolicy(message);
    return yield* output.ended("failed", message);
  }
  if (status !== "completed")
    return yield* output.ended(
      status,
      `${route.name} job ${context.token} ${status}${job.error ? `: ${job.error}` : ""}`
    );
  const urls = job.unsigned_urls ?? [];
  if (urls.length === 0) return yield* output.invalid(`${route.name} completed without a video URL`);
  const videos = yield* forEach(
    urls,
    (url$1) => context.credentials(url$1).pipe(
      map(
        (credentials) => url(url$1, {
          mediaType: "video/mp4",
          expiresAt: job.expires_at === void 0 || job.expires_at === null ? void 0 : job.expires_at * 1e3,
          ...credentials
        })
      )
    )
  );
  return new VideoResponse({
    videos,
    providerMetadata: {
      openrouter: {
        id: context.token,
        generationId: job.generation_id ?? void 0,
        cost: job.usage?.cost ?? void 0,
        isByok: job.usage?.is_byok ?? void 0
      }
    }
  });
});
const jobPath = (token) => `${PATH}/${encodeURIComponent(token)}`;
const protocol = queued(route, {
  token: Token,
  start: { body: { from: fromRequest }, decode: decodeStart },
  status: { path: jobPath, decode: decodeStatus },
  result: { path: jobPath, decode: decodeResult }
});
const model = (input) => VideoModel.fromRoute({ protocol, baseURL: DEFAULT_BASE_URL, path: PATH }, input);
const OpenRouterVideo = {
  protocol,
  model
};

export { DEFAULT_BASE_URL, OpenRouterVideo, PATH, Token, model, protocol };
