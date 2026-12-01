import { url } from '../media.mjs';
import { queued, identity, json, status, state, failure } from '../route/media-protocol.mjs';
import '../route/media.mjs';
import '../schema/ids.mjs';
import { mergeJsonRecords } from '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import '../schema/errors.mjs';
import { VideoModel, seconds, VideoResponse } from '../video.mjs';
import { optionalNull, mediaReference } from './shared.mjs';
import { Struct, String, Boolean, Number } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, forEach, map } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const route = identity({ id: "xai-video", name: "xAI Video", provider: "xai" });
const DEFAULT_BASE_URL = "https://api.x.ai/v1";
const PATH = "/videos/generations";
const EDIT_PATH = "/videos/edits";
const EXTEND_PATH = "/videos/extensions";
const STATUS_PATH = "/videos";
const Token = String;
const StartResponse = Struct({ request_id: String });
const VideoStatus = Struct({
  status: String,
  progress: optionalNull(Number),
  video: optionalNull(
    Struct({
      url: optionalNull(String),
      duration: optionalNull(Number),
      respect_moderation: optionalNull(Boolean)
    })
  ),
  error: optionalNull(
    Struct({
      code: optionalNull(String),
      message: optionalNull(String)
    })
  ),
  model: optionalNull(String)
});
const STATUS = {
  pending: "running",
  done: "completed",
  failed: "failed",
  expired: "expired"
};
const FAILURE = {
  invalid_argument: "InvalidRequest",
  failed_precondition: "InvalidRequest",
  permission_denied: "Authentication"
};
const mediaInput = (asset) => mediaReference(asset, route.provider, route.name).pipe(
  map((reference) => reference.type === "ref" ? { file_id: reference.value } : { url: reference.value })
);
const nativeOptions = (options) => {
  if (!options) return void 0;
  const { mode: _mode, ...native } = options;
  return native;
};
const fromRequest = fn("XAIVideo.fromRequest")(function* (request) {
  const references = request.references ?? [];
  if (references.some((asset) => asset.kind === "video"))
    return yield* route.unsupported("video.references", `${route.name} has no reference video input`);
  const image = request.start === void 0 ? void 0 : yield* mediaInput(request.start);
  const lastFrame = request.end === void 0 ? void 0 : yield* mediaInput(request.end);
  const images = yield* forEach(
    references.filter((asset) => asset.kind !== "audio"),
    mediaInput
  );
  const audios = yield* forEach(
    references.filter((asset) => asset.kind === "audio"),
    (asset) => mediaReference(asset, route.provider, route.name).pipe(
      map((reference) => ({ url: reference.value }))
    )
  );
  return json(
    mergeJsonRecords(
      {
        model: request.model.id,
        prompt: request.prompt,
        image,
        last_frame: lastFrame,
        reference_images: images.length === 0 ? void 0 : images,
        reference_audios: audios.length === 0 ? void 0 : audios,
        duration: request.duration === void 0 ? void 0 : seconds(request.duration),
        // xAI follows the input image's shape when a start frame is set, which is what `auto` asks for.
        aspect_ratio: request.aspect === "auto" && request.start !== void 0 ? void 0 : request.aspect,
        resolution: request.resolution,
        generate_audio: request.sound
      },
      nativeOptions(request.providerOptions),
      request.http?.body
    ) ?? {}
  );
});
const decodeStart = route.decodeStarted(StartResponse, (value) => ({
  token: value.request_id,
  snapshot: { id: value.request_id, status: "running" }
}));
const fraction = (progress) => progress !== void 0 && progress !== null && progress >= 0 && progress <= 100 ? progress / 100 : void 0;
const decodeVideoStatus = route.decodeJson(VideoStatus);
const decodeStatus = fn("XAIVideo.decodeStatus")(function* (response, context) {
  const output = yield* decodeVideoStatus(response);
  return {
    id: context.token,
    ...status(STATUS, output.value.status),
    progress: fraction(output.value.progress)
  };
});
const decodeResult = fn("XAIVideo.decodeResult")(function* (response, context) {
  const output = yield* decodeVideoStatus(response);
  const decoded = output.value;
  const status = state(STATUS, decoded.status);
  if (status === "running") return yield* output.pending(context.token);
  if (status === "failed") {
    const code = decoded.error?.code ?? void 0;
    const message = decoded.error?.message ?? void 0;
    return yield* output.ended(
      "failed",
      `${route.name} generation failed${code === void 0 ? "" : ` (${code})`}${message === void 0 ? "" : `: ${message}`}`,
      failure(FAILURE, code)
    );
  }
  if (status !== "completed") return yield* output.ended("expired", `${route.name} request ${context.token} expired`);
  const moderated = decoded.video?.respect_moderation === false;
  const url$1 = decoded.video?.url ?? void 0;
  if (url$1 === void 0 && moderated)
    return yield* output.contentPolicy(`${route.name} withheld the video for moderation`);
  if (url$1 === void 0) return yield* output.invalid(`${route.name} completed without a video URL`);
  const duration = decoded.video?.duration ?? void 0;
  return new VideoResponse({
    videos: [
      url(url$1, {
        mediaType: "video/mp4",
        info: duration === void 0 ? void 0 : { durationSeconds: duration }
      })
    ],
    providerMetadata: {
      xai: {
        requestId: context.token,
        model: decoded.model ?? void 0,
        respectModeration: decoded.video?.respect_moderation ?? void 0
      }
    }
  });
});
const statusPath = (token) => `${STATUS_PATH}/${encodeURIComponent(token)}`;
const protocol = queued(route, {
  token: Token,
  start: { body: { from: fromRequest }, decode: decodeStart },
  status: { path: statusPath, decode: decodeStatus },
  result: { path: statusPath, decode: decodeResult }
});
const startPath = (request) => {
  if (request.providerOptions?.mode === "edit") return EDIT_PATH;
  if (request.providerOptions?.mode === "extend") return EXTEND_PATH;
  return PATH;
};
const model = (input) => VideoModel.fromRoute(
  {
    protocol,
    baseURL: DEFAULT_BASE_URL,
    path: ({ request }) => startPath(request)
  },
  input
);
const XAIVideo = {
  protocol,
  model
};

export { DEFAULT_BASE_URL, EDIT_PATH, EXTEND_PATH, PATH, STATUS_PATH, Token, XAIVideo, model, protocol };
